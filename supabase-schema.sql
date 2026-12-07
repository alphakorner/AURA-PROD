-- =====================================================================
-- JobHub — schéma Supabase (synchronisation FUTURE, non activée)
-- L'application fonctionne entièrement en local (IndexedDB/localStorage).
-- Ce schéma prépare une synchronisation multi-appareils via l'adaptateur
-- `sync` de data.js. Côté client : uniquement la clé « anon » + RLS.
-- Les CV ne sont PAS synchronisés par défaut (données sensibles).
-- =====================================================================
create table if not exists public.profiles (
  user_id uuid primary key references auth.users on delete cascade,
  data jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
create table if not exists public.saved_jobs (
  user_id uuid not null references auth.users on delete cascade,
  job_id text not null,               -- « source:identifiant »
  job jsonb not null,                 -- instantané de l'annonce (provenance, dates)
  created_at timestamptz not null default now(),
  primary key (user_id, job_id)
);
create table if not exists public.applications (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  job_id text,
  data jsonb not null,                -- statut, dates, notes, historique
  updated_at timestamptz not null default now()
);
create table if not exists public.alerts (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null,                -- requête, critères, actif
  updated_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id text primary key,
  user_id uuid not null references auth.users on delete cascade,
  data jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.profiles      enable row level security;
alter table public.saved_jobs    enable row level security;
alter table public.applications  enable row level security;
alter table public.alerts        enable row level security;
alter table public.notifications enable row level security;

-- Chaque utilisateur ne voit et ne modifie que ses propres lignes
do $$
declare t text;
begin
  foreach t in array array['profiles','saved_jobs','applications','alerts','notifications'] loop
    execute format('drop policy if exists own_rows on public.%I', t);
    execute format('create policy own_rows on public.%I for all using (auth.uid() = user_id) with check (auth.uid() = user_id)', t);
  end loop;
end $$;

create index if not exists applications_user_idx on public.applications(user_id);
create index if not exists alerts_user_idx on public.alerts(user_id);
