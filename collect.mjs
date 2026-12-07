/* =====================================================================
   JobHub — collect.mjs
   Collecte serveur des offres, exécutée par GitHub Actions (workflow
   .github/workflows/collect.yml) toutes les 6 heures. Elle remplace le
   Worker : les appels partent des serveurs de GitHub (pas de CORS), les
   clés restent dans les « Secrets » du dépôt et ne sont jamais publiées.
   Sortie : jobs.json, servi par GitHub Pages à côté du site.

   Le fichier contient les réponses brutes des API (aucune donnée
   inventée), au format attendu par les connecteurs de api.js.
   Usage local : node collect.mjs   (Node 20+, aucune dépendance)
   ===================================================================== */
import { readFile, writeFile } from 'node:fs/promises';

const env = process.env;
const CONFIG = JSON.parse(await readFile(new URL('./collect.config.json', import.meta.url), 'utf8').catch(() => '{}'));
const SEARCHES = CONFIG.searches?.length ? CONFIG.searches : [{ label: 'France', where: '' }];
const KEYWORDS = CONFIG.keywords?.length ? CONFIG.keywords : [''];
const MAX_PER_SOURCE = CONFIG.maxPerSource || 600;
const UA = 'JobHub-Collect/1.0 (+https://github.com)';
const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function get(url, init = {}) {
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 30000);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal, headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers || {}) } });
    if (r.status === 204) return null;
    if (!r.ok) throw new Error(`HTTP ${r.status} sur ${new URL(url).host}`);
    return await r.json();
  } finally { clearTimeout(t); }
}
const uniq = (list, key) => { const m = new Map(); for (const x of list) { const k = key(x); if (k != null && !m.has(k)) m.set(k, x); } return [...m.values()]; };

/* ---------------- Sources publiques (sans clé) ---------------- */
const SOURCES = {
  async remotive() { // Remotive demande au plus ~4 appels par jour : 1 appel par collecte (toutes les 6 h)
    const r = await get('https://remotive.com/api/remote-jobs');
    return { jobs: (r.jobs || []).slice(0, MAX_PER_SOURCE) };
  },
  async remoteok() {
    const r = await get('https://remoteok.com/api');
    return (Array.isArray(r) ? r : []).filter(x => x && x.id && x.position).slice(0, MAX_PER_SOURCE);
  },
  async arbeitnow() {
    const out = [];
    for (let p = 1; p <= 5; p++) { const r = await get(`https://www.arbeitnow.com/api/job-board-api?page=${p}`); out.push(...(r.data || [])); if (!r.links?.next) break; await sleep(400); }
    return { data: uniq(out, j => j.slug).slice(0, MAX_PER_SOURCE) };
  },
  async jobicy() { // au plus 1 appel par heure demandé : 2 appels toutes les 6 h
    const a = await get('https://jobicy.com/api/v2/remote-jobs?count=100');
    const b = await get('https://jobicy.com/api/v2/remote-jobs?count=100&geo=france').catch(() => ({ jobs: [] }));
    return { jobs: uniq([...(b.jobs || []), ...(a.jobs || [])], j => j.id) };
  },
  async himalayas() {
    const out = [];
    for (const extra of [{ country: 'France' }, {}]) {
      for (let p = 1; p <= 3; p++) { const r = await get('https://himalayas.app/jobs/api/search?' + qs({ ...extra, page: p })); out.push(...(r.jobs || [])); if ((r.jobs || []).length < 20) break; await sleep(600); }
    }
    return { jobs: uniq(out, j => j.guid || j.applicationLink).slice(0, MAX_PER_SOURCE) };
  },

  /* ---------------- Sources à clé (GitHub Secrets) ---------------- */
  async adzuna() {
    if (!env.ADZUNA_APP_ID || !env.ADZUNA_APP_KEY) return SKIP('ADZUNA_APP_ID / ADZUNA_APP_KEY absents des Secrets du dépôt');
    const out = [];
    for (const s of SEARCHES) for (const kw of KEYWORDS) for (let p = 1; p <= (CONFIG.adzunaPages || 4); p++) {
      const r = await get(`https://api.adzuna.com/v1/api/jobs/fr/search/${p}?` + qs({ app_id: env.ADZUNA_APP_ID, app_key: env.ADZUNA_APP_KEY, what: kw, where: s.where, distance: s.where ? (s.distance || 30) : undefined, results_per_page: 50, sort_by: 'date', max_days_old: 30, 'content-type': 'application/json' }));
      out.push(...(r?.results || [])); if ((r?.results || []).length < 50) break; await sleep(500);
    }
    return { results: uniq(out, j => j.id) };
  },
  async jooble() {
    if (!env.JOOBLE_KEY) return SKIP('JOOBLE_KEY absent des Secrets du dépôt');
    const out = [];
    for (const s of SEARCHES) for (const kw of KEYWORDS) for (let p = 1; p <= 2; p++) {
      const r = await get('https://jooble.org/api/' + encodeURIComponent(env.JOOBLE_KEY), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ keywords: kw, location: s.where || 'France', radius: s.where ? String(nearestRadius(s.distance || 30)) : undefined, page: String(p) }) });
      out.push(...(r?.jobs || [])); if ((r?.jobs || []).length < 20) break; await sleep(500);
    }
    return { jobs: uniq(out, j => j.id || j.link) };
  },
  async francetravail() {
    if (!env.FT_CLIENT_ID || !env.FT_CLIENT_SECRET) return SKIP('FT_CLIENT_ID / FT_CLIENT_SECRET absents des Secrets du dépôt');
    const tok = await fetch('https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: qs({ grant_type: 'client_credentials', client_id: env.FT_CLIENT_ID, client_secret: env.FT_CLIENT_SECRET, scope: 'api_offresdemploiv2 o2dsoffre' }) });
    if (!tok.ok) throw new Error(`authentification refusée (HTTP ${tok.status})`);
    const { access_token } = await tok.json();
    const out = [];
    for (const s of SEARCHES) {
      let commune;
      if (s.where) { const c = await get('https://geo.api.gouv.fr/communes?' + qs({ nom: s.where, fields: 'code', boost: 'population', limit: 1 })); commune = c?.[0]?.code; }
      for (const kw of KEYWORDS) for (const range of ['0-149', '150-299', '300-449']) {
        const r = await get('https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?' + qs({ motsCles: kw, commune, distance: commune ? Math.min(s.distance || 30, 200) : undefined, range, sort: 1 }), { headers: { Authorization: 'Bearer ' + access_token } });
        out.push(...(r?.resultats || [])); if ((r?.resultats || []).length < 150) break; await sleep(250);
      }
    }
    return { resultats: uniq(out, o => o.id) };
  }
};
const SKIP = reason => { const e = new Error(reason); e.skip = true; throw e; };
const nearestRadius = km => [0, 4, 8, 16, 26, 40, 80].reduce((a, b) => Math.abs(b - km) < Math.abs(a - km) ? b : a);
const countOf = d => Array.isArray(d) ? d.length : (d.jobs || d.data || d.results || d.resultats || []).length;

const result = { generatedAt: new Date().toISOString(), generator: 'collect.mjs (GitHub Actions)', searches: SEARCHES, sources: {} };
await Promise.all(Object.entries(SOURCES).map(async ([id, fn]) => {
  const t0 = Date.now();
  try {
    const data = await fn();
    result.sources[id] = { ok: true, count: countOf(data), ms: Date.now() - t0, fetchedAt: new Date().toISOString(), data };
    console.log(`✓ ${id.padEnd(14)} ${String(countOf(data)).padStart(5)} offres  ${Date.now() - t0} ms`);
  } catch (e) {
    result.sources[id] = { ok: false, skipped: !!e.skip, error: e.message, fetchedAt: new Date().toISOString() };
    console.log(`${e.skip ? '–' : '✗'} ${id.padEnd(14)} ${e.message}`);
  }
}));

const total = Object.values(result.sources).reduce((n, s) => n + (s.count || 0), 0);
if (!total) { console.error('Aucune offre collectée : jobs.json non remplacé.'); process.exit(1); }
await writeFile(new URL('./jobs.json', import.meta.url), JSON.stringify(result));
console.log(`jobs.json écrit : ${total} offres.`);
