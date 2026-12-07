'use client';
/* Sous-navigation de l'espace « Suivi » et « IA & CV » — AK Design : AlphaKorner/ui-tabs-slide
   (markup et logique de lib/ui.js, repris à l'identique ; colle : chaque onglet ouvre sa page). */
import { useEffect, useRef } from 'react';
import { tabsHTML, initTabs, hyd } from '@/lib/ui';

const GROUPS: { re: RegExp; id: string; items: { id: string; label: string }[] }[] = [
  { re: /^(candidatures|calendrier|alertes|favoris|historique)$/, id: 'suivi', items: [{ id: 'candidatures', label: 'Candidatures' }, { id: 'calendrier', label: 'Calendrier' }, { id: 'alertes', label: 'Alertes' }, { id: 'favoris', label: 'Favoris' }, { id: 'historique', label: 'Historique' }] },
  { re: /^(assistant|cv)$/, id: 'ia', items: [{ id: 'assistant', label: 'Assistant IA' }, { id: 'cv', label: 'Analyse CV' }] },
  { re: /^(tableau|entreprises|profil|parametres|sources)$/, id: 'esp', items: [{ id: 'tableau', label: 'Tableau de bord' }, { id: 'entreprises', label: 'Entreprises' }, { id: 'profil', label: 'Profil' }, { id: 'parametres', label: 'Paramètres' }, { id: 'sources', label: 'Sources' }] },
  { re: /^(recherche|resultats|offre)$/, id: 'off', items: [{ id: 'recherche', label: 'Recherche avancée' }, { id: 'resultats', label: 'Résultats' }] }
];
export default function SubNav({ page }: { page: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const g = GROUPS.find(x => x.re.test(page));
  const active = g ? (g.items.find(i => i.id === page) ? page : g.items[g.items.length - 1].id) : '';
  useEffect(() => {
    if (!g || !ref.current) return;
    ref.current.innerHTML = '<div class="ak-tab jh-subtabs">' + tabsHTML('nav-' + g.id, g.items, active) + '</div>';
    hyd(ref.current);
    let ready = false;
    initTabs(ref.current.querySelector(".ak-tab"), (id: string) => { if (ready && id !== page) location.hash = '/' + id; });
    ready = true;
  }, [g && g.id, active]);
  if (!g) return null;
  return <div className="jh-sub" ref={ref} />;
}
