/* =====================================================================
   JobHub — data.js
   Modèle de données unique, normalisation, déduplication, stockage local
   (IndexedDB + localStorage), référentiels (compétences, métiers),
   moteur de correspondance CV ↔ annonce, moteur d'alertes.
   Aucune donnée d'annonce n'est inventée ici : ce fichier ne contient que
   des référentiels (vocabulaire) et de la logique.
   ===================================================================== */

/* ---------------------------------------------------------------------
   1. Utilitaires
   --------------------------------------------------------------------- */
export const nowISO = () => new Date().toISOString();
export const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function fold(s) {
  return String(s ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9+#.]+/g, ' ').trim();
}

export function escapeHTML(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function stripHTML(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(String(html), 'text/html');
  return (doc.body.textContent || '').replace(/\s+\n/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}

/** Nettoyage strict du HTML des descriptions (liste blanche). */
const ALLOWED_TAGS = new Set(['P', 'BR', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'H2', 'H3', 'H4', 'H5', 'A', 'BLOCKQUOTE', 'SPAN', 'DIV', 'U']);
export function sanitizeHTML(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString('<div>' + String(html) + '</div>', 'text/html');
  const walk = (node) => {
    [...node.childNodes].forEach(child => {
      if (child.nodeType === 1) {
        if (!ALLOWED_TAGS.has(child.tagName)) {
          if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'IMG', 'SVG', 'VIDEO', 'AUDIO'].includes(child.tagName)) { child.remove(); return; }
          walk(child);
          child.replaceWith(...child.childNodes);
          return;
        }
        [...child.attributes].forEach(a => {
          const keep = child.tagName === 'A' && a.name === 'href' && /^https?:\/\//i.test(a.value);
          if (!keep) child.removeAttribute(a.name);
        });
        if (child.tagName === 'A') { child.setAttribute('target', '_blank'); child.setAttribute('rel', 'noopener noreferrer nofollow'); }
        walk(child);
      } else if (child.nodeType !== 3) child.remove();
    });
  };
  walk(doc.body.firstChild);
  return doc.body.firstChild.innerHTML.trim();
}

export function safeURL(u) {
  try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch { return null; }
}

export function toISO(v) {
  if (v === null || v === undefined || v === '') return null;
  let d;
  if (typeof v === 'number') d = new Date(v < 1e12 ? v * 1000 : v);
  else d = new Date(v);
  return isNaN(d) ? null : d.toISOString();
}

export function haversineKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const R = 6371, toR = x => x * Math.PI / 180;
  const dLat = toR(b.lat - a.lat), dLon = toR(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a.lat)) * Math.cos(toR(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function relTime(iso) {
  if (!iso) return 'date inconnue';
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 0) { const f = -d; if (f < 86400) return "aujourd'hui"; return 'dans ' + Math.round(f / 86400) + ' j'; }
  if (d < 3600) return 'il y a ' + Math.max(1, Math.round(d / 60)) + ' min';
  if (d < 86400) return 'il y a ' + Math.round(d / 3600) + ' h';
  if (d < 86400 * 2) return 'hier';
  if (d < 86400 * 30) return 'il y a ' + Math.round(d / 86400) + ' j';
  if (d < 86400 * 365) return 'il y a ' + Math.round(d / 86400 / 30) + ' mois';
  return 'il y a ' + Math.round(d / 86400 / 365) + ' an(s)';
}

export function fmtDate(iso, opts = { day: '2-digit', month: 'short', year: 'numeric' }) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('fr-FR', opts);
}

export function fmtMoney(n, cur = 'EUR') {
  if (n == null || isNaN(n)) return null;
  try { return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: cur || 'EUR', maximumFractionDigits: 0 }).format(n); }
  catch { return Math.round(n).toLocaleString('fr-FR') + ' ' + (cur || ''); }
}

/* ---------------------------------------------------------------------
   2. Modèle de données unique d'une annonce
   --------------------------------------------------------------------- */
/**
 * @typedef {Object} Job
 * @property {string} id            Identifiant unique : `${source}:${sourceId}`
 * @property {string} dedupKey      Clé de déduplication inter-sources
 * @property {string} source        Identifiant du connecteur
 * @property {string} sourceName    Nom affiché de la source
 * @property {string} url           URL de l'annonce originale (obligatoire)
 * @property {string|null} applyUrl URL de candidature si fournie
 * @property {string} title
 * @property {string|null} company
 * @property {string|null} companyLogo
 * @property {{label:string|null, city:string|null, postcode:string|null, department:string|null, region:string|null, country:string|null, lat:number|null, lon:number|null}} location
 * @property {string[]} remoteScope Zones autorisées pour le télétravail (ex. ['Worldwide'], ['Europe'], ['FR'])
 * @property {'remote'|'hybrid'|'onsite'|null} remote
 * @property {string[]} contracts   Codes normalisés : CDI, CDD, INTERIM, ALTERNANCE, APPRENTISSAGE, STAGE, FREELANCE
 * @property {'full'|'part'|null} workTime
 * @property {{min:number|null,max:number|null,currency:string|null,period:string|null,label:string|null,predicted:boolean}} salary
 * @property {{level:'junior'|'mid'|'senior'|'lead'|null,label:string|null,beginnerOk:boolean|null}} experience
 * @property {{noDiploma:boolean|null,label:string|null}} education
 * @property {string|null} sector
 * @property {string[]} tags
 * @property {string} excerpt
 * @property {string} descriptionHtml (nettoyé)
 * @property {string|null} publishedAt
 * @property {string} fetchedAt      Date de récupération
 * @property {string} verifiedAt     Date de dernière vérification (présence confirmée chez la source)
 * @property {string|null} expiresAt
 * @property {boolean} detailLoaded
 * @property {{source:string, sourceName:string, url:string, id:string}[]} sources  Provenances (après dédup)
 */

export const CONTRACT_LABELS = {
  CDI: 'CDI', CDD: 'CDD', INTERIM: 'Intérim', ALTERNANCE: 'Alternance', APPRENTISSAGE: 'Apprentissage',
  STAGE: 'Stage', FREELANCE: 'Freelance'
};
export const REMOTE_LABELS = { remote: 'Télétravail', hybrid: 'Hybride', onsite: 'Sur site' };
export const LEVEL_LABELS = { junior: 'Débutant / junior', mid: 'Confirmé', senior: 'Senior', lead: 'Lead / manager' };

/** Déduit des codes de contrat normalisés depuis un texte libre multi-langue. */
export function inferContracts(...texts) {
  const t = ' ' + fold(texts.filter(Boolean).join(' ')) + ' ';
  const out = new Set();
  if (/\bcdi\b|permanent|unbefristet|festanstellung|full.?time permanent|contrat a duree indeterminee/.test(t)) out.add('CDI');
  if (/\bcdd\b|fixed.?term|befristet|contrat a duree determinee|temporary contract/.test(t)) out.add('CDD');
  if (/interim|travail temporaire|\bmis\b|temp agency|zeitarbeit/.test(t)) out.add('INTERIM');
  if (/alternance|work.?study|contrat de professionnalisation/.test(t)) out.add('ALTERNANCE');
  if (/apprenti|apprenticeship|ausbildung/.test(t)) out.add('APPRENTISSAGE');
  if (/\bstage\b|stagiaire|internship|\bintern\b|praktikum|werkstudent|working student/.test(t)) out.add('STAGE');
  if (/freelance|independant|contractor|\bcontract\b|auto.?entrepreneur|portage|freiberuf/.test(t)) out.add('FREELANCE');
  return [...out];
}

export function inferWorkTime(...texts) {
  const t = fold(texts.filter(Boolean).join(' '));
  if (/part.?time|temps partiel|teilzeit|mi.?temps/.test(t)) return 'part';
  if (/full.?time|temps plein|vollzeit|temps complet/.test(t)) return 'full';
  return null;
}

export function inferLevel(...texts) {
  const t = fold(texts.filter(Boolean).join(' '));
  if (/\b(lead|head of|principal|director|directeur|directrice|manager|vp)\b/.test(t)) return 'lead';
  if (/\b(senior|sr|confirme expert|expert)\b/.test(t)) return 'senior';
  if (/\b(junior|jr|entry|debutant|graduate|stagiaire|intern|apprenti|trainee)\b/.test(t)) return 'junior';
  if (/\b(mid|intermediate|confirme|experienced)\b/.test(t)) return 'mid';
  return null;
}

export function inferBeginner(text) {
  const t = fold(text);
  if (/debutant(e)? accepte|debutants acceptes|aucune experience|sans experience|no experience (required|needed)|entry.?level|premiere experience/.test(t)) return true;
  return null;
}

export function inferNoDiploma(text) {
  const t = fold(text);
  if (/sans diplome|aucun diplome|pas de diplome requis|no degree required|degree not required/.test(t)) return true;
  return null;
}

export function inferRemote(...texts) {
  const t = fold(texts.filter(Boolean).join(' '));
  if (/hybrid|hybride|teletravail partiel|partial remote|remote.?friendly/.test(t)) return 'hybrid';
  if (/full.?remote|100 ?% ?(remote|teletravail)|fully remote|remote first|\bremote\b|teletravail total|teletravail complet|work from home|\bwfh\b/.test(t)) return 'remote';
  if (/on.?site|sur site|en presentiel|onsite|in.?office/.test(t)) return 'onsite';
  return null;
}

/** Construit une annonce normalisée à partir de champs partiels — valide les champs obligatoires. */
export function makeJob(p) {
  const url = safeURL(p.url);
  if (!url || !p.title || !p.source || p.sourceId == null) return null;
  const fetchedAt = p.fetchedAt || nowISO();
  const descHtml = sanitizeHTML(p.descriptionHtml || '');
  const descText = p.descriptionText || stripHTML(descHtml);
  const loc = p.location || {};
  const job = {
    id: `${p.source}:${p.sourceId}`,
    source: p.source,
    sourceName: p.sourceName || p.source,
    url,
    applyUrl: safeURL(p.applyUrl) || null,
    title: String(p.title).replace(/\s+/g, ' ').trim().slice(0, 220),
    company: p.company ? String(p.company).trim().slice(0, 140) : null,
    companyLogo: safeURL(p.companyLogo) || null,
    location: {
      label: loc.label || [loc.city, loc.postcode, loc.country].filter(Boolean).join(', ') || null,
      city: loc.city || null, postcode: loc.postcode || null, department: loc.department || null,
      region: loc.region || null, country: loc.country || null,
      lat: Number.isFinite(+loc.lat) && loc.lat !== null && loc.lat !== '' ? +loc.lat : null,
      lon: Number.isFinite(+loc.lon) && loc.lon !== null && loc.lon !== '' ? +loc.lon : null
    },
    remoteScope: p.remoteScope || [],
    remote: p.remote ?? inferRemote(p.title, loc.label),
    contracts: (p.contracts && p.contracts.length ? p.contracts : inferContracts(p.contractHint, p.title)).filter(c => CONTRACT_LABELS[c]),
    workTime: p.workTime ?? inferWorkTime(p.contractHint, p.title),
    salary: {
      min: Number.isFinite(+p.salary?.min) && +p.salary.min > 0 ? +p.salary.min : null,
      max: Number.isFinite(+p.salary?.max) && +p.salary.max > 0 ? +p.salary.max : null,
      currency: p.salary?.currency || null,
      period: p.salary?.period || null,
      label: p.salary?.label || null,
      predicted: !!p.salary?.predicted
    },
    experience: {
      level: p.experience?.level ?? inferLevel(p.title, p.experience?.label),
      label: p.experience?.label || null,
      beginnerOk: p.experience?.beginnerOk ?? inferBeginner(descText + ' ' + (p.experience?.label || ''))
    },
    education: { noDiploma: p.education?.noDiploma ?? inferNoDiploma(descText), label: p.education?.label || null },
    sector: p.sector || null,
    tags: [...new Set((p.tags || []).map(x => String(x).trim()).filter(Boolean))].slice(0, 16),
    excerpt: (p.excerpt ? stripHTML(p.excerpt) : descText).replace(/\s+/g, ' ').slice(0, 280),
    descriptionHtml: descHtml || (descText ? '<p>' + escapeHTML(descText).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>') + '</p>' : ''),
    publishedAt: toISO(p.publishedAt),
    fetchedAt,
    verifiedAt: p.verifiedAt || fetchedAt,
    expiresAt: toISO(p.expiresAt),
    detailLoaded: !!p.detailLoaded,
    sources: []
  };
  // Salaire : libellé lisible
  if (!job.salary.label && (job.salary.min || job.salary.max)) {
    const cur = job.salary.currency || 'EUR';
    const a = fmtMoney(job.salary.min, cur), b = fmtMoney(job.salary.max, cur);
    const per = { year: '/an', month: '/mois', hour: '/h', day: '/jour', week: '/sem.' }[job.salary.period] || '';
    job.salary.label = (a && b && a !== b ? `${a} – ${b}` : (a || b)) + per;
  }
  job.dedupKey = dedupKey(job);
  job.sources = [{ source: job.source, sourceName: job.sourceName, url: job.url, id: job.id }];
  return job;
}

/* ---------------------------------------------------------------------
   3. Déduplication inter-sources
   --------------------------------------------------------------------- */
const TITLE_NOISE = /\b(h ?\/ ?f|f ?\/ ?h|m ?\/ ?w ?\/ ?d|m ?\/ ?f ?\/ ?d|w ?\/ ?m ?\/ ?d|h ?f|f ?h|cdi|cdd|interim|alternance|stage|freelance|remote|teletravail|hybrid|hybride|\(.*?\))\b/g;
export function dedupKey(job) {
  const t = fold(job.title).replace(TITLE_NOISE, ' ').replace(/\s+/g, ' ').trim();
  const c = fold(job.company || '').replace(/\b(sas|sa|sarl|gmbh|inc|ltd|llc|group|groupe)\b/g, '').replace(/\s+/g, ' ').trim();
  const l = fold(job.location.city || job.location.postcode || (job.remote === 'remote' ? 'remote' : job.location.country || '')).split(' ')[0] || '';
  return `${t}|${c}|${l}`;
}

/** Fusionne une liste d'annonces : une seule carte par offre, provenances conservées. */
export function dedupe(jobs) {
  const map = new Map();
  for (const j of jobs) {
    if (!j) continue;
    const k = j.dedupKey;
    const prev = map.get(k);
    if (!prev) { map.set(k, { ...j, sources: [...j.sources] }); continue; }
    // conserve la version la plus riche, fusionne les provenances
    const richer = (j.descriptionHtml || '').length > (prev.descriptionHtml || '').length ? j : prev;
    const merged = { ...richer };
    merged.sources = [...prev.sources];
    for (const s of j.sources) if (!merged.sources.some(x => x.id === s.id)) merged.sources.push(s);
    for (const f of ['company', 'companyLogo', 'applyUrl', 'publishedAt', 'expiresAt', 'sector']) merged[f] = merged[f] || prev[f] || j[f];
    if (!merged.salary.label) merged.salary = prev.salary.label ? prev.salary : j.salary;
    if (merged.location.lat == null) merged.location = prev.location.lat != null ? prev.location : j.location;
    if (!merged.contracts.length) merged.contracts = prev.contracts.length ? prev.contracts : j.contracts;
    merged.verifiedAt = [prev.verifiedAt, j.verifiedAt].sort().pop();
    map.set(k, merged);
  }
  return [...map.values()];
}

/* ---------------------------------------------------------------------
   4. Statut de validité
   --------------------------------------------------------------------- */
export const VERIFY_TTL_H = 72;
export function jobStatus(job) {
  const now = Date.now();
  if (job.expiresAt && new Date(job.expiresAt).getTime() < now) return 'expired';
  if (job.closed) return 'expired';
  const ageH = (now - new Date(job.verifiedAt || job.fetchedAt).getTime()) / 36e5;
  return ageH <= VERIFY_TTL_H ? 'active' : 'unverified';
}
export const STATUS_LABELS = { active: 'Disponible (vérifiée)', unverified: 'Validité non confirmée', expired: 'Expirée' };

/* ---------------------------------------------------------------------
   5. Stockage local — IndexedDB (clé/valeur par magasins) + localStorage
   --------------------------------------------------------------------- */
const DB_NAME = 'jobhub';
const DB_VERSION = 1;
const STORES = ['jobs', 'kv', 'files'];
let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) { reject(new Error('IndexedDB indisponible')); return; }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      STORES.forEach(s => { if (!db.objectStoreNames.contains(s)) db.createObjectStore(s); });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result;
    Promise.resolve(fn(s)).then(r => { result = r; });
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}
const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const idb = {
  get: (store, key) => tx(store, 'readonly', s => reqP(s.get(key))),
  set: (store, key, val) => tx(store, 'readwrite', s => { s.put(val, key); }),
  del: (store, key) => tx(store, 'readwrite', s => { s.delete(key); }),
  keys: (store) => tx(store, 'readonly', s => reqP(s.getAllKeys())),
  all: (store) => tx(store, 'readonly', s => reqP(s.getAll())),
  clear: (store) => tx(store, 'readwrite', s => { s.clear(); }),
  setMany: (store, entries) => tx(store, 'readwrite', s => { entries.forEach(([k, v]) => s.put(v, k)); })
};

/* ---------------------------------------------------------------------
   6. État persistant de l'utilisateur
   --------------------------------------------------------------------- */
export const DEFAULT_STATUSES = [
  { id: 'todo', label: 'À contacter', color: '#8b93a7' },
  { id: 'sent', label: 'Candidature envoyée', color: '#5fd3ff' },
  { id: 'waiting', label: 'En attente', color: '#ffb020' },
  { id: 'interview', label: 'Entretien', color: '#a78bfa' },
  { id: 'accepted', label: 'Accepté', color: '#34d16c' },
  { id: 'rejected', label: 'Refusé', color: '#ff5a5a' }
];

export const DEFAULT_SETTINGS = {
  brand: { name: 'JobHub', tagline: 'Toutes les offres. Un seul endroit.', initials: 'JH', accent: '#f58b4e', accent2: '#d9351f' },
  theme: 'dark',
  reduceMotion: false,
  proxyUrl: '',
  proxyToken: '',
  aiEnabled: false,
  aiConsent: false,
  enabledSources: null, // null = valeurs par défaut des connecteurs
  atsBoards: [],        // [{ats:'greenhouse', slug:'datadog', label:'Datadog'}]
  statuses: DEFAULT_STATUSES,
  alertsEveryMin: 60,
  desktopNotifications: false,
  consentDone: false,
  defaultCountry: 'fr',
  pageSize: 20
};

export const DEFAULT_PROFILE = {
  name: '', headline: '', email: '', phone: '', city: null, radiusKm: 30,
  targetJobs: [], skills: [], contracts: [], remote: [], salaryMin: null, languages: [], summary: ''
};

const LS = 'jobhub:';
export const local = {
  get(k, d) { try { const v = localStorage.getItem(LS + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(LS + k, JSON.stringify(v)); } catch (e) { console.warn('[JobHub] stockage local plein', e); } },
  del(k) { localStorage.removeItem(LS + k); }
};

/** Store central réactif (petit pub/sub) */
class Store {
  constructor() {
    this.listeners = new Set();
    this.state = {
      settings: { ...DEFAULT_SETTINGS, ...local.get('settings', {}) },
      profile: { ...DEFAULT_PROFILE, ...local.get('profile', {}) },
      favorites: local.get('favorites', []),        // [jobId]
      hidden: local.get('hidden', []),              // [jobId|dedupKey]
      viewed: local.get('viewed', []),              // [{id, at}]
      searches: local.get('searches', []),          // historique [{id, query, at, count}]
      savedSearches: local.get('savedSearches', []),// alertes [{id, name, query, createdAt, lastRunAt, seen:[ids], active, types}]
      favCompanies: local.get('favCompanies', []),  // [{name, key, addedAt}]
      applications: local.get('applications', []),
      notifications: local.get('notifications', []),
      cvs: local.get('cvs', []),                    // métadonnées ; fichiers dans IDB 'files'
      sourceStats: local.get('sourceStats', {}),    // {sourceId: {lastOk, lastError, lastCount, lastMs, quota}}
      express: { categories: [], where: null, radius: 30, done: [], skipped: [], pending: 0, ...local.get('express', {}) } // mode catégories + candidature express
    };
    this.state.settings.brand = { ...DEFAULT_SETTINGS.brand, ...(this.state.settings.brand || {}) };
    if (!Array.isArray(this.state.settings.statuses) || !this.state.settings.statuses.length) this.state.settings.statuses = DEFAULT_STATUSES;
  }
  get s() { return this.state; }
  subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(key) { this.listeners.forEach(fn => { try { fn(key); } catch (e) { console.error(e); } }); }
  set(key, value) { this.state[key] = value; local.set(key, value); this.emit(key); }
  update(key, fn) { this.set(key, fn(structuredClone(this.state[key]))); }
}
export const store = new Store();

/* Cache des annonces (IndexedDB) — sert aux favoris, à l'historique et aux fiches */
export const jobCache = {
  mem: new Map(),
  async put(jobs) {
    const list = Array.isArray(jobs) ? jobs : [jobs];
    list.forEach(j => this.mem.set(j.id, j));
    try { await idb.setMany('jobs', list.map(j => [j.id, j])); } catch (e) { console.warn('[JobHub] cache annonces', e); }
  },
  async get(id) {
    if (this.mem.has(id)) return this.mem.get(id);
    try { const j = await idb.get('jobs', id); if (j) this.mem.set(id, j); return j || null; } catch { return null; }
  },
  async all() { try { return await idb.all('jobs'); } catch { return [...this.mem.values()]; } },
  async prune(keepIds, maxAgeDays = 45) {
    try {
      const all = await idb.all('jobs');
      const limit = Date.now() - maxAgeDays * 864e5;
      const del = all.filter(j => !keepIds.has(j.id) && new Date(j.fetchedAt).getTime() < limit).map(j => j.id);
      for (const id of del) { await idb.del('jobs', id); this.mem.delete(id); }
      return del.length;
    } catch { return 0; }
  }
};

/* ---------------------------------------------------------------------
   7. Actions métier
   --------------------------------------------------------------------- */
export const actions = {
  toggleFavorite(job) {
    const on = store.s.favorites.includes(job.id);
    store.set('favorites', on ? store.s.favorites.filter(x => x !== job.id) : [job.id, ...store.s.favorites]);
    if (!on) jobCache.put(job);
    return !on;
  },
  hide(job) {
    if (!store.s.hidden.includes(job.dedupKey)) store.set('hidden', [job.dedupKey, ...store.s.hidden].slice(0, 5000));
  },
  unhide(key) { store.set('hidden', store.s.hidden.filter(x => x !== key)); },
  markViewed(job) {
    jobCache.put(job);
    const v = store.s.viewed.filter(x => x.id !== job.id);
    v.unshift({ id: job.id, at: nowISO() });
    store.set('viewed', v.slice(0, 500));
  },
  logSearch(query, count) {
    const sig = JSON.stringify(normalizeQuery(query));
    const list = store.s.searches.filter(x => JSON.stringify(normalizeQuery(x.query)) !== sig);
    list.unshift({ id: uid('s'), query, at: nowISO(), count });
    store.set('searches', list.slice(0, 100));
  },
  toggleFavCompany(name) {
    const key = fold(name);
    const on = store.s.favCompanies.some(c => c.key === key);
    store.set('favCompanies', on ? store.s.favCompanies.filter(c => c.key !== key) : [{ name, key, addedAt: nowISO() }, ...store.s.favCompanies]);
    return !on;
  },
  isFavCompany(name) { const k = fold(name); return store.s.favCompanies.some(c => c.key === k); },
  addApplication(job, patch = {}) {
    const existing = job && store.s.applications.find(a => a.jobId === job.id);
    if (existing) return existing;
    const app = {
      id: uid('app'), jobId: job?.id || null,
      job: job ? { title: job.title, company: job.company, url: job.url, source: job.sourceName, location: job.location.label } : { title: patch.title || 'Candidature', company: patch.company || '', url: patch.url || '', source: 'Saisie manuelle', location: patch.location || '' },
      status: patch.status || 'todo', createdAt: nowISO(), updatedAt: nowISO(),
      appliedAt: null, followUpAt: null, interviewAt: null, notes: '', contact: '', cvId: null,
      history: [{ at: nowISO(), status: patch.status || 'todo' }]
    };
    if (job) jobCache.put(job);
    store.set('applications', [app, ...store.s.applications]);
    return app;
  },
  updateApplication(id, patch) {
    store.update('applications', list => list.map(a => {
      if (a.id !== id) return a;
      const n = { ...a, ...patch, updatedAt: nowISO() };
      if (patch.status && patch.status !== a.status) {
        n.history = [...(a.history || []), { at: nowISO(), status: patch.status }];
        if (patch.status === 'sent' && !n.appliedAt) n.appliedAt = nowISO();
        if (patch.status === 'sent' && !n.followUpAt) n.followUpAt = new Date(Date.now() + 7 * 864e5).toISOString();
      }
      return n;
    }));
  },
  removeApplication(id) { store.set('applications', store.s.applications.filter(a => a.id !== id)); },
  notify(n) {
    const item = { id: uid('n'), at: nowISO(), read: false, ...n };
    store.set('notifications', [item, ...store.s.notifications].slice(0, 200));
    return item;
  }
};

/* ---------------------------------------------------------------------
   8. Requête de recherche normalisée + filtrage côté client
   --------------------------------------------------------------------- */
export const EMPTY_QUERY = {
  q: '', where: null, // where: {type:'commune'|'departement'|'region'|'country'|'text'|'france'|'world', label, code, lat, lon, postcodes[], dep, reg, country}
  radius: 30, remote: [], contracts: [], workTime: [], levels: [],
  beginner: false, noDiploma: false, salaryMin: null, salaryMax: null, salaryOnly: false,
  postedWithin: null, company: '', sector: '', sources: [], includeUnknown: true, sort: 'relevance'
};
export function normalizeQuery(q) { return { ...EMPTY_QUERY, ...(q || {}) }; }

/** Score de pertinence simple (BM25 allégé sur titre/entreprise/tags/description). */
export function relevance(job, q) {
  const terms = fold(q.q).split(' ').filter(t => t.length > 1);
  if (!terms.length) return 0;
  const title = fold(job.title), comp = fold(job.company || ''), tags = fold(job.tags.join(' ')), desc = fold(job.excerpt);
  let s = 0;
  for (const t of terms) {
    if (title.includes(t)) s += 6; else if (termHit(' ' + title + ' ', t)) s += 4;
    if (comp.includes(t)) s += 4;
    if (tags.includes(t)) s += 3;
    if (desc.includes(t)) s += 1;
  }
  if (title.includes(fold(q.q))) s += 8;
  return s;
}

/** Correspondance textuelle requête ↔ annonce (pour les sources sans recherche serveur). */
/* Équivalences de recherche (français ↔ termes utilisés par les annonces,
   souvent en anglais pour les sources internationales). Clés sans accents. */
export const SYNONYMS = {
  developpeur: ['developpeuse', 'developer', 'dev ', 'engineer'], ingenieur: ['ingenieure', 'engineer'],
  commerce: ['commercial', 'commerciale', 'vente', 'vendeur', 'vendeuse', 'magasin', 'boutique', 'sales', 'retail', 'conseiller de vente', 'conseillere de vente'],
  commercial: ['commerciale', 'business developer', 'sales', 'account executive', 'charge d affaires', 'technico commercial'],
  vente: ['vendeur', 'vendeuse', 'sales', 'retail', 'conseiller de vente', 'conseillere de vente'],
  vendeur: ['vendeuse', 'conseiller de vente', 'conseillere de vente', 'sales associate', 'retail'],
  responsable: ['manager', 'head of', 'chef ', 'directeur', 'directrice', 'lead', 'superviseur', 'superviseuse'],
  manager: ['responsable', 'chef ', 'head of'], directeur: ['directrice', 'director', 'head of'],
  formateur: ['formatrice', 'formation', 'trainer', 'training', 'instructor', 'enseignant', 'enseignante', 'pedagog'],
  comptable: ['comptabilite', 'accountant', 'accounting'], assistant: ['assistante', 'assistant'],
  logistique: ['logistics', 'preparateur', 'preparatrice', 'magasinier', 'magasiniere', 'cariste', 'entrepot', 'warehouse'],
  administratif: ['administrative', 'office', 'secretaire', 'assistante administrative', 'gestionnaire'],
  accueil: ['hote', 'hotesse', 'receptionniste', 'reception', 'front desk'], restauration: ['serveur', 'serveuse', 'cuisinier', 'cuisine', 'restaurant', 'barman'],
  marketing: ['communication', 'marketing'], rh: ['ressources humaines', 'human resources', 'recruteur', 'recrutement', 'hr ', 'talent'],
  infirmier: ['infirmiere', 'nurse'], chauffeur: ['conducteur', 'conductrice', 'driver', 'livreur', 'livreuse'],
  teletravail: ['remote', 'a distance', 'full remote']
};
function termHit(hay, t) {
  if (hay.includes(t)) return true;
  const alts = SYNONYMS[t] || (t.length > 4 && SYNONYMS[t.replace(/(e|s|es)$/, '')]);
  return !!alts && alts.some(x => hay.includes(x));
}
export function textMatches(job, qText) {
  const terms = fold(qText).split(' ').filter(t => t.length > 1);
  if (!terms.length) return true;
  const hay = ' ' + fold([job.title, job.company, job.tags.join(' '), job.excerpt, job.sector].join(' ')) + ' ';
  return terms.every(t => termHit(hay, t));
}

/**
 * Applique les filtres. Renvoie {jobs, excluded:{unknownContract, unknownSalary, unknownLocation, hidden, expired}}
 */
export function applyFilters(jobs, query, ctx = {}) {
  const q = normalizeQuery(query);
  const hidden = new Set(store.s.hidden);
  const excluded = { hidden: 0, expired: 0, unknown: 0 };
  const now = Date.now();
  const out = [];
  for (const j of jobs) {
    if (hidden.has(j.dedupKey)) { excluded.hidden++; continue; }
    const st = jobStatus(j);
    if (st === 'expired') { excluded.expired++; continue; }
    // Lieu
    j._distance = null;
    if (q.where && q.where.lat != null && j.location.lat != null) j._distance = haversineKm(q.where, j.location);
    if (!locationMatches(j, q)) continue;
    // Télétravail
    if (q.remote.length) {
      if (!j.remote) { if (!q.includeUnknown) { excluded.unknown++; continue; } }
      else if (!q.remote.includes(j.remote)) continue;
    }
    if (q.contracts.length) {
      if (!j.contracts.length) { if (!q.includeUnknown) { excluded.unknown++; continue; } }
      else if (!j.contracts.some(c => q.contracts.includes(c))) continue;
    }
    if (q.workTime.length) {
      if (!j.workTime) { if (!q.includeUnknown) { excluded.unknown++; continue; } }
      else if (!q.workTime.includes(j.workTime)) continue;
    }
    if (q.levels.length) {
      if (!j.experience.level) { if (!q.includeUnknown) { excluded.unknown++; continue; } }
      else if (!q.levels.includes(j.experience.level)) continue;
    }
    if (q.beginner && j.experience.beginnerOk !== true && j.experience.level !== 'junior') { excluded.unknown++; continue; }
    if (q.noDiploma && j.education.noDiploma !== true) { excluded.unknown++; continue; }
    if (q.salaryOnly && !j.salary.min && !j.salary.max) continue;
    if (q.salaryMin || q.salaryMax) {
      const annual = annualSalary(j);
      if (annual == null) { if (!q.includeUnknown || q.salaryOnly) { excluded.unknown++; continue; } }
      else {
        if (q.salaryMin && annual.max != null && annual.max < q.salaryMin) continue;
        if (q.salaryMax && annual.min != null && annual.min > q.salaryMax) continue;
      }
    }
    if (q.postedWithin) {
      if (!j.publishedAt) { if (!q.includeUnknown) { excluded.unknown++; continue; } }
      else if (now - new Date(j.publishedAt).getTime() > q.postedWithin * 864e5) continue;
    }
    if (q.company && !fold(j.company || '').includes(fold(q.company))) continue;
    if (q.sector && !fold([j.sector, j.tags.join(' ')].join(' ')).includes(fold(q.sector))) continue;
    if (q.sources.length && !j.sources.some(s => q.sources.includes(s.source))) continue;
    if (ctx.textFilter && !textMatches(j, q.q)) continue;
    j._score = relevance(j, q);
    out.push(j);
  }
  sortJobs(out, q.sort);
  return { jobs: out, excluded };
}

export function annualSalary(j) {
  const s = j.salary;
  if (!s.min && !s.max) return null;
  const m = { year: 1, month: 12, week: 52, day: 218, hour: 1607 }[s.period || 'year'] || 1;
  // conversion simple vers l'euro non réalisée : on compare dans la devise de l'annonce
  return { min: s.min ? s.min * m : null, max: s.max ? s.max * m : (s.min ? s.min * m : null) };
}

function locationMatches(j, q) {
  const w = q.where;
  if (!w || w.type === 'world') return true;
  const isRemote = j.remote === 'remote';
  const remoteOk = q.remote.includes('remote') || q.remote.length === 0;
  const scopeFR = j.remoteScope.some(s => /^(worldwide|anywhere|europe|emea|fr|france|eu)$/i.test(s));
  if (w.type === 'france') {
    if (fold(j.location.country || '') && /^(fr|france)$/.test(fold(j.location.country))) return true;
    if (j.location.postcode && /^\d{5}$/.test(j.location.postcode)) return true;
    if (isRemote && remoteOk && (scopeFR || !j.remoteScope.length)) return true;
    return false;
  }
  if (w.type === 'country') {
    const c = fold(j.location.country || '');
    if (c && (c === fold(w.code) || c === fold(w.label))) return true;
    if (isRemote && q.remote.includes('remote')) return j.remoteScope.some(s => fold(s) === fold(w.code) || fold(s) === fold(w.label) || /worldwide|anywhere/i.test(s));
    return fold(j.location.label || '').includes(fold(w.label));
  }
  // Télétravail ouvert depuis la France : inclus si l'utilisateur n'a pas exclu le télétravail
  if (isRemote && remoteOk && (scopeFR || !j.remoteScope.length)) return true;
  if (j._distance != null && (w.type === 'commune' || w.type === 'postcode')) return j._distance <= (q.radius || 0) + 0.5;
  const label = fold([j.location.label, j.location.city, j.location.postcode, j.location.department, j.location.region].join(' '));
  if (w.type === 'departement') return (j.location.postcode || '').startsWith(w.code) || j.location.department === w.code || label.includes(fold(w.label));
  if (w.type === 'region') return j.location.region === w.code || label.includes(fold(w.label)) || (w.deps || []).some(d => (j.location.postcode || '').startsWith(d));
  if (w.type === 'commune' || w.type === 'postcode') {
    if ((w.postcodes || []).some(p => (j.location.postcode || '') === p)) return true;
    return label.includes(fold(w.label));
  }
  return label.includes(fold(w.label));
}

export function sortJobs(list, sort) {
  const t = j => j.publishedAt ? new Date(j.publishedAt).getTime() : 0;
  const sal = j => { const a = annualSalary(j); return a ? (a.max || a.min || 0) : -1; };
  if (sort === 'date') list.sort((a, b) => t(b) - t(a));
  else if (sort === 'salary') list.sort((a, b) => sal(b) - sal(a));
  else if (sort === 'distance') list.sort((a, b) => (a._distance ?? 1e9) - (b._distance ?? 1e9));
  else list.sort((a, b) => (b._score - a._score) || (t(b) - t(a)));
  return list;
}

export function describeQuery(q) {
  q = normalizeQuery(q);
  const parts = [];
  if (q.q) parts.push('« ' + q.q + ' »');
  if (q.where) parts.push(q.where.label + (q.where.type === 'commune' || q.where.type === 'postcode' ? ` (${q.radius} km)` : ''));
  if (q.contracts.length) parts.push(q.contracts.map(c => CONTRACT_LABELS[c]).join('/'));
  if (q.remote.length) parts.push(q.remote.map(r => REMOTE_LABELS[r]).join('/'));
  if (q.salaryMin) parts.push('≥ ' + fmtMoney(q.salaryMin));
  return parts.join(' · ') || 'Toutes les offres';
}

/* ---------------------------------------------------------------------
   9. Référentiel de compétences (vocabulaire statique, FR/EN)
   --------------------------------------------------------------------- */
const SK = (cat, list) => list.map(x => { const [name, ...aliases] = x.split('|'); return { name, cat, aliases: [name, ...aliases].map(fold) }; });
export const SKILLS = [
  ...SK('Langages', ['JavaScript|js|ecmascript', 'TypeScript|ts', 'Python', 'Java', 'C#|csharp|c sharp', 'C++|cpp', 'C', 'Go|golang', 'Rust', 'PHP', 'Ruby', 'Kotlin', 'Swift', 'Scala', 'R', 'SQL', 'Bash|shell', 'PowerShell', 'Dart', 'Elixir', 'Perl', 'MATLAB', 'VBA', 'COBOL', 'Solidity']),
  ...SK('Front-end', ['React|react.js|reactjs', 'Vue.js|vue|vuejs', 'Angular', 'Svelte', 'Next.js|nextjs', 'Nuxt', 'HTML|html5', 'CSS|css3', 'Sass|scss', 'Tailwind|tailwind css', 'Redux', 'Webpack', 'Vite', 'Three.js|threejs', 'GSAP', 'WebGL', 'Accessibilité|accessibilite|a11y|rgaa|wcag', 'Responsive design|responsive', 'PWA|progressive web app']),
  ...SK('Back-end', ['Node.js|nodejs|node', 'Express', 'NestJS', 'Django', 'Flask', 'FastAPI', 'Spring|spring boot', 'Laravel', 'Symfony', 'Ruby on Rails|rails', '.NET|dotnet|asp.net', 'GraphQL', 'REST|api rest|restful', 'Microservices|micro services', 'gRPC', 'WordPress', 'Drupal', 'Shopify', 'Magento', 'Prestashop']),
  ...SK('Data & IA', ['Machine Learning|apprentissage automatique|ml', 'Deep Learning', 'TensorFlow', 'PyTorch', 'scikit-learn|sklearn', 'Pandas', 'NumPy', 'Spark|apache spark', 'Hadoop', 'Power BI|powerbi', 'Tableau', 'Looker', 'Excel|microsoft excel', 'Data analysis|analyse de donnees', 'Data engineering', 'ETL', 'dbt', 'Airflow', 'NLP|traitement du langage', 'LLM|large language model|ia generative|genai', 'Computer vision|vision par ordinateur', 'Statistiques|statistics', 'Big Data']),
  ...SK('Cloud & DevOps', ['AWS|amazon web services', 'Azure', 'GCP|google cloud', 'Docker', 'Kubernetes|k8s', 'Terraform', 'Ansible', 'CI/CD|ci cd|integration continue', 'GitHub Actions', 'GitLab CI', 'Jenkins', 'Linux', 'Windows Server', 'Git', 'Cloudflare', 'Supabase', 'Firebase', 'Nginx', 'Prometheus', 'Grafana', 'SRE']),
  ...SK('Bases de données', ['PostgreSQL|postgres', 'MySQL', 'MariaDB', 'MongoDB', 'Redis', 'Elasticsearch', 'Oracle', 'SQL Server|mssql', 'SQLite', 'Snowflake', 'BigQuery', 'Cassandra']),
  ...SK('Cybersécurité', ['Cybersécurité|cybersecurite|cybersecurity|securite informatique', 'Pentest|test d intrusion|penetration testing', 'SOC', 'SIEM', 'ISO 27001', 'RGPD|gdpr', 'IAM', 'OWASP', 'Firewall|pare feu']),
  ...SK('Design', ['Figma', 'Adobe XD', 'Photoshop', 'Illustrator', 'InDesign', 'After Effects', 'Premiere Pro', 'UX design|ux', 'UI design|ui', 'Design system', 'Prototypage|prototyping', 'Blender', 'Canva', 'Motion design']),
  ...SK('Gestion & méthodes', ['Gestion de projet|project management|chef de projet', 'Agile', 'Scrum', 'Kanban', 'Jira', 'Confluence', 'Notion', 'Trello', 'PMP', 'Prince2', 'Lean', 'Six Sigma', 'Product management|product owner|po', 'Management d équipe|management|team management', 'Budget|gestion budgetaire']),
  ...SK('Commerce & marketing', ['Vente|sales|commercial', 'Prospection|prospecting', 'Négociation|negociation|negotiation', 'Relation client|customer service|service client', 'CRM', 'Salesforce', 'HubSpot', 'SEO|referencement naturel', 'SEA|google ads', 'Marketing digital|digital marketing|webmarketing', 'Réseaux sociaux|social media|community management', 'Content marketing|redaction web|copywriting', 'E-commerce|ecommerce', 'Google Analytics|ga4', 'Emailing|email marketing', 'Growth hacking|growth', 'Business development|developpement commercial', 'Merchandising', 'Encaissement|caisse']),
  ...SK('Finance & administration', ['Comptabilité|comptabilite|accounting', 'Contrôle de gestion|controle de gestion|controlling', 'Paie|payroll', 'Fiscalité|fiscalite|tax', 'Audit', 'SAP', 'Sage', 'Cegid', 'Trésorerie|tresorerie|treasury', 'Facturation|billing', 'Recouvrement', 'Administration des ventes|adv', 'Secrétariat|secretariat|assistanat', 'Ressources humaines|rh|human resources', 'Recrutement|recruitment|talent acquisition', 'Juridique|droit|legal']),
  ...SK('Industrie & logistique', ['Logistique|logistics', 'Supply chain', 'Gestion des stocks|inventory', 'Préparation de commandes|preparation de commandes|picking', 'CACES|cariste|chariot elevateur', 'Maintenance industrielle|maintenance', 'Électricité|electricite|electrician|habilitation electrique', 'Mécanique|mecanique', 'Soudure|welding|soudeur', 'Usinage|cnc', 'AutoCAD', 'SolidWorks', 'CATIA', 'Qualité|qualite|quality', 'HSE|securite au travail', 'Lean manufacturing', 'Automatisme|plc|automate', 'Permis B|permis de conduire|driving licence', 'Permis C|poids lourd', 'Transport']),
  ...SK('Santé & social', ['Soins infirmiers|infirmier|infirmiere|nursing', 'Aide-soignant|aide soignant', 'Accompagnement|accompagnement social', 'Petite enfance|cap aepe', 'Pharmacie', 'Premiers secours|sst|psc1', 'Médical|medical']),
  ...SK('Hôtellerie & restauration', ['Cuisine|cuisinier|chef de partie', 'Service en salle|serveur|serveuse', 'Barman|barista|bar', 'Hygiène alimentaire|haccp', 'Réception|reception|front office', 'Housekeeping|femme de chambre|valet']),
  ...SK('BTP', ['BTP|batiment|construction', 'Maçonnerie|maconnerie', 'Plomberie|plombier', 'Chauffage|cvc|hvac', 'Menuiserie|menuisier', 'Peinture en bâtiment|peintre', 'Conduite de travaux|conducteur de travaux', 'Revit', 'BIM']),
  ...SK('Langues', ['Anglais|english', 'Allemand|german|deutsch', 'Espagnol|spanish', 'Italien|italian', 'Arabe|arabic', 'Chinois|mandarin|chinese', 'Portugais|portuguese', 'Néerlandais|dutch']),
  ...SK('Savoir-être', ['Communication', 'Travail en équipe|travail en equipe|teamwork|esprit d equipe', 'Autonomie|autonomous', 'Rigueur|rigoureux|rigorous', 'Adaptabilité|adaptabilite|adaptability', 'Organisation|organise', 'Leadership', 'Créativité|creativite|creativity', 'Résolution de problèmes|resolution de problemes|problem solving', 'Sens du service', 'Ponctualité|ponctualite'])
];

/** Extraction des compétences connues dans un texte (correspondance de mots entiers). */
export function extractSkills(text) {
  const t = ' ' + fold(text) + ' ';
  const found = [];
  for (const s of SKILLS) {
    const hit = s.aliases.find(a => a.length > 1 && t.includes(' ' + a + ' '));
    if (hit) found.push(s.name);
  }
  return [...new Set(found)];
}
export const skillCategory = name => (SKILLS.find(s => s.name === name) || {}).cat || 'Autres';

/* ---------------------------------------------------------------------
   10. Référentiel de métiers (suggestions de saisie) + correspondances
   --------------------------------------------------------------------- */
export const JOB_TITLES = [
  'Développeur web', 'Développeur front-end', 'Développeur back-end', 'Développeur full stack', 'Développeur mobile', 'Développeur Python', 'Développeur Java', 'Développeur JavaScript', 'Développeur PHP', 'Ingénieur logiciel', 'Ingénieur DevOps', 'Ingénieur cloud', 'Architecte logiciel', 'Data analyst', 'Data scientist', 'Data engineer', 'Ingénieur machine learning', 'Administrateur système', 'Administrateur réseau', 'Technicien informatique', 'Technicien support', 'Technicien helpdesk', 'Analyste cybersécurité', 'Chef de projet informatique', 'Product owner', 'Product manager', 'Scrum master', 'UX designer', 'UI designer', 'Web designer', 'Graphiste', 'Motion designer',
  'Commercial', 'Commercial terrain', 'Commercial sédentaire', 'Business developer', 'Chargé de clientèle', 'Conseiller clientèle', 'Téléconseiller', 'Chargé de relation client', 'Responsable commercial', 'Key account manager', 'Vendeur', 'Vendeuse', 'Conseiller de vente', 'Hôte de caisse', 'Employé libre-service', 'Responsable de magasin', 'Directeur de magasin',
  'Chargé de marketing', 'Chef de produit', 'Community manager', 'Chargé de communication', 'Traffic manager', 'Rédacteur web', 'Consultant SEO', 'Growth marketer',
  'Comptable', 'Assistant comptable', 'Contrôleur de gestion', 'Gestionnaire de paie', 'Expert-comptable', 'Auditeur', 'Analyste financier', 'Assistant administratif', 'Assistant de direction', 'Secrétaire', 'Office manager', 'Chargé de recrutement', 'Responsable RH', 'Juriste', 'Gestionnaire ADV',
  'Préparateur de commandes', 'Cariste', 'Magasinier', 'Agent logistique', 'Responsable logistique', 'Chauffeur livreur', 'Chauffeur poids lourd', 'Manutentionnaire', 'Opérateur de production', 'Agent de production', 'Technicien de maintenance', 'Électricien', 'Électrotechnicien', 'Mécanicien', 'Soudeur', 'Usineur', 'Technicien qualité', 'Ingénieur qualité', 'Automaticien', 'Dessinateur projeteur', 'Ingénieur mécanique',
  'Maçon', 'Plombier', 'Chauffagiste', 'Menuisier', 'Peintre en bâtiment', 'Conducteur de travaux', 'Chef de chantier', 'Couvreur', 'Carreleur',
  'Infirmier', 'Aide-soignant', 'Auxiliaire de vie', 'Aide à domicile', 'Agent de service hospitalier', 'Auxiliaire de puériculture', 'Éducateur spécialisé', 'Animateur', 'Préparateur en pharmacie', 'Médecin', 'Kinésithérapeute',
  'Cuisinier', 'Commis de cuisine', 'Chef de partie', 'Serveur', 'Barman', 'Plongeur', 'Réceptionniste', 'Employé polyvalent de restauration', 'Boulanger', 'Pâtissier', 'Boucher',
  'Agent de sécurité', 'Agent d\'entretien', 'Agent de propreté', 'Jardinier paysagiste', 'Professeur', 'Formateur', 'Enseignant', 'Assistant d\'éducation', 'Coiffeur', 'Esthéticienne', 'Agent immobilier', 'Gestionnaire locatif', 'Conseiller bancaire', 'Chargé d\'affaires', 'Assistant commercial'
];

export const SECTORS = ['Informatique / Tech', 'Commerce / Vente', 'Marketing / Communication', 'Finance / Comptabilité', 'Ressources humaines', 'Industrie / Production', 'Logistique / Transport', 'BTP / Construction', 'Santé / Social', 'Hôtellerie / Restauration', 'Éducation / Formation', 'Administration / Secrétariat', 'Juridique', 'Design / Création', 'Service public', 'Énergie / Environnement', 'Agriculture', 'Banque / Assurance', 'Immobilier', 'Tourisme'];

/* ---------------------------------------------------------------------
   11. Correspondance CV ↔ annonce (déterministe, explicable)
   --------------------------------------------------------------------- */
export function matchJob(job, cvSkills, profile = {}) {
  const jobText = [job.title, job.tags.join(' '), stripHTML(job.descriptionHtml || job.excerpt)].join(' ');
  const required = extractSkills(jobText);
  const have = new Set((cvSkills || []).map(s => s));
  const matched = required.filter(s => have.has(s));
  const missing = required.filter(s => !have.has(s));
  let score = required.length ? Math.round((matched.length / required.length) * 80) : 0;
  const reasons = [];
  // Bonus métier visé
  const titleF = fold(job.title);
  const tj = (profile.targetJobs || []).find(t => titleF.includes(fold(t).split(' ')[0]));
  if (tj) { score += 10; reasons.push(`Intitulé proche de votre cible « ${tj} »`); }
  // Bonus contrat
  if ((profile.contracts || []).length && job.contracts.some(c => profile.contracts.includes(c))) { score += 5; reasons.push('Type de contrat recherché'); }
  if ((profile.remote || []).length && job.remote && profile.remote.includes(job.remote)) { score += 5; reasons.push('Mode de travail souhaité'); }
  score = Math.max(0, Math.min(100, score));
  return {
    score, required, matched, missing, reasons,
    reliable: required.length >= 3,
    note: required.length ? null : "L'annonce ne mentionne aucune compétence reconnue par le référentiel : le score n'est pas significatif."
  };
}

/** Mots-clés recommandés : compétences demandées par les annonces sauvegardées et absentes du CV. */
export function keywordSuggestions(jobs, cvSkills) {
  const have = new Set(cvSkills || []);
  const count = new Map();
  for (const j of jobs) for (const s of extractSkills([j.title, j.tags.join(' '), stripHTML(j.descriptionHtml || j.excerpt)].join(' '))) {
    if (!have.has(s)) count.set(s, (count.get(s) || 0) + 1);
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([skill, n]) => ({ skill, n }));
}

/** Métiers correspondant aux compétences (règles simples sur le référentiel). */
const JOB_RULES = [
  { job: 'Développeur front-end', needs: ['JavaScript', 'React', 'Vue.js', 'Angular', 'HTML', 'CSS', 'TypeScript'] },
  { job: 'Développeur back-end', needs: ['Node.js', 'Python', 'Java', 'PHP', 'SQL', 'Django', 'Spring', 'Symfony', 'Laravel', 'REST'] },
  { job: 'Développeur full stack', needs: ['JavaScript', 'React', 'Node.js', 'SQL', 'TypeScript', 'HTML', 'CSS'] },
  { job: 'Ingénieur DevOps', needs: ['Docker', 'Kubernetes', 'CI/CD', 'AWS', 'Terraform', 'Linux', 'Azure', 'GCP'] },
  { job: 'Data analyst', needs: ['SQL', 'Excel', 'Power BI', 'Tableau', 'Python', 'Data analysis', 'Statistiques'] },
  { job: 'Data scientist', needs: ['Python', 'Machine Learning', 'Pandas', 'scikit-learn', 'Statistiques', 'Deep Learning'] },
  { job: 'UX/UI designer', needs: ['Figma', 'UX design', 'UI design', 'Prototypage', 'Design system', 'Adobe XD'] },
  { job: 'Graphiste', needs: ['Photoshop', 'Illustrator', 'InDesign', 'Canva', 'Motion design'] },
  { job: 'Chef de projet', needs: ['Gestion de projet', 'Agile', 'Scrum', 'Jira', 'Budget', 'Management d équipe'] },
  { job: 'Commercial', needs: ['Vente', 'Prospection', 'Négociation', 'CRM', 'Relation client', 'Business development'] },
  { job: 'Chargé de marketing digital', needs: ['Marketing digital', 'SEO', 'SEA', 'Réseaux sociaux', 'Google Analytics', 'Emailing'] },
  { job: 'Comptable', needs: ['Comptabilité', 'Fiscalité', 'Sage', 'Cegid', 'Excel', 'SAP'] },
  { job: 'Assistant administratif', needs: ['Secrétariat', 'Excel', 'Facturation', 'Organisation', 'Communication'] },
  { job: 'Agent logistique', needs: ['Logistique', 'Préparation de commandes', 'CACES', 'Gestion des stocks', 'Supply chain'] },
  { job: 'Technicien de maintenance', needs: ['Maintenance industrielle', 'Électricité', 'Mécanique', 'Automatisme'] },
  { job: 'Analyste cybersécurité', needs: ['Cybersécurité', 'SOC', 'SIEM', 'Pentest', 'ISO 27001', 'OWASP'] },
  { job: 'Technicien support informatique', needs: ['Windows Server', 'Linux', 'Relation client', 'Résolution de problèmes'] },
  { job: 'Vendeur / conseiller de vente', needs: ['Vente', 'Relation client', 'Encaissement', 'Merchandising', 'Sens du service'] },
  { job: 'Cuisinier', needs: ['Cuisine', 'Hygiène alimentaire'] },
  { job: 'Aide-soignant', needs: ['Aide-soignant', 'Soins infirmiers', 'Accompagnement', 'Premiers secours'] }
];
export function suggestJobs(skills) {
  const have = new Set(skills);
  return JOB_RULES.map(r => {
    const hit = r.needs.filter(n => have.has(n));
    return { job: r.job, hit, ratio: hit.length / r.needs.length };
  }).filter(x => x.hit.length >= 2).sort((a, b) => b.ratio - a.ratio).slice(0, 6);
}

/** Extraction d'informations d'un CV (texte brut) : coordonnées, compétences, langues, expériences. */
export function parseCV(text) {
  const t = String(text || '');
  const email = (t.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i) || [null])[0];
  const phone = (t.match(/(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}/) || t.match(/\+\d{1,3}[\s\d().-]{7,}/) || [null])[0];
  const links = [...new Set((t.match(/https?:\/\/[^\s)]+/g) || []).concat((t.match(/\b(?:linkedin\.com|github\.com)\/[^\s)]+/g) || [])))].slice(0, 6);
  const skills = extractSkills(t);
  const years = (t.match(/\b(19[89]\d|20[0-4]\d)\b/g) || []).map(Number);
  const span = years.length ? Math.max(...years) - Math.min(...years) : null;
  const expMatch = t.match(/(\d{1,2})\s*(?:ans|années|years)\s*(?:d['’]\s*)?(?:expérience|experience)/i);
  const languages = skills.filter(s => skillCategory(s) === 'Langues');
  const lines = t.split(/\n+/).map(x => x.trim()).filter(Boolean);
  const name = lines.find(l => /^[A-ZÀ-Ü][a-zà-ÿ'-]+(?:\s+[A-ZÀ-Ü][A-Za-zÀ-ÿ'-]+){1,3}$/.test(l) && l.length < 40) || null;
  return {
    name, email, phone, links, skills, languages,
    experienceYears: expMatch ? +expMatch[1] : null,
    yearSpan: span,
    wordCount: t.split(/\s+/).filter(Boolean).length,
    sections: ['expérience', 'formation', 'compétences', 'langues', 'centres d\'intérêt', 'projets', 'certifications']
      .filter(s => fold(t).includes(fold(s)))
  };
}

/* ---------------------------------------------------------------------
   12. Moteur d'alertes (exécuté par app.js à l'ouverture et périodiquement)
   --------------------------------------------------------------------- */
export function alertMatches(alert, job) {
  const c = alert.criteria || {};
  if (c.company && !fold(job.company || '').includes(fold(c.company))) return false;
  if (c.salaryMin) { const a = annualSalary(job); if (!a || (a.max ?? a.min) < c.salaryMin) return false; }
  if (c.sector && !fold([job.sector, job.tags.join(' '), job.title].join(' ')).includes(fold(c.sector))) return false;
  return true;
}

/** Rappels de candidature / relance arrivés à échéance → notifications (sans doublon). */
export function dueReminders() {
  const out = [];
  const now = Date.now();
  const already = new Set(store.s.notifications.filter(n => n.kind === 'reminder').map(n => n.ref));
  for (const a of store.s.applications) {
    if (a.followUpAt && new Date(a.followUpAt).getTime() <= now && !['accepted', 'rejected'].includes(a.status)) {
      const ref = a.id + ':follow:' + a.followUpAt;
      if (!already.has(ref)) out.push({ kind: 'reminder', ref, title: 'Relance à faire', body: `${a.job.title} — ${a.job.company || ''}`, link: '#/candidatures?open=' + a.id });
    }
    if (a.interviewAt) {
      const t = new Date(a.interviewAt).getTime();
      if (t > now && t - now < 864e5) {
        const ref = a.id + ':itw:' + a.interviewAt;
        if (!already.has(ref)) out.push({ kind: 'reminder', ref, title: 'Entretien dans moins de 24 h', body: `${a.job.title} — ${new Date(a.interviewAt).toLocaleString('fr-FR')}`, link: '#/calendrier' });
      }
    }
  }
  return out;
}

/* ---------------------------------------------------------------------
   13. Export / import / suppression (RGPD : portabilité et effacement)
   --------------------------------------------------------------------- */
const EXPORT_KEYS = ['settings', 'profile', 'favorites', 'hidden', 'viewed', 'searches', 'savedSearches', 'favCompanies', 'applications', 'notifications', 'cvs', 'express'];
export async function exportAll() {
  const data = { app: 'JobHub', version: 1, exportedAt: nowISO() };
  EXPORT_KEYS.forEach(k => { data[k] = store.s[k]; });
  data.settings = { ...data.settings, proxyToken: '' }; // jamais exporter de jeton
  data.jobs = await jobCache.all();
  return data;
}
export async function importAll(data) {
  if (!data || data.app !== 'JobHub') throw new Error('Fichier non reconnu : export JobHub attendu.');
  EXPORT_KEYS.forEach(k => { if (k in data) store.set(k, k === 'settings' ? { ...store.s.settings, ...data.settings, proxyToken: store.s.settings.proxyToken } : data[k]); });
  if (Array.isArray(data.jobs)) await jobCache.put(data.jobs.filter(j => j && j.id && j.url));
}
export async function wipeAll() {
  Object.keys(localStorage).filter(k => k.startsWith(LS)).forEach(k => localStorage.removeItem(k));
  try { for (const s of STORES) await idb.clear(s); } catch { /* ignore */ }
}

/* ---------------------------------------------------------------------
   14. Interface de synchronisation (prévue pour Supabase)
   --------------------------------------------------------------------- */
/**
 * Contrat d'un adaptateur de synchronisation distant (implémentation future,
 * schéma SQL fourni dans supabase-schema.sql) :
 *   pull(): Promise<Partial<State>>      — récupère l'état distant
 *   push(key, value): Promise<void>       — pousse une clé modifiée
 *   onRemoteChange(cb): () => void        — abonnement temps réel
 * Le store local reste la source de vérité hors-ligne ; aucune
 * synchronisation n'est active tant qu'aucun adaptateur n'est branché.
 */
export const sync = { adapter: null, attach(adapter) { this.adapter = adapter; } };
