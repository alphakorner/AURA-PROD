/* =====================================================================
   JobHub — api.js
   Connecteurs des sources d'offres, client du proxy optionnel (Cloudflare
   Worker), géographie officielle (geo.api.gouv.fr), client IA optionnel.
   RÈGLES : aucune clé secrète ici ; aucune donnée simulée ; une source qui
   ne répond pas est affichée comme indisponible avec la raison réelle.
   ===================================================================== */
import { makeJob, store, fold, textMatches, nowISO, stripHTML } from './data.js';

/* ---------------------------------------------------------------------
   1. Couche réseau : délai, nouvelle tentative, quotas, erreurs typées
   --------------------------------------------------------------------- */
export class SourceError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra); }
}
// kinds : 'cors' (bloqué par le navigateur), 'network', 'timeout', 'http', 'quota', 'auth', 'config', 'parse'

const COOLDOWN = new Map(); // sourceId -> timestamp jusqu'auquel on n'appelle plus (429)

export async function fetchJSON(url, { timeout = 15000, retries = 1, init = {}, sourceId = null, text = false } = {}) {
  if (sourceId && COOLDOWN.get(sourceId) > Date.now()) {
    throw new SourceError('quota', 'Quota atteint : nouvel essai après ' + new Date(COOLDOWN.get(sourceId)).toLocaleTimeString('fr-FR'));
  }
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeout);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
      clearTimeout(t);
      if (res.status === 429) {
        const ra = +res.headers.get('Retry-After') || 60;
        if (sourceId) COOLDOWN.set(sourceId, Date.now() + ra * 1000);
        throw new SourceError('quota', `Limite de requêtes atteinte (HTTP 429), réessai dans ${ra} s`);
      }
      if (res.status === 401 || res.status === 403) throw new SourceError('auth', `Accès refusé (HTTP ${res.status}) : clé ou jeton invalide/absent`);
      if (!res.ok) throw new SourceError('http', `Erreur HTTP ${res.status}`, { status: res.status });
      if (text) return await res.text();
      try { return await res.json(); } catch { throw new SourceError('parse', 'Réponse illisible (JSON invalide)'); }
    } catch (e) {
      clearTimeout(t);
      if (e instanceof SourceError) { if (e.kind === 'http' && e.status >= 500 && attempt < retries) { lastErr = e; await sleep(600 * (attempt + 1)); continue; } throw e; }
      if (e.name === 'AbortError') { lastErr = new SourceError('timeout', `Délai dépassé (${timeout / 1000} s)`); continue; }
      // TypeError: Failed to fetch — CORS ou réseau (le navigateur ne permet pas de distinguer)
      lastErr = new SourceError(navigator.onLine === false ? 'network' : 'cors', navigator.onLine === false ? 'Hors ligne' : 'Appel bloqué par le navigateur (CORS) ou serveur injoignable');
      if (attempt < retries && navigator.onLine !== false) { await sleep(400); continue; }
    }
  }
  throw lastErr;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------------------------------------------------------------------
   2. Proxy optionnel (Cloudflare Worker fourni : worker.js)
   --------------------------------------------------------------------- */
export const proxy = {
  get url() { return (store.s.settings.proxyUrl || '').replace(/\/+$/, ''); },
  get enabled() { return !!this.url; },
  headers() { const t = store.s.settings.proxyToken; return t ? { 'X-JobHub-Token': t } : {}; },
  async health() {
    if (!this.enabled) throw new SourceError('config', 'Aucun proxy configuré');
    return fetchJSON(this.url + '/health', { init: { headers: this.headers() }, retries: 0, timeout: 8000 });
  },
  /** Appel d'un fournisseur côté serveur (clés stockées dans le Worker) */
  async provider(name, params, sourceId) {
    if (!this.enabled) throw new SourceError('config', 'Nécessite le proxy JobHub (clé API côté serveur). Configurez-le dans Paramètres.');
    const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();
    return fetchJSON(`${this.url}/search/${name}?${qs}`, { init: { headers: this.headers() }, sourceId, timeout: 20000 });
  },

  /** Relais CORS limité à une liste blanche d'hôtes (voir worker.js) */
  async relay(targetUrl, sourceId, text = false) {
    if (!this.enabled) throw new SourceError('cors', 'Bloqué par CORS ; configurez le proxy JobHub pour relayer cette source');
    return fetchJSON(`${this.url}/relay?url=${encodeURIComponent(targetUrl)}`, { init: { headers: this.headers() }, sourceId, text });
  },
  async ai(task, payload) {
    if (!this.enabled) throw new SourceError('config', "L'assistant IA nécessite le proxy JobHub avec une clé Anthropic configurée côté serveur.");
    const res = await fetch(this.url + '/ai', {
      method: 'POST', headers: { 'Content-Type': 'application/json', ...this.headers() },
      body: JSON.stringify({ task, ...payload })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new SourceError(res.status === 429 ? 'quota' : 'http', data.error || `Erreur IA (HTTP ${res.status})`);
    return data;
  }
};

/** Appel direct puis, en cas de blocage CORS, relais via le proxy s'il est configuré. */
async function directOrRelay(url, sourceId, opts = {}) {
  try { return await fetchJSON(url, { sourceId, ...opts }); }
  catch (e) {
    if (e.kind === 'cors' && proxy.enabled) return proxy.relay(url, sourceId, opts.text);
    throw e;
  }
}

/* ---------------------------------------------------------------------
   2 bis. Collecte serveur (GitHub Actions → jobs.json, même origine)
   Le workflow .github/workflows/collect.yml exécute collect.mjs toutes les
   6 h sur les serveurs de GitHub (pas de CORS, clés dans les Secrets) et
   publie jobs.json à côté du site. Ce sont les réponses brutes des API :
   aucune donnée n'est inventée ; la date de collecte est affichée.
   --------------------------------------------------------------------- */
let SNAP = null, SNAP_AT = 0;
export async function loadSnapshot(force = false) {
  if (!force && SNAP && Date.now() - SNAP_AT < 10 * 60e3) return SNAP;
  let got = null;
  for (const u of snapshotURLs()) {
    try {
      const r = await fetch(u, { cache: 'no-cache', credentials: 'omit' });
      if (!r.ok) continue;
      const d = await r.json();
      if (d && d.sources && (!got || d.generatedAt > got.generatedAt)) got = d;
      if (got && Date.now() - new Date(got.generatedAt).getTime() < 7 * 36e5) break;
    } catch { /* source suivante */ }
  }
  SNAP = got || (SNAP && !SNAP.missing ? SNAP : { sources: {}, missing: true });
  SNAP_AT = Date.now();
  return SNAP;
}
/** Emplacements de jobs.json : à côté du site, puis branche « data » du dépôt (raw.githubusercontent.com, CORS ouvert). */
function snapshotURLs() {
  const urls = ['./jobs.json'];
  const meta = document.querySelector('meta[name="jobhub-data"]')?.content;
  if (meta) urls.push(meta);
  const m = /^([a-z0-9-]+)\.github\.io$/i.exec(location.hostname);
  const repo = location.pathname.split('/').filter(Boolean)[0];
  if (m) urls.push(`https://raw.githubusercontent.com/${m[1]}/${repo || m[1] + '.github.io'}/data/jobs.json`);
  return [...new Set(urls)];
}
export const snapshotInfo = () => SNAP;
export function snapshotHas(id) { const s = SNAP?.sources?.[id]; return !!(s && s.ok && s.data); }
const SNAP_FRESH_MS = 24 * 36e5;
/** Données d'une source : collecte récente d'abord, sinon appel en direct, sinon collecte plus ancienne. */
async function rawFor(id, live) {
  await loadSnapshot();
  const s = SNAP?.sources?.[id];
  const has = !!(s && s.ok && s.data);
  if (has && Date.now() - new Date(s.fetchedAt).getTime() < SNAP_FRESH_MS) return { data: s.data, snap: s.fetchedAt };
  try { return { data: await live(), snap: null }; }
  catch (e) { if (has) return { data: s.data, snap: s.fetchedAt }; throw e; }
}

/* ---------------------------------------------------------------------
   3. Géographie officielle — geo.api.gouv.fr (Etalab, CORS ouvert, sans clé)
   --------------------------------------------------------------------- */
const GEO = 'https://geo.api.gouv.fr';
const geoCache = new Map();
export const geo = {
  async communes(q) {
    q = q.trim(); if (q.length < 2) return [];
    const key = 'c:' + q; if (geoCache.has(key)) return geoCache.get(key);
    const isCP = /^\d{5}$/.test(q);
    const url = `${GEO}/communes?${isCP ? 'codePostal=' + q : 'nom=' + encodeURIComponent(q)}&fields=nom,code,codesPostaux,centre,codeDepartement,codeRegion,population&boost=population&limit=7`;
    const r = await fetchJSON(url, { retries: 0, timeout: 6000 });
    const out = r.map(c => ({
      type: isCP ? 'postcode' : 'commune', label: c.nom + (c.codesPostaux?.[0] ? ` (${isCP ? q : c.codeDepartement})` : ''), name: c.nom,
      code: c.code, postcodes: c.codesPostaux || [], dep: c.codeDepartement, reg: c.codeRegion,
      lat: c.centre?.coordinates?.[1] ?? null, lon: c.centre?.coordinates?.[0] ?? null, population: c.population
    }));
    geoCache.set(key, out); return out;
  },
  async departements() {
    if (geoCache.has('deps')) return geoCache.get('deps');
    const r = await fetchJSON(`${GEO}/departements?fields=nom,code,codeRegion`, { retries: 1, timeout: 8000 });
    geoCache.set('deps', r); return r;
  },
  async regions() {
    if (geoCache.has('regs')) return geoCache.get('regs');
    const r = await fetchJSON(`${GEO}/regions?fields=nom,code`, { retries: 1, timeout: 8000 });
    geoCache.set('regs', r); return r;
  },
  async searchAreas(q) {
    const f = fold(q); if (f.length < 2) return [];
    const out = [];
    try {
      const [deps, regs] = await Promise.all([this.departements(), this.regions()]);
      for (const r of regs) if (fold(r.nom).includes(f)) out.push({ type: 'region', label: r.nom + ' (région)', code: r.code, deps: deps.filter(d => d.codeRegion === r.code).map(d => d.code) });
      for (const d of deps) if (fold(d.nom).includes(f) || d.code === q.trim()) out.push({ type: 'departement', label: `${d.nom} (${d.code})`, code: d.code, reg: d.codeRegion });
    } catch { /* géo indisponible : la recherche texte reste possible */ }
    return out.slice(0, 5);
  },
  /** Commune la plus proche d'un point (géolocalisation du navigateur, avec consentement) */
  async reverse(lat, lon) {
    const r = await fetchJSON(`${GEO}/communes?lat=${lat}&lon=${lon}&fields=nom,code,codesPostaux,centre,codeDepartement,codeRegion&limit=1`, { retries: 0 });
    const c = r[0]; if (!c) return null;
    return { type: 'commune', label: `${c.nom} (${c.codeDepartement})`, name: c.nom, code: c.code, postcodes: c.codesPostaux, dep: c.codeDepartement, reg: c.codeRegion, lat: c.centre.coordinates[1], lon: c.centre.coordinates[0] };
  }
};

export const COUNTRIES = [
  ['fr', 'France'], ['be', 'Belgique'], ['ch', 'Suisse'], ['lu', 'Luxembourg'], ['ca', 'Canada'], ['de', 'Allemagne'], ['gb', 'Royaume-Uni'],
  ['es', 'Espagne'], ['it', 'Italie'], ['nl', 'Pays-Bas'], ['at', 'Autriche'], ['pl', 'Pologne'], ['us', 'États-Unis'], ['au', 'Australie'],
  ['nz', 'Nouvelle-Zélande'], ['br', 'Brésil'], ['mx', 'Mexique'], ['in', 'Inde'], ['sg', 'Singapour'], ['za', 'Afrique du Sud'], ['ie', 'Irlande'], ['pt', 'Portugal']
];
export const countryName = code => (COUNTRIES.find(c => c[0] === String(code || '').toLowerCase()) || [null, code])[1];

/* ---------------------------------------------------------------------
   4. Connecteurs
   Chaque connecteur : { id, name, home, docs, category, mode, defaultOn,
     coverage, terms, search(query, ctx) -> Job[] , detail?(job) -> Job }
   mode : 'direct' (navigateur), 'proxy' (clé côté serveur), 'ats' (pages carrières)
   --------------------------------------------------------------------- */
const C = {};
const def = c => (C[c.id] = c);

const remoteScopeFrom = (...vals) => vals.flat().filter(Boolean).map(v => String(v).trim()).filter(Boolean);

/* --- Remotive : API publique, offres 100 % télétravail ----------------- */
def({
  id: 'remotive', name: 'Remotive', home: 'https://remotive.com', docs: 'https://github.com/remotive-com/remote-jobs-api',
  category: 1, mode: 'direct', defaultOn: true, coverage: 'Monde — télétravail', types: 'Télétravail (tech, marketing, support…)',
  terms: "Lien vers l'annonce Remotive et mention de la source obligatoires ; offres publiées avec 24 h de décalage ; pas de redistribution vers d'autres job boards.",
  async search(q) {
    const params = new URLSearchParams({ limit: '100' });
    if (q.q) params.set('search', q.q);
    const { data: r, snap } = await rawFor(this.id, () => directOrRelay('https://remotive.com/api/remote-jobs?' + params, this.id));
    this._snap = snap;
    return (r.jobs || []).map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.id, url: j.url, title: j.title, company: j.company_name, companyLogo: j.company_logo,
      location: { label: j.candidate_required_location || 'Télétravail' }, remote: 'remote', remoteScope: remoteScopeFrom(String(j.candidate_required_location || '').split(/[,;/]/)),
      contractHint: j.job_type, sector: j.category, tags: j.tags, descriptionHtml: j.description, publishedAt: j.publication_date,
      salary: { label: j.salary || null }, detailLoaded: true
    })).filter(Boolean).filter(j => !snap || textMatches(j, q.q));
  }
});

/* --- Remote OK : API publique JSON ------------------------------------- */
def({
  id: 'remoteok', name: 'Remote OK', home: 'https://remoteok.com', docs: 'https://remoteok.com/api',
  category: 1, mode: 'direct', defaultOn: true, coverage: 'Monde — télétravail', types: 'Télétravail (majoritairement tech)',
  terms: "Mention « Remote OK » et lien direct vers l'annonce Remote OK obligatoires (conditions affichées dans la réponse de l'API).",
  async search(q) {
    const { data: r, snap } = await rawFor(this.id, () => directOrRelay('https://remoteok.com/api', this.id));
    this._snap = snap;
    const list = Array.isArray(r) ? r.filter(x => x && x.id && x.position) : [];
    return list.map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.id, url: j.url || `https://remoteok.com/remote-jobs/${j.id}`, applyUrl: j.apply_url,
      title: j.position, company: j.company, companyLogo: j.company_logo || j.logo, location: { label: j.location || 'Télétravail' }, remote: 'remote',
      remoteScope: remoteScopeFrom(String(j.location || '').split(/[,;/]/)), tags: j.tags, descriptionHtml: j.description, publishedAt: j.date || j.epoch,
      salary: { min: j.salary_min, max: j.salary_max, currency: 'USD', period: 'year' }, detailLoaded: true
    })).filter(Boolean).filter(j => textMatches(j, q.q));
  }
});

/* --- Arbeitnow : API publique (Europe, surtout Allemagne) --------------- */
def({
  id: 'arbeitnow', name: 'Arbeitnow', home: 'https://www.arbeitnow.com', docs: 'https://www.arbeitnow.com/blog/job-board-api',
  category: 1, mode: 'direct', defaultOn: true, coverage: 'Europe (Allemagne majoritaire), télétravail', types: 'Tous secteurs, visa sponsorship',
  terms: "Gratuit sans clé ; usage commercial : contacter l'éditeur. Lien vers l'annonce Arbeitnow conservé.",
  async search(q) {
    const { data: r, snap } = await rawFor(this.id, async () => {
      const pages = await Promise.allSettled([1, 2, 3].map(p => directOrRelay(`https://www.arbeitnow.com/api/job-board-api?page=${p}`, this.id)));
      const ok = pages.filter(p => p.status === 'fulfilled');
      if (!ok.length) throw pages[0].reason;
      return { data: ok.flatMap(p => p.value.data || []) };
    });
    this._snap = snap;
    const list = r.data || [];
    return list.map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.slug, url: j.url, title: j.title, company: j.company_name,
      location: { label: j.location, city: j.location, country: 'de' }, remote: j.remote ? 'remote' : null, remoteScope: j.remote ? ['Europe'] : [],
      contractHint: (j.job_types || []).join(' '), tags: [...(j.tags || []), ...(j.job_types || [])], descriptionHtml: j.description, publishedAt: j.created_at, detailLoaded: true
    })).filter(Boolean).filter(j => textMatches(j, q.q));
  }
});

/* --- Jobicy : API publique télétravail -------------------------------- */
def({
  id: 'jobicy', name: 'Jobicy', home: 'https://jobicy.com', docs: 'https://github.com/Jobicy/remote-jobs-api',
  category: 1, mode: 'direct', defaultOn: true, coverage: 'Monde — télétravail (7 derniers jours)', types: 'Télétravail tous métiers',
  terms: "Conserver Jobicy comme source et l'URL canonique ; pas plus d'une synchronisation automatique par heure ; mise en cache recommandée.",
  async search(q, ctx) {
    const params = new URLSearchParams({ count: '100' });
    const tag = (q.q || '').trim();
    if (tag.length >= 3 && tag.length <= 50) params.set('tag', tag);
    const geoSlug = ctx.where?.type === 'france' || ctx.where?.country === 'fr' ? 'france' : null;
    if (geoSlug) params.set('geo', geoSlug);
    const { data: r, snap } = await rawFor(this.id, async () => {
      try { return await directOrRelay('https://jobicy.com/api/v2/remote-jobs?' + params, this.id); }
      catch (e) { if (e.kind === 'http' && e.status === 404) return directOrRelay('https://jobicy.com/api/jobs?' + params, this.id); throw e; }
    });
    this._snap = snap;
    return (r.jobs || []).map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.id, url: j.url, title: j.jobTitle, company: j.companyName, companyLogo: j.companyLogo,
      location: { label: j.jobGeo || 'Télétravail' }, remote: 'remote', remoteScope: remoteScopeFrom(String(j.jobGeo || '').split(/[,;/]/)),
      contractHint: [].concat(j.jobType || []).join(' '), sector: [].concat(j.jobIndustry || []).join(', '), tags: [].concat(j.jobIndustry || []),
      experience: { label: j.jobLevel }, excerpt: j.jobExcerpt, descriptionHtml: j.jobDescription, publishedAt: j.pubDate,
      salary: { min: j.annualSalaryMin ?? j.salaryMin, max: j.annualSalaryMax ?? j.salaryMax, currency: j.salaryCurrency, period: j.salaryPeriod || 'year' }, detailLoaded: true
    })).filter(Boolean).filter(j => textMatches(j, q.q));
  }
});

/* --- Himalayas : API publique (recherche + vérification d'expiration) -- */
def({
  id: 'himalayas', name: 'Himalayas', home: 'https://himalayas.app', docs: 'https://himalayas.app/docs/remote-jobs-api',
  category: 1, mode: 'direct', defaultOn: true, coverage: 'Monde — télétravail, filtre pays', types: 'Télétravail, salaires, séniorité',
  terms: "Crédit visible « Himalayas » + lien vers himalayas.app ; candidater via applicationLink ; pas de redistribution vers d'autres agrégateurs ni de balisage JobPosting.",
  async search(q, ctx) {
    const params = new URLSearchParams();
    if (q.q) params.set('q', q.q);
    const country = ctx.where?.type === 'france' ? 'France' : ctx.where?.type === 'country' ? ctx.where.label : null;
    if (country) params.set('country', country);
    const { data: r, snap } = await rawFor(this.id, async () => {
      const pages = await Promise.allSettled([1, 2].map(p => directOrRelay(`https://himalayas.app/jobs/api/search?${params}&page=${p}`, this.id)));
      const ok = pages.filter(p => p.status === 'fulfilled');
      if (!ok.length) throw pages[0].reason;
      return { jobs: ok.flatMap(p => p.value.jobs || []) };
    });
    this._snap = snap;
    return (r.jobs || []).map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.guid || j.applicationLink, url: j.guid || j.applicationLink, applyUrl: j.applicationLink,
      title: j.title, company: j.companyName, companyLogo: j.companyLogo, location: { label: (j.locationRestrictions || []).join(', ') || 'Télétravail (monde)' },
      remote: 'remote', remoteScope: (j.locationRestrictions || []).length ? j.locationRestrictions : ['Worldwide'],
      contractHint: j.employmentType, experience: { label: [].concat(j.seniority || []).join(', ') }, tags: [...(j.categories || []), ...(j.parentCategories || [])],
      excerpt: j.excerpt, descriptionHtml: j.description, publishedAt: j.pubDate, expiresAt: j.expiryDate,
      salary: { min: j.minSalary, max: j.maxSalary, currency: j.currency, period: j.salaryPeriod || 'year' }, detailLoaded: true
    })).filter(Boolean).filter(j => !snap || textMatches(j, q.q));
  }
});

/* --- The Muse : API publique (USA surtout) ----------------------------- */
def({
  id: 'themuse', name: 'The Muse', home: 'https://www.themuse.com', docs: 'https://www.themuse.com/developers/api/v2',
  category: 1, mode: 'direct', defaultOn: false, coverage: 'États-Unis, quelques villes internationales', types: 'Tous niveaux, grandes entreprises',
  terms: 'Clé facultative pour un quota supérieur (non utilisée ici). Lien vers The Muse conservé.',
  async search(q, ctx) {
    const params = new URLSearchParams({ page: '0', descending: 'true' });
    if (ctx.where?.type === 'country' && ctx.where.code === 'us') params.set('location', 'Flexible / Remote');
    if (q.remote.includes('remote')) params.set('location', 'Flexible / Remote');
    const r = await directOrRelay('https://www.themuse.com/api/public/jobs?' + params, this.id);
    return (r.results || []).map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.id, url: j.refs?.landing_page, title: j.name, company: j.company?.name,
      location: { label: (j.locations || []).map(l => l.name).join(' · ') }, remote: (j.locations || []).some(l => /remote|flexible/i.test(l.name)) ? 'remote' : null,
      experience: { label: (j.levels || []).map(l => l.name).join(', ') }, sector: (j.categories || []).map(c => c.name).join(', '),
      tags: (j.categories || []).map(c => c.name), descriptionHtml: j.contents, publishedAt: j.publication_date, detailLoaded: true
    })).filter(Boolean).filter(j => textMatches(j, q.q));
  }
});

/* --- Pages carrières (ATS) : Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee
   Ces API sont publiques par entreprise : l'utilisateur ajoute les entreprises
   suivies (page « Entreprises »). ---------------------------------------- */
export const ATS = {
  greenhouse: {
    label: 'Greenhouse', docs: 'https://developers.greenhouse.io/job-board.html', example: 'datadog',
    list: s => `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(s)}/jobs?content=true`,
    map: (r, b) => (r.jobs || []).map(j => ({ sourceId: `${b.slug}-${j.id}`, url: j.absolute_url, title: j.title, company: b.label || r.meta?.name || b.slug, location: { label: j.location?.name }, descriptionHtml: decodeEntities(j.content || ''), publishedAt: j.first_published || j.updated_at, tags: (j.departments || []).map(d => d.name), detailLoaded: !!j.content }))
  },
  lever: {
    label: 'Lever', docs: 'https://github.com/lever/postings-api', example: 'mistral',
    list: s => `https://api.lever.co/v0/postings/${encodeURIComponent(s)}?mode=json`,
    map: (r, b) => (Array.isArray(r) ? r : []).map(j => ({ sourceId: j.id, url: j.hostedUrl, applyUrl: j.applyUrl, title: j.text, company: b.label || b.slug, location: { label: j.categories?.location || (j.categories?.allLocations || []).join(', ') }, remote: j.workplaceType === 'remote' ? 'remote' : j.workplaceType === 'hybrid' ? 'hybrid' : j.workplaceType === 'onsite' ? 'onsite' : null, contractHint: j.categories?.commitment, tags: [j.categories?.team, j.categories?.department].filter(Boolean), descriptionHtml: (j.description || '') + (j.lists || []).map(l => `<h4>${l.text}</h4><ul>${l.content}</ul>`).join('') + (j.additional || ''), publishedAt: j.createdAt, salary: j.salaryRange ? { min: j.salaryRange.min, max: j.salaryRange.max, currency: j.salaryRange.currency, period: /year/i.test(j.salaryRange.interval) ? 'year' : /month/i.test(j.salaryRange.interval) ? 'month' : /hour/i.test(j.salaryRange.interval) ? 'hour' : null } : null, detailLoaded: true }))
  },
  ashby: {
    label: 'Ashby', docs: 'https://developers.ashbyhq.com/docs/public-job-posting-api', example: 'openai',
    list: s => `https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(s)}?includeCompensation=true`,
    map: (r, b) => (r.jobs || []).filter(j => j.isListed !== false).map(j => ({ sourceId: j.id || j.jobUrl, url: j.jobUrl, applyUrl: j.applyUrl, title: j.title, company: b.label || b.slug, location: { label: j.location || (j.address?.postalAddress?.addressLocality) }, remote: j.isRemote ? 'remote' : (j.workplaceType === 'Hybrid' ? 'hybrid' : null), contractHint: j.employmentType, tags: [j.department, j.team].filter(Boolean), descriptionHtml: j.descriptionHtml, publishedAt: j.publishedAt, salary: { label: j.compensation?.compensationTierSummary || null }, detailLoaded: true }))
  },
  smartrecruiters: {
    label: 'SmartRecruiters', docs: 'https://developers.smartrecruiters.com/docs/posting-api', example: 'BoschGroup',
    list: s => `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(s)}/postings?limit=100`,
    map: (r, b) => (r.content || []).map(j => ({ sourceId: j.id, url: j.ref ? `https://jobs.smartrecruiters.com/${encodeURIComponent(b.slug)}/${j.id}` : null, title: j.name, company: j.company?.name || b.label || b.slug, location: { label: [j.location?.city, j.location?.country?.toUpperCase?.()].filter(Boolean).join(', '), city: j.location?.city, country: j.location?.country, postcode: j.location?.postalCode }, remote: j.location?.remote ? 'remote' : (j.location?.hybrid ? 'hybrid' : null), contractHint: j.typeOfEmployment?.label, experience: { label: j.experienceLevel?.label }, sector: j.industry?.label, tags: [j.department?.label, j.function?.label].filter(Boolean), publishedAt: j.releasedDate, detailLoaded: false })),
    detail: (job, b) => `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(b.slug)}/postings/${job.id.split(':').pop().replace(b.slug + '-', '')}`
  },
  recruitee: {
    label: 'Recruitee', docs: 'https://docs.recruitee.com/reference/offers', example: 'nom-entreprise',
    list: s => `https://${encodeURIComponent(s)}.recruitee.com/api/offers/`,
    map: (r, b) => (r.offers || []).map(j => ({ sourceId: j.id, url: j.careers_url || j.careers_apply_url, applyUrl: j.careers_apply_url, title: j.title, company: j.company_name || b.label || b.slug, location: { label: j.location, city: j.city, country: j.country_code, postcode: j.postal_code }, remote: j.remote ? 'remote' : (j.hybrid ? 'hybrid' : (j.on_site ? 'onsite' : null)), contractHint: j.employment_type_code, experience: { label: j.experience_code }, education: { label: j.education_code }, sector: j.category_code, tags: j.tags || [], descriptionHtml: (j.description || '') + (j.requirements || ''), publishedAt: j.published_at || j.created_at, salary: j.salary ? { min: j.salary.min, max: j.salary.max, currency: j.salary.currency, period: j.salary.period } : null, detailLoaded: true }))
  }
};
function decodeEntities(s) { const t = document.createElement('textarea'); t.innerHTML = s; return t.value; }

def({
  id: 'ats', name: 'Pages carrières suivies', home: '#/entreprises', docs: '#/entreprises',
  category: 1, mode: 'ats', defaultOn: true, coverage: 'Entreprises que vous ajoutez (Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee)', types: 'Offres officielles publiées par les employeurs',
  terms: 'API publiques des éditeurs ATS, prévues pour afficher les offres de chaque entreprise sur des sites tiers.',
  async search(q) {
    const boards = store.s.settings.atsBoards || [];
    if (!boards.length) throw new SourceError('config', "Aucune entreprise suivie : ajoutez-en dans « Entreprises ».");
    const res = await Promise.allSettled(boards.map(b => fetchBoard(b)));
    const jobs = res.filter(r => r.status === 'fulfilled').flatMap(r => r.value);
    const failed = res.filter(r => r.status === 'rejected').length;
    if (!jobs.length && failed) throw res.find(r => r.status === 'rejected').reason;
    return jobs.filter(j => textMatches(j, q.q));
  }
});

export async function fetchBoard(b) {
  const a = ATS[b.ats]; if (!a) throw new SourceError('config', 'ATS inconnu');
  const r = await directOrRelay(a.list(b.slug), 'ats:' + b.ats + ':' + b.slug);
  return a.map(r, b).map(p => makeJob({ ...p, source: 'ats', sourceName: `${b.label || b.slug} · ${a.label}`, sourceId: `${b.ats}-${p.sourceId}` })).filter(Boolean);
}

/* --- Sources nécessitant une clé : passent par le proxy (worker.js) ---- */
const FT_CONTRACT = { CDI: 'CDI', CDD: 'CDD', MIS: 'INTERIM', SAI: 'CDD', LIB: 'FREELANCE', FRA: 'FREELANCE', REP: 'FREELANCE', CCE: 'CDI', TTI: 'INTERIM', DDI: 'CDD', DIN: 'CDI' };
def({
  id: 'francetravail', name: 'France Travail', home: 'https://francetravail.io', docs: 'https://francetravail.io/data/api/offres-emploi',
  category: 2, mode: 'proxy', defaultOn: true, coverage: 'France entière (communes, départements, régions, rayon km)', types: 'Toutes offres diffusées par France Travail et ses partenaires',
  terms: "Inscription francetravail.io + habilitation à l'API Offres d'emploi v2 (OAuth2 client credentials). En décembre 2026, data.gouv.fr indique que l'API n'est plus exposée aux nouveaux inscrits le temps d'une revue des conditions de réutilisation.",
  async search(q, ctx) {
    const p = { q: q.q, range: '0-149', sort: q.sort === 'date' ? 1 : 0 };
    const w = ctx.where;
    if (w?.type === 'commune' || w?.type === 'postcode') { p.commune = w.code; p.distance = Math.min(q.radius || 10, 200); }
    else if (w?.type === 'departement') p.departement = w.code;
    else if (w?.type === 'region') p.region = w.code;
    if (q.contracts.length) p.typeContrat = q.contracts.map(c => ({ CDI: 'CDI', CDD: 'CDD', INTERIM: 'MIS', FREELANCE: 'LIB' }[c])).filter(Boolean).join(',');
    if (q.contracts.some(c => c === 'ALTERNANCE' || c === 'APPRENTISSAGE')) p.natureContrat = 'E2,FS';
    if (q.workTime.length === 1) p.dureeHebdo = q.workTime[0] === 'full' ? 1 : 2;
    if (q.postedWithin) p.publieeDepuis = [1, 3, 7, 14, 31].find(d => d >= q.postedWithin) || 31;
    if (q.beginner) p.experience = 1;
    const { data: r, snap } = await rawFor(this.id, () => proxy.provider('francetravail', p, this.id));
    this._snap = snap;
    return (r.resultats || []).map(o => makeJob({
      source: this.id, sourceName: this.name, sourceId: o.id,
      url: o.origineOffre?.urlOrigine || `https://candidat.francetravail.fr/offres/recherche/detail/${o.id}`,
      title: o.intitule, company: o.entreprise?.nom, companyLogo: o.entreprise?.logo,
      location: { label: o.lieuTravail?.libelle, city: (o.lieuTravail?.libelle || '').replace(/^\d+\s*-\s*/, ''), postcode: o.lieuTravail?.codePostal, department: (o.lieuTravail?.codePostal || '').slice(0, 2), country: 'fr', lat: o.lieuTravail?.latitude, lon: o.lieuTravail?.longitude },
      contracts: [FT_CONTRACT[o.typeContrat], o.alternance ? 'ALTERNANCE' : null].filter(Boolean),
      contractHint: o.typeContratLibelle, workTime: /partiel/i.test(o.dureeTravailLibelleConverti || '') ? 'part' : /plein/i.test(o.dureeTravailLibelleConverti || '') ? 'full' : null,
      salary: { label: o.salaire?.libelle || null },
      experience: { label: o.experienceLibelle, beginnerOk: o.experienceExige === 'D' ? true : null, level: o.experienceExige === 'D' ? 'junior' : null },
      education: { label: (o.formations || []).map(f => f.niveauLibelle).join(', '), noDiploma: (o.formations || []).length === 0 ? null : null },
      sector: o.secteurActiviteLibelle || o.romeLibelle, tags: [o.romeLibelle, ...(o.competences || []).map(c => c.libelle)].filter(Boolean),
      descriptionText: o.description, publishedAt: o.dateCreation, detailLoaded: true
    })).filter(Boolean).filter(j => !snap || textMatches(j, q.q));
  }
});

const ADZUNA_COUNTRIES = ['gb', 'us', 'at', 'au', 'be', 'br', 'ca', 'ch', 'de', 'es', 'fr', 'in', 'it', 'mx', 'nl', 'nz', 'pl', 'sg', 'za'];
def({
  id: 'adzuna', name: 'Adzuna', home: 'https://www.adzuna.fr', docs: 'https://developer.adzuna.com/docs/search',
  category: 2, mode: 'proxy', defaultOn: true, coverage: '19 pays dont France, Belgique, Suisse, Canada, Royaume-Uni, Allemagne, USA', types: 'Agrégateur tous secteurs (intérim, CDI, CDD…), coordonnées GPS',
  terms: "Inscription gratuite developer.adzuna.com (app_id + app_key) ; attribution « Jobs by Adzuna » requise ; redirection via redirect_url.",
  async search(q, ctx) {
    const w = ctx.where;
    const country = w?.type === 'country' ? w.code : (w?.type === 'world' ? (store.s.settings.defaultCountry || 'fr') : 'fr');
    if (!ADZUNA_COUNTRIES.includes(country)) throw new SourceError('config', `Adzuna ne couvre pas ce pays (${country.toUpperCase()})`);
    const p = { country, what: q.q, results_per_page: 50, page: 1, sort_by: q.sort === 'date' ? 'date' : q.sort === 'salary' ? 'salary' : 'relevance' };
    if (w?.type === 'commune' || w?.type === 'postcode') { p.where = w.name || w.label; p.distance = q.radius || 10; }
    else if (w?.type === 'departement' || w?.type === 'region') p.where = w.label.replace(/\s*\(.*\)$/, '');
    if (q.salaryMin) p.salary_min = q.salaryMin;
    if (q.salaryMax) p.salary_max = q.salaryMax;
    if (q.postedWithin) p.max_days_old = q.postedWithin;
    if (q.workTime.length === 1) p[q.workTime[0] === 'full' ? 'full_time' : 'part_time'] = 1;
    if (q.contracts.length === 1 && q.contracts[0] === 'CDI') p.permanent = 1;
    if (q.contracts.length === 1 && q.contracts[0] === 'CDD') p.contract = 1;
    if (q.company) p.company = q.company;
    const { data: r, snap } = await rawFor(this.id, () => proxy.provider('adzuna', p, this.id));
    this._snap = snap;
    return (r.results || []).map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.id, url: j.redirect_url, title: stripHTML(j.title), company: j.company?.display_name,
      location: { label: j.location?.display_name, city: (j.location?.area || []).slice(-1)[0], region: (j.location?.area || [])[1], country, lat: j.latitude, lon: j.longitude },
      contracts: [j.contract_type === 'permanent' ? 'CDI' : j.contract_type === 'contract' ? 'CDD' : null].filter(Boolean),
      workTime: j.contract_time === 'full_time' ? 'full' : j.contract_time === 'part_time' ? 'part' : null,
      salary: { min: j.salary_min, max: j.salary_max, currency: { gb: 'GBP', us: 'USD', ca: 'CAD', au: 'AUD', ch: 'CHF', in: 'INR', br: 'BRL', mx: 'MXN', nz: 'NZD', pl: 'PLN', sg: 'SGD', za: 'ZAR' }[country] || 'EUR', period: 'year', predicted: j.salary_is_predicted === '1' || j.salary_is_predicted === 1 },
      sector: j.category?.label, tags: [j.category?.label].filter(Boolean), excerpt: stripHTML(j.description), descriptionText: stripHTML(j.description), publishedAt: j.created, detailLoaded: false
    })).filter(Boolean).filter(j => !snap || textMatches(j, q.q));
  }
});

def({
  id: 'jooble', name: 'Jooble', home: 'https://fr.jooble.org', docs: 'https://jooble.org/api/about',
  category: 2, mode: 'proxy', defaultOn: true, coverage: 'Près de 70 pays (clé par pays), dont la France', types: 'Agrégateur tous secteurs',
  terms: 'Clé gratuite sur demande (100 requêtes/jour/clé par défaut) ; lien de redirection Jooble conservé.',
  async search(q, ctx) {
    const w = ctx.where;
    const p = { keywords: q.q || '', location: w && !['france', 'world'].includes(w.type) ? (w.name || w.label).replace(/\s*\(.*\)$/, '') : (w?.type === 'france' ? 'France' : ''), page: 1 };
    if (w?.type === 'commune' || w?.type === 'postcode') p.radius = [0, 4, 8, 16, 26, 40, 80].reduce((a, b) => Math.abs(b - (q.radius || 0)) < Math.abs(a - (q.radius || 0)) ? b : a);
    if (q.salaryMin) p.salary = q.salaryMin;
    if (q.company) p.companysearch = 'false';
    const { data: r, snap } = await rawFor(this.id, () => proxy.provider('jooble', p, this.id));
    this._snap = snap;
    return (r.jobs || []).map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.id, url: j.link, title: stripHTML(j.title), company: j.company,
      location: { label: j.location }, contractHint: j.type, salary: { label: j.salary || null }, excerpt: stripHTML(j.snippet),
      descriptionText: stripHTML(j.snippet), publishedAt: j.updated, tags: j.source ? ['via ' + j.source] : [], detailLoaded: false
    })).filter(Boolean).filter(j => !snap || textMatches(j, q.q));
  }
});

def({
  id: 'reed', name: 'Reed', home: 'https://www.reed.co.uk', docs: 'https://www.reed.co.uk/developers/jobseeker',
  category: 2, mode: 'proxy', defaultOn: false, coverage: 'Royaume-Uni', types: 'Tous secteurs, intérim inclus',
  terms: 'Clé gratuite (authentification Basic) ; lien vers reed.co.uk conservé.',
  async search(q, ctx) {
    const w = ctx.where;
    const p = { keywords: q.q, locationName: w && w.type !== 'world' ? w.label.replace(/\s*\(.*\)$/, '') : undefined, distanceFromLocation: q.radius, minimumSalary: q.salaryMin, maximumSalary: q.salaryMax, resultsToTake: 100 };
    if (q.contracts.includes('CDI')) p.permanent = 'true';
    if (q.contracts.includes('CDD')) p.contract = 'true';
    if (q.contracts.includes('INTERIM')) p.temp = 'true';
    if (q.workTime.includes('part')) p.partTime = 'true';
    if (q.workTime.includes('full')) p.fullTime = 'true';
    const r = await proxy.provider('reed', p, this.id);
    return (r.results || []).map(j => makeJob({
      source: this.id, sourceName: this.name, sourceId: j.jobId, url: j.jobUrl, title: j.jobTitle, company: j.employerName,
      location: { label: j.locationName, city: j.locationName, country: 'gb' }, salary: { min: j.minimumSalary, max: j.maximumSalary, currency: j.currency || 'GBP', period: 'year' },
      descriptionText: stripHTML(j.jobDescription), publishedAt: parseUKDate(j.date), expiresAt: parseUKDate(j.expirationDate), detailLoaded: false
    })).filter(Boolean);
  }
});
function parseUKDate(s) { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(s || ''); return m ? `${m[3]}-${m[2]}-${m[1]}` : s; }

def({
  id: 'usajobs', name: 'USAJOBS', home: 'https://www.usajobs.gov', docs: 'https://developer.usajobs.gov/api-reference/get-api-search',
  category: 2, mode: 'proxy', defaultOn: false, coverage: 'États-Unis — emploi public fédéral', types: 'Fonction publique fédérale US',
  terms: 'Clé gratuite + e-mail déclaré dans l\'en-tête User-Agent (côté proxy).',
  async search(q, ctx) {
    const w = ctx.where;
    const p = { Keyword: q.q, LocationName: w && w.type !== 'world' && w.type !== 'country' ? w.label : undefined, ResultsPerPage: 100, DatePosted: q.postedWithin || undefined };
    const r = await proxy.provider('usajobs', p, this.id);
    return (r.SearchResult?.SearchResultItems || []).map(it => { const j = it.MatchedObjectDescriptor || {}; const rem = (j.PositionRemuneration || [])[0] || {};
      return makeJob({
        source: this.id, sourceName: this.name, sourceId: j.PositionID || it.MatchedObjectId, url: j.PositionURI, applyUrl: (j.ApplyURI || [])[0], title: j.PositionTitle, company: j.OrganizationName,
        location: { label: j.PositionLocationDisplay, country: 'us', lat: (j.PositionLocation || [])[0]?.Latitude, lon: (j.PositionLocation || [])[0]?.Longitude },
        contractHint: (j.PositionSchedule || []).map(s => s.Name).join(' '), salary: { min: +rem.MinimumRange, max: +rem.MaximumRange, currency: 'USD', period: /hour/i.test(rem.RateIntervalCode || '') ? 'hour' : 'year' },
        descriptionText: j.UserArea?.Details?.JobSummary || j.QualificationSummary, publishedAt: j.PublicationStartDate, expiresAt: j.ApplicationCloseDate, detailLoaded: true
      }); }).filter(Boolean);
  }
});

export const CONNECTORS = C;

/* ---------------------------------------------------------------------
   5. Catalogue documentaire complet (fiches techniques) — y compris les
      sources NON intégrées, avec la raison. Rien n'est présenté comme
      connecté s'il ne l'est pas.
   --------------------------------------------------------------------- */
export const CATEGORY_LABELS = {
  1: 'API officielles gratuites et accessibles',
  2: 'API officielles nécessitant une inscription',
  3: 'Flux RSS et flux publics autorisés',
  4: 'Flux partenaires et agrégateurs',
  5: 'Connecteurs accessibles sous conditions',
  6: 'Sources non accessibles ou interdites'
};
export const SOURCE_CATALOG = [
  // Intégrées (connecteurs ci-dessus) : documentées dans SOURCES.md
  { name: 'Careerjet', cat: 4, status: 'à intégrer', url: 'https://www.careerjet.com/partners/api', why: "API d'affiliation (identifiant partenaire, IP et user-agent de l'utilisateur requis). Ajout prévu dans le proxy après inscription." },
  { name: 'Talent.com', cat: 4, status: 'partenaire', url: 'https://www.talent.com/publishers', why: 'Flux réservés aux éditeurs partenaires (accord commercial).' },
  { name: 'Jobijoba', cat: 4, status: 'partenaire', url: 'https://www.jobijoba.com', why: 'API partenaire sur contrat ; pas d’accès public documenté.' },
  { name: 'Optioncarriere (Careerjet FR)', cat: 4, status: 'via Careerjet', url: 'https://www.optioncarriere.com', why: 'Même groupe que Careerjet : couvert par son API partenaire.' },
  { name: 'EURES (portail européen)', cat: 5, status: 'partenaires uniquement', url: 'https://eures.europa.eu', why: "Échange de données réservé aux membres/partenaires EURES (services publics de l'emploi)." },
  { name: 'EURAXESS', cat: 5, status: 'pas d’API publique', url: 'https://euraxess.ec.europa.eu', why: 'Offres de recherche consultables en ligne ; aucune API publique documentée.' },
  { name: 'Choisir le service public / Place de l’emploi public', cat: 5, status: 'pas d’API publique', url: 'https://choisirleservicepublic.gouv.fr', why: 'Aucune API publique documentée à ce jour ; consultation via le site.' },
  { name: 'APEC', cat: 5, status: 'partenaires', url: 'https://www.apec.fr', why: 'Pas d’API publique ; diffusion via partenariats.' },
  { name: 'La bonne alternance (API apprentissage)', cat: 2, status: 'à intégrer', url: 'https://api.apprentissage.beta.gouv.fr', why: 'API publique de l’État pour l’alternance, accès par jeton sur demande ; ajout prévu dans le proxy.' },
  { name: 'data.gouv.fr — Offres diffusées à France Travail', cat: 3, status: 'jeu de données trimestriel', url: 'https://www.data.gouv.fr/datasets/offres-demploi-diffusees-a-france-travail', why: 'Jeu de données brut mis à jour chaque trimestre : inadapté à une recherche en direct (offres périmées).' },
  { name: 'Workable (pages carrières)', cat: 5, status: 'à valider', url: 'https://apply.workable.com', why: 'Widget public par entreprise ; à ajouter après test CORS/conditions.' },
  { name: 'Personio (pages carrières)', cat: 5, status: 'XML par entreprise', url: 'https://developer.personio.de/docs/retrieving-open-job-positions', why: 'Flux XML public par entreprise ; nécessite le relais du proxy (pas de CORS).' },
  { name: 'Workday / SAP SuccessFactors', cat: 5, status: 'non standard', url: 'https://www.workday.com', why: 'Pas d’API publique uniforme ; endpoints internes non documentés : non utilisés.' },
  { name: 'StepStone / Totaljobs / Xing', cat: 5, status: 'partenaires', url: 'https://www.stepstone.de', why: 'API réservées aux clients/partenaires.' },
  { name: 'Adecco, Manpower, Randstad, Crit, Synergie, Start People, Proman, Supplay, Actual, Partnaire, Samsic, Expectra, Robert Half, Hays, Michael Page', cat: 4, status: 'via agrégateurs', url: 'https://www.adzuna.fr', why: "Aucune API publique ; leurs offres remontent en grande partie via France Travail, Adzuna et Jooble (multidiffusion). Pas de scraping de leurs sites." },
  { name: 'Indeed', cat: 6, status: 'interdit', url: 'https://www.indeed.com/legal', why: "API de recherche publique fermée ; CGU interdisant l'extraction automatisée. Non intégré." },
  { name: 'LinkedIn Jobs', cat: 6, status: 'interdit', url: 'https://www.linkedin.com/legal/user-agreement', why: "Aucune API de recherche publique ; scraping interdit par les CGU (et sanctionné). Non intégré." },
  { name: 'Glassdoor', cat: 6, status: 'fermé', url: 'https://www.glassdoor.com', why: 'API publique fermée ; extraction interdite.' },
  { name: 'Welcome to the Jungle', cat: 6, status: 'pas d’API publique', url: 'https://www.welcometothejungle.com', why: "Pas d'API publique ; extraction non autorisée." },
  { name: 'HelloWork / RegionsJob, Meteojob, Monster, Cadremploi, Keljob, JobTeaser, StudentJob, Leboncoin Emploi, SimplyHired', cat: 6, status: 'pas d’API publique', url: '#', why: "Pas d'API publique documentée pour la recherche ; extraction non autorisée par leurs CGU. Une partie de leurs offres est multidiffusée et remonte via France Travail/Adzuna/Jooble." },
  { name: 'Cap emploi / Missions locales', cat: 5, status: 'pas de flux', url: 'https://www.capemploi.info', why: 'Offres diffusées via France Travail ; pas de flux distinct.' }
];

/* ---------------------------------------------------------------------
   6. Orchestrateur de recherche multi-sources
   --------------------------------------------------------------------- */
export function enabledConnectors() {
  const en = store.s.settings.enabledSources;
  return Object.values(C).filter(c => en ? en.includes(c.id) : c.defaultOn);
}

/**
 * Lance la recherche sur toutes les sources actives en parallèle.
 * onProgress(sourceId, {state:'loading'|'ok'|'error'|'skipped', count, error, ms})
 */
export async function searchAll(query, { onProgress = () => {}, onJobs = () => {}, only = null } = {}) {
  const list = only ? enabledConnectors().filter(c => only.includes(c.id)) : enabledConnectors();
  const ctx = { where: query.where };
  const stats = { ...store.s.sourceStats };
  await loadSnapshot();
  await Promise.all(list.map(async c => {
    if (c.mode === 'proxy' && !proxy.enabled && !snapshotHas(c.id)) {
      onProgress(c.id, { state: 'skipped', error: 'Clé API requise : ajoutez-la dans les Secrets GitHub (collecte) ou configurez le proxy' });
      return;
    }
    if (c.mode === 'ats' && !(store.s.settings.atsBoards || []).length) { onProgress(c.id, { state: 'skipped', error: 'Aucune entreprise suivie' }); return; }
    const t0 = performance.now();
    onProgress(c.id, { state: 'loading' });
    try {
      const jobs = await c.search(query, ctx);
      const ms = Math.round(performance.now() - t0);
      stats[c.id] = { ...(stats[c.id] || {}), lastOk: nowISO(), lastCount: jobs.length, lastMs: ms, lastError: null, via: c._snap ? 'collecte' : 'direct', snapAt: c._snap || null };
      onProgress(c.id, { state: 'ok', count: jobs.length, ms, snap: c._snap || null });
      onJobs(jobs, c.id);
    } catch (e) {
      stats[c.id] = { ...(stats[c.id] || {}), lastError: { at: nowISO(), kind: e.kind || 'unknown', message: e.message } };
      onProgress(c.id, { state: 'error', error: e.message, kind: e.kind });
      console.warn(`[JobHub] ${c.name} :`, e.message);
    }
  }));
  store.set('sourceStats', stats);
}

/** Test réel d'une source depuis le navigateur (page « Sources »). */
export async function testSource(id) {
  const c = C[id];
  const t0 = performance.now();
  const jobs = await c.search({ ...normalizeTestQuery() }, { where: null });
  return { count: jobs.length, ms: Math.round(performance.now() - t0), sample: jobs[0] || null };
}
function normalizeTestQuery() { return { q: '', where: null, radius: 30, remote: [], contracts: [], workTime: [], levels: [], sort: 'relevance', postedWithin: null, salaryMin: null, salaryMax: null, company: '' }; }

/* ---------------------------------------------------------------------
   7. Vérification de validité d'une annonce (sources qui le permettent)
   --------------------------------------------------------------------- */
export async function verifyJob(job) {
  // Himalayas : endpoint officiel de contrôle (200 actif, 410/404 expiré)
  if (job.source === 'himalayas') {
    const m = /himalayas\.app\/companies\/([^/]+)\/jobs\/([^/?#]+)/.exec(job.url);
    if (m) {
      try { await fetchJSON(`https://himalayas.app/jobs/api/companies/${m[1]}/jobs/${m[2]}`, { retries: 0 }); return { ...job, verifiedAt: nowISO(), closed: false }; }
      catch (e) { if (e.kind === 'http' && (e.status === 410 || e.status === 404)) return { ...job, closed: true, verifiedAt: nowISO() }; throw e; }
    }
  }
  // Pages carrières : l'offre est-elle toujours publiée ?
  if (job.source === 'ats') {
    const [ats, ...rest] = job.id.replace(/^ats:/, '').split('-');
    const board = (store.s.settings.atsBoards || []).find(b => b.ats === ats && job.sourceName.startsWith(b.label || b.slug));
    if (board) {
      const jobs = await fetchBoard(board);
      const still = jobs.some(j => j.id === job.id);
      return { ...job, closed: !still, verifiedAt: nowISO() };
    }
  }
  // Autres sources : on relance la source et on cherche l'identifiant
  const c = C[job.source];
  if (c) {
    const jobs = await c.search({ ...normalizeTestQuery(), q: job.title.split(' ').slice(0, 3).join(' ') }, { where: null });
    if (jobs.some(j => j.id === job.id)) return { ...job, verifiedAt: nowISO(), closed: false };
    return { ...job, verifiedUnknown: true };
  }
  throw new SourceError('config', 'Vérification impossible pour cette source');
}

/* ---------------------------------------------------------------------
   8. Lecture de CV (PDF / DOCX) — bibliothèques chargées à la demande,
      traitement 100 % local dans le navigateur.
   --------------------------------------------------------------------- */
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.min.mjs';
const PDFJS_WORKER = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/pdf.worker.min.mjs';
const MAMMOTH = 'https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js';

export async function readCVFile(file) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'pdf' || file.type === 'application/pdf') {
    const pdfjs = await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ PDFJS);
    pdfjs.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    let text = '';
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      let lastY = null;
      for (const it of tc.items) { if (lastY !== null && Math.abs(it.transform[5] - lastY) > 2) text += '\n'; text += it.str + (it.hasEOL ? '\n' : ' '); lastY = it.transform[5]; }
      text += '\n\n';
    }
    return { text: text.replace(/[ \t]+\n/g, '\n').trim(), pages: doc.numPages, kind: 'pdf' };
  }
  if (ext === 'docx') {
    if (!window.mammoth) await loadScript(MAMMOTH);
    const r = await window.mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    return { text: r.value.trim(), pages: null, kind: 'docx' };
  }
  if (ext === 'txt' || file.type.startsWith('text/')) return { text: (await file.text()).trim(), pages: null, kind: 'txt' };
  throw new SourceError('config', 'Format non pris en charge : PDF, DOCX ou TXT');
}
function loadScript(src) {
  return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.crossOrigin = 'anonymous'; s.onload = res; s.onerror = () => rej(new SourceError('network', 'Impossible de charger le lecteur DOCX')); document.head.appendChild(s); });
}
