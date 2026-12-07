/* =====================================================================
   JobHub — lib/legacy.js (v2, Next.js)
   Moteur des pages outils (rendu DOM AK Design), moteur d'alertes, IA.
   La coque, le routeur, l'accueil 3D et la candidature express sont en
   React (components/). Ce module expose PAGES et initEngine().
   Toute l'interface est construite avec les composants AK Design
   (voir ui.js / styles.css). Aucune donnée n'est inventée : chaque
   chiffre affiché provient des sources ou des données de l'utilisateur.
   ===================================================================== */
import {
  store, actions, jobCache, idb, uid, nowISO, fold, escapeHTML as esc, stripHTML, relTime, fmtDate, fmtMoney,
  CONTRACT_LABELS, REMOTE_LABELS, LEVEL_LABELS, DEFAULT_SETTINGS, DEFAULT_STATUSES, STATUS_LABELS,
  EMPTY_QUERY, normalizeQuery, applyFilters, dedupe, textMatches, jobStatus, describeQuery, annualSalary,
  SKILLS, extractSkills, JOB_TITLES, SECTORS, matchJob, keywordSuggestions, suggestJobs, parseCV,
  alertMatches, dueReminders, exportAll, importAll, wipeAll, VERIFY_TTL_H
} from './data.js';
import {
  CONNECTORS, ATS, SOURCE_CATALOG, CATEGORY_LABELS, COUNTRIES, countryName, proxy, geo, searchAll, enabledConnectors, loadSnapshot, snapshotInfo, snapshotHas,
  testSource, verifyJob, fetchBoard, readCVFile, SourceError
} from './api.js';
import {
  $, $$, ic, hyd, glass, hsh, setTheme, isDark, MENUS, ACT, onMenuAction, mItem, mChk, mSep, mLab, closeMenus,
  openPanel, closePanel, closeMobileSheet, toast, initNotifCenter, initTabbar, bindSpotlight, initTabs, tabsHTML,
  rangeHTML, initRange, tagsHTML, initTags, dropzoneHTML, initDropzone, sw, initConsent, agenda, initKanban, skeletons, autocomplete
} from './ui.js';

const S = () => store.s;
const view = () => $('#view');
const debounce = (fn, ms = 200) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const plural = (n, one, many) => `${n.toLocaleString('fr-FR')} ${n > 1 ? (many || one + 's') : one}`;

/* ---------------------------------------------------------------------
   Marque personnalisable (nom, slogan, initiales, couleurs)
   --------------------------------------------------------------------- */
function applyBrand() {
  const b = S().settings.brand;
  const root = document.documentElement.style;
  root.setProperty('--brand', b.accent || DEFAULT_SETTINGS.brand.accent);
  root.setProperty('--brand2', b.accent2 || DEFAULT_SETTINGS.brand.accent2);
  $$('[data-brand-name]').forEach(e => { e.textContent = b.name; });
  $$('[data-brand-initials]').forEach(e => { e.textContent = (b.initials || b.name.slice(0, 2)).slice(0, 3).toUpperCase(); });
  $$('[data-brand-tagline]').forEach(e => { e.textContent = b.tagline; });
}

/* ---------------------------------------------------------------------
   Navigation latérale + routes
   --------------------------------------------------------------------- */
const NAV = [
  ['Recherche', [
    ['', 'Accueil', 'Compass'],
    ['tableau', 'Tableau de bord', 'LayoutDashboard'],
    ['recherche', 'Recherche', 'JobSearch', '/'],
    ['resultats', 'Résultats', 'LayoutList'],
    ['entreprises', 'Entreprises', 'Office']
  ]],
  ['Suivi', [
    ['favoris', 'Favoris', 'HeartCheck', null, () => S().favorites.length],
    ['candidatures', 'Candidatures', 'LayoutThreeColumn', null, () => S().applications.filter(a => !['accepted', 'rejected'].includes(a.status)).length],
    ['calendrier', 'Calendrier', 'CalendarClock'],
    ['alertes', 'Alertes', 'BellRing', null, () => S().savedSearches.filter(a => a.active).length],
    ['historique', 'Historique', 'History']
  ]],
  ['Outils', [
    ['express', 'Candidature express', 'AiMail', null, () => (S().express.pending || 0)],
    ['assistant', 'Assistant IA', 'AiSparkles'],
    ['cv', 'Analyse CV', 'AiFile']
  ]],
  ['Compte', [
    ['profil', 'Profil', 'UserCircle'],
    ['parametres', 'Paramètres', 'settings'],
    ['sources', 'Sources API', 'DatabaseZap']
  ]]
];
const TITLES = { '': 'Accueil', tableau: 'Tableau de bord', recherche: 'Recherche', resultats: 'Résultats', offre: 'Détail de l’annonce', entreprises: 'Entreprises', favoris: 'Favoris', candidatures: 'Candidatures', calendrier: 'Calendrier des entretiens', express: 'Candidature express', assistant: 'Assistant IA', cv: 'Analyse CV', alertes: 'Alertes', historique: 'Historique', profil: 'Profil', parametres: 'Paramètres', sources: 'Gestion des sources API' };

function renderNav() {
  const cur = parseHash().page;
  if (typeof window !== 'undefined' && window.__jhShell) window.__jhShell.refresh();
  if (!$('#nav')) return;
  $('#nav').innerHTML = NAV.map(([group, items]) => `<li><div class="glab"><span>${group}</span></div></li>` + items.map(([p, label, icon, kb, cnt]) => {
    const n = cnt ? cnt() : 0;
    return `<li><a href="#/${p}" class="smb"${(cur === p || (cur === 'offre' && p === 'resultats')) ? ' data-active="true" aria-current="page"' : ''} title="${label}">${ic(icon, 's35')}<span style="font-size:14px">${label}</span>${n ? `<span class="cnt">${n}</span>` : kb ? `<span class="kb">${kb}</span>` : ''}</a></li>`;
  }).join('')).join('');
  const px = proxy.enabled, snap = snapshotInfo(), col = snap && !snap.missing, fr = frenchReady();
  if ($('#sbstate')) $('#sbstate').innerHTML = `<div class="promo"><div class="t" style="font-size:14px">${col ? 'Collecte automatique active' : px ? 'Proxy JobHub connecté' : 'Mode navigateur'}</div><div class="mu" style="font-size:12.5px">${col ? `Offres collectées ${relTime(snap.generatedAt)}${fr ? ', France incluse.' : '. Ajoutez une clé Adzuna (Secrets GitHub) pour les offres locales en France.'}` : px ? 'Les sources à clé (France Travail, Adzuna, Jooble…) sont interrogées via votre proxy.' : 'Activez la collecte GitHub Actions (voir README) pour toutes les sources.'}</div><a class="btn b-out z-sm" href="#/sources">État des sources</a></div>`;
}

/** Offres locales France disponibles (collecte avec clé, ou proxy) */
function frenchReady() { return proxy.enabled || ['adzuna', 'francetravail', 'jooble'].some(snapshotHas); }

function parseHash() {
  const h = location.hash.replace(/^#\/?/, '');
  const [pathPart, qs] = h.split('?');
  const seg = pathPart.split('/').map(decodeURIComponent);
  return { page: seg[0] || '', seg, params: new URLSearchParams(qs || '') };
}
export function go(path) { if (location.hash === '#/' + path) route(); else location.hash = '#/' + path; }

const PAGES = {};
let tabbar = null, notifUI = null;
export const getTabbar = () => tabbar;
/** Le routage appartient à la coque React : on lui demande de redessiner la page courante. */
function route() { if (typeof window !== 'undefined' && window.__jhShell) window.__jhShell.rerender(); }
export { PAGES, TITLES, NAV, parseHash, renderNav, applyBrand, frenchReady };

/* ---------------------------------------------------------------------
   Petits rendus partagés
   --------------------------------------------------------------------- */
const pageHead = (title, sub, buttons = '') => `<div class="ph-h"><div><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${buttons ? `<div class="b">${buttons}</div>` : ''}</div>`;
const empty = (icon, text, action = '') => `<div class="empty">${ic(icon)}<div>${text}</div>${action}</div>`;
const pill = (txt, tone = 'n', icon = '') => `<span class="src so-${tone}">${icon ? ic(icon) : ''}${txt}</span>`;
function logoHTML(j, cls = 'jc-logo') {
  const name = j.company || j.sourceName || '?';
  const ini = name.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
  return j.companyLogo ? `<span class="${cls}"><img src="${esc(j.companyLogo)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.style.cssText='${glass(name).replace(/'/g, '')}';this.replaceWith(document.createTextNode('${ini}'))"></span>` : `<span class="${cls}" style="${glass(name)}">${esc(ini)}</span>`;
}
const statusTone = { active: 'ok', unverified: 'warn', expired: 'err' };
function validityPill(j) { const st = jobStatus(j); return pill(STATUS_LABELS[st], statusTone[st], st === 'active' ? 'CircleCheck' : st === 'expired' ? 'CancelCircle' : 'AlertCircle'); }
function jobChips(j) {
  const out = [];
  j.contracts.forEach(c => out.push(pill(CONTRACT_LABELS[c], 'b')));
  if (j.remote) out.push(pill(REMOTE_LABELS[j.remote], 'n', j.remote === 'remote' ? 'Laptop' : j.remote === 'hybrid' ? 'Compass' : 'Office'));
  if (j.workTime) out.push(pill(j.workTime === 'full' ? 'Temps plein' : 'Temps partiel', 'n'));
  if (j.salary.label) out.push(pill(esc(j.salary.label) + (j.salary.predicted ? ' (estimation de la source)' : ''), 'ok', 'Euro'));
  if (j.experience.level) out.push(pill(LEVEL_LABELS[j.experience.level], 'n', 'GraduationCap'));
  else if (j.experience.beginnerOk) out.push(pill('Débutant accepté', 'n', 'GraduationCap'));
  if (j.education.noDiploma) out.push(pill('Sans diplôme', 'n'));
  return out.join('');
}
function sourcesLabel(j) { return j.sources.map(s => esc(s.sourceName)).join(' · '); }
function isNewJob(j) { return j.publishedAt && Date.now() - new Date(j.publishedAt).getTime() < 48 * 36e5; }

/** Carte d'offre — AK Design : AlphaKorner/card-spotlight */
function jobCard(j, opt = {}) {
  const fav = S().favorites.includes(j.id);
  const dist = j._distance != null ? `<span>${ic('Compass')}${Math.round(j._distance)} km</span>` : '';
  const m = opt.match ? matchJob(j, opt.match, S().profile) : null;
  return `<article class="ak-cspot__card" tabindex="-1" data-job="${esc(j.id)}" aria-label="${esc(j.title)}">
    ${isNewJob(j) ? '<span class="jc-new">NOUVEAU</span>' : ''}
    <div class="jc-top">${logoHTML(j)}<div class="jc-h"><h3 class="ak-cspot__title"><a href="#/offre/${encodeURIComponent(j.id)}">${esc(j.title)}</a></h3>
      <div class="jc-co">${j.company ? `<span>${ic('Office')}${esc(j.company)}</span>` : '<span class="mu">Entreprise non communiquée</span>'}${j.location.label ? `<span>${ic('MapPin')}${esc(j.location.label)}</span>` : ''}${dist}</div></div></div>
    <div class="jc-tags">${jobChips(j)}</div>
    ${j.excerpt ? `<p class="ak-cspot__text jc-ex">${esc(j.excerpt)}</p>` : ''}
    <p class="ak-cspot__tag jc-meta">${ic('Database', 's3')}${sourcesLabel(j)}<span>·</span>${j.publishedAt ? 'Publiée ' + relTime(j.publishedAt) : 'Date de publication non communiquée'}${m && m.required.length ? `<span class="jc-score" title="Correspondance avec votre CV actif">${m.score} %</span>` : ''}</p>
    <div class="jc-act">
      ${opt.extra ? opt.extra : `<a class="btn b-def z-sm" href="#/offre/${encodeURIComponent(j.id)}">${ic('Eye')}Consulter</a>`}
      <button class="btn b-gh z-sm ${fav ? 'on' : ''}" data-act="fav" aria-pressed="${fav}" title="${fav ? 'Retirer des favoris' : 'Ajouter aux favoris'}">${ic(fav ? 'HeartCheck' : 'HeartAdd')}<span>Favori</span></button>
      <span class="sp"></span><button class="btn b-gh z-ism" data-act="hide" title="Masquer cette offre" aria-label="Masquer cette offre">${ic('EyeOff')}</button>
      <button class="btn b-gh z-ism" data-act="share" title="Partager le lien de l’annonce originale" aria-label="Partager">${ic('JobShare')}</button>
    </div></article>`;
}
const jobIndex = new Map();
function remember(jobs) { jobs.forEach(j => { jobIndex.set(j.id, j); jobCache.mem.set(j.id, j); }); }
async function findJob(id) { return jobIndex.get(id) || await jobCache.get(id); }

/** Délégation des actions des cartes (favori, masquer, partager). */
function bindJobActions(root, onChange = () => {}) {
  bindSpotlight($('.ak-cspot', root));
  root.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    const card = b.closest('[data-job]'); if (!card) return;
    const j = await findJob(card.dataset.job); if (!j) return;
    const a = b.dataset.act;
    if (a === 'fav') {
      const on = actions.toggleFavorite(j);
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.innerHTML = ic(on ? 'HeartCheck' : 'HeartAdd') + '<span>Favori</span>';
      toast('ok', on ? 'Ajoutée aux favoris' : 'Retirée des favoris', j.title);
      renderNav(); onChange('fav', j);
    } else if (a === 'hide') {
      actions.hide(j);
      card.style.transition = 'opacity .3s,transform .3s'; card.style.opacity = '0'; card.style.transform = 'scale(.97)';
      setTimeout(() => { card.remove(); onChange('hide', j); }, 280);
      toast('ok', 'Offre masquée', 'Elle n’apparaîtra plus dans vos résultats.', 'Annuler', () => { actions.unhide(j.dedupKey); onChange('unhide', j); });
    } else if (a === 'share') shareJob(j);
  });
}
async function shareJob(j) {
  const data = { title: j.title + (j.company ? ' — ' + j.company : ''), text: `${j.title}${j.company ? ' chez ' + j.company : ''} (${j.sourceName})`, url: j.url };
  try {
    if (navigator.share) { await navigator.share(data); return; }
    await navigator.clipboard.writeText(j.url); toast('ok', 'Lien copié', 'Le lien de l’annonce originale est dans le presse-papiers.');
  } catch (e) { if (e.name !== 'AbortError') toast('err', 'Partage impossible', e.message); }
}

/* ---------------------------------------------------------------------
   Requête ↔ URL (lien partageable de recherche)
   --------------------------------------------------------------------- */
function encodeQuery(q) { const s = JSON.stringify(normalizeQuery(q)); return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function decodeQuery(s) { try { return normalizeQuery(JSON.parse(decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))))); } catch { return null; } }
export function searchURL(q) { return 'resultats?s=' + encodeQuery(q); }

/* ---------------------------------------------------------------------
   Moteur de recherche multi-sources (état courant)
   --------------------------------------------------------------------- */
const R = { sig: null, query: normalizeQuery(), raw: [], merged: [], progress: {}, running: false, startedAt: null, finishedAt: null, shown: 0, listeners: new Set() };
function emitR() { R.listeners.forEach(fn => fn()); }
async function runSearch(query, { force = false } = {}) {
  const q = normalizeQuery(query);
  const sig = JSON.stringify({ q: q.q, where: q.where, radius: q.radius, contracts: q.contracts, workTime: q.workTime, postedWithin: q.postedWithin, salaryMin: q.salaryMin, remote: q.remote, company: q.company, sort: q.sort });
  R.query = q;
  if (!force && sig === R.sig && (R.running || (R.finishedAt && Date.now() - R.finishedAt < 10 * 60e3))) { emitR(); return; }
  R.sig = sig; R.raw = []; R.merged = []; R.progress = {}; R.running = true; R.startedAt = Date.now(); R.shown = S().settings.pageSize || 20;
  emitR();
  const flush = debounce(() => { R.merged = dedupe(R.raw); remember(R.merged); emitR(); }, 180);
  await searchAll(q, {
    onProgress: (id, p) => { R.progress[id] = p; flush(); },
    onJobs: jobs => { R.raw.push(...jobs); flush(); }
  });
  R.merged = dedupe(R.raw); remember(R.merged);
  R.running = false; R.finishedAt = Date.now();
  const { jobs } = applyFilters(R.merged, q);
  actions.logSearch(q, jobs.length);
  emitR();
}

/* =====================================================================
   PAGE 1 — Tableau de bord (accueil)
   AK Design : AlphaKorner/bg-aurora (héros) + sq-dashboard-4 (.sts/.sc, .cd)
   ===================================================================== */
PAGES[''] = async el => {
  const s = S(), p = s.profile, apps = s.applications;
  const active = apps.filter(a => !['accepted', 'rejected'].includes(a.status));
  const upcoming = apps.filter(a => a.interviewAt && new Date(a.interviewAt) > new Date()).sort((a, b) => new Date(a.interviewAt) - new Date(b.interviewAt));
  const due = apps.filter(a => a.followUpAt && new Date(a.followUpAt) <= new Date(Date.now() + 864e5) && !['accepted', 'rejected'].includes(a.status));
  const hello = p.firstName ? `Bonjour ${esc(p.firstName)}` : 'Bienvenue';
  const targets = (p.targetJobs || []).slice(0, 5);
  const steps = [
    ['Compléter le profil', !!(p.firstName && (p.targetJobs || []).length), '#/profil'],
    ['Importer un CV', s.cvs.length > 0, '#/cv'],
    ['Lancer une première recherche', s.searches.length > 0, '#/recherche'],
    ['Créer une alerte', s.savedSearches.length > 0, '#/alertes'],
    ['Activer les offres France (clé Adzuna)', frenchReady(), '#/sources']
  ];
  const done = steps.filter(x => x[1]).length;
  el.innerHTML = `<div class="page">
  <!-- AK Design : AlphaKorner/bg-aurora -->
  <section class="ak-aurora hero" aria-labelledby="hero-t">
    <div class="ak-aurora__bg" aria-hidden="true"><div class="ak-aurora__veils"><span class="ak-aurora__veil ak-aurora__veil--1"></span><span class="ak-aurora__veil ak-aurora__veil--2"></span><span class="ak-aurora__veil ak-aurora__veil--3"></span><span class="ak-aurora__veil ak-aurora__veil--4"></span></div><div class="ak-aurora__curtain"></div><div class="ak-aurora__grain"></div></div>
    <div>
      <div class="eyebrow"><i></i>${hello} · ${plural(enabledConnectors().length, 'source active', 'sources actives')}</div>
      <h1 id="hero-t">Toutes les offres d’emploi, <span class="grad-tx">un seul endroit.</span></h1>
      <p class="lead">${esc(s.settings.brand.tagline)} Recherche simultanée sur les sources officielles et publiques, dédoublonnage, suivi de candidatures et alertes — vos données restent dans votre navigateur.</p>
      <form class="qs" id="qs" role="search" autocomplete="off">
        <div class="ac"><label class="sr" for="qs-q">Métier, mot-clé ou entreprise</label><input class="inp" id="qs-q" name="q" placeholder="Métier, mot-clé, entreprise…" value=""></div>
        <div class="ac"><label class="sr" for="qs-w">Lieu</label><input class="inp" id="qs-w" name="w" placeholder="Ville, code postal, département, pays…"></div>
        <button class="btn b-def" type="submit">${ic('search', 's4')}Rechercher</button>
      </form>
      ${targets.length ? `<div class="sugg">${targets.map(t => `<button type="button" data-q="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
    </div>
  </section>

  <!-- AK Design : AlphaKorner/sq-dashboard-4 (cartes statistiques) -->
  <div class="sts">
    ${[['Favoris', s.favorites.length, 'HeartCheck', '#/favoris', 'offres sauvegardées'],
      ['Candidatures en cours', active.length, 'LayoutThreeColumn', '#/candidatures', `${apps.length} au total`],
      ['Entretiens à venir', upcoming.length, 'CalendarClock', '#/calendrier', upcoming[0] ? 'Prochain : ' + fmtDate(upcoming[0].interviewAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'aucun planifié'],
      ['Alertes actives', s.savedSearches.filter(a => a.active).length, 'BellRing', '#/alertes', `${s.notifications.filter(n => !n.read).length} notification(s) non lue(s)`]
    ].map(c => `<a class="sc" href="${c[3]}"><div class="tp"><span>${c[0]}</span>${ic(c[2], 's4 mu')}</div><div class="bx"><span class="v">${c[1]}</span><div class="rt"><div class="dv" style="height:36px"></div><span class="mu" style="font-size:12.5px;font-weight:400">${c[4]}</span></div></div></a>`).join('')}
  </div>

  <div class="g2">
    <div class="cd"><div class="cdh"><h3>À faire</h3><span class="mu">${plural(due.length + upcoming.slice(0, 3).length, 'élément')}</span></div>
      <div class="list">${due.length || upcoming.length ? [
        ...due.map(a => `<a class="li" href="#/candidatures?open=${a.id}">${ic('AlarmClock', 's4')}<div class="grow"><div class="t">Relancer : ${esc(a.job.title)}</div><div class="s">${esc(a.job.company || '')} · prévu ${relTime(a.followUpAt)}</div></div>${pill('Relance', 'warn')}</a>`),
        ...upcoming.slice(0, 3).map(a => `<a class="li" href="#/calendrier">${ic('CalendarUser', 's4')}<div class="grow"><div class="t">Entretien : ${esc(a.job.title)}</div><div class="s">${esc(a.job.company || '')} · ${fmtDate(a.interviewAt, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</div></div>${pill('Entretien', 'b')}</a>`)
      ].join('') : empty('CheckCheck', 'Rien à faire pour le moment. Les relances et entretiens apparaîtront ici.')}</div></div>

    <div class="cd"><div class="cdh"><h3>Pipeline de candidatures</h3><a class="btn b-gh z-sm" href="#/candidatures">Ouvrir ${ic('chevron-right', 's35')}</a></div>
      <div class="bd">${apps.length ? `<div class="bars">${s.settings.statuses.map(st => { const n = apps.filter(a => a.status === st.id).length; return `<div class="r"><span>${esc(st.label)}</span><div class="prog"><i style="width:${apps.length ? n / apps.length * 100 : 0}%;background:${st.color}"></i></div><span>${n}</span></div>`; }).join('')}</div>` : empty('LayoutThreeColumn', 'Aucune candidature suivie.<br>Depuis une annonce, cliquez sur « Suivre la candidature ».')}</div></div>
  </div>

  <div class="g2">
    <div class="cd"><div class="cdh"><h3>Prise en main</h3><span class="mu">${done}/${steps.length}</span></div>
      <div class="bd"><div class="prog" style="margin-bottom:12px"><i style="width:${done / steps.length * 100}%"></i></div>
      <div class="list" style="margin:0 -16px -16px">${steps.map(x => `<a class="li" href="${x[2]}">${ic(x[1] ? 'CircleCheck' : 'AddCircle', 's4', x[1] ? 'color:var(--ok)' : '')}<div class="grow"><div class="t" ${x[1] ? 'style="text-decoration:line-through;opacity:.6"' : ''}>${x[0]}</div></div>${ic('chevron-right', 's35 mu')}</a>`).join('')}</div></div></div>

    <div class="cd"><div class="cdh"><h3>Recherches récentes</h3><a class="btn b-gh z-sm" href="#/historique?t=searches">Historique</a></div>
      <div class="list">${s.searches.length ? s.searches.slice(0, 5).map(x => `<a class="li" href="#/${searchURL(x.query)}">${ic('search', 's4 mu')}<div class="grow"><div class="t">${esc(describeQuery(x.query))}</div><div class="s">${relTime(x.at)} · ${plural(x.count || 0, 'résultat')}</div></div>${ic('chevron-right', 's35 mu')}</a>`).join('') : empty('JobSearch', 'Vos recherches apparaîtront ici.')}</div></div>
  </div>
  </div>`;
  bindQuickSearch($('#qs', el));
  $$('.sugg [data-q]', el).forEach(b => b.addEventListener('click', () => { const q = normalizeQuery({ ...lastWhere(), q: b.dataset.q }); go(searchURL(q)); }));
};
function lastWhere() { const last = S().searches[0]; const w = S().profile.where || (last && last.query.where) || null; return { where: w }; }

/** Autocomplétion métier + lieu (référentiel métiers local, geo.api.gouv.fr, pays) */
function bindWhatAC(input) {
  autocomplete(input, {
    min: 2, delay: 60,
    source: async v => { const f = fold(v); const titles = JOB_TITLES.filter(t => fold(t).includes(f)).slice(0, 6).map(t => ({ t, k: 'Métier' })); const sk = SKILLS.filter(s => s.aliases.some(a => a.startsWith(f))).slice(0, 3).map(s => ({ t: s.name, k: 'Compétence' })); return [...titles, ...sk]; },
    render: it => `${ic(it.k === 'Métier' ? 'Briefcase01' : 'Puzzle')}<span>${esc(it.t)}</span><small>${it.k}</small>`,
    onPick: it => { input.value = it.t; }
  });
}
function bindWhereAC(input, onPick) {
  autocomplete(input, {
    min: 2, delay: 220,
    source: async v => {
      const f = fold(v); const out = [];
      if ('france'.startsWith(f) || f === 'fr') out.push({ type: 'france', label: 'France entière' });
      if ('monde'.startsWith(f) || 'international'.startsWith(f) || 'teletravail'.startsWith(f)) out.push({ type: 'world', label: 'Monde / télétravail' });
      COUNTRIES.filter(c => fold(c[1]).startsWith(f) && c[0] !== 'fr').slice(0, 3).forEach(c => out.push({ type: 'country', code: c[0], label: c[1] }));
      const [com, areas] = await Promise.all([geo.communes(v).catch(() => []), geo.searchAreas(v)]);
      return [...out, ...areas, ...com].slice(0, 9);
    },
    render: it => `${ic(it.type === 'commune' || it.type === 'postcode' ? 'MapPin' : it.type === 'country' || it.type === 'world' ? 'Compass' : 'Map')}<span>${esc(it.label)}</span><small>${{ commune: 'Commune', postcode: 'Code postal', departement: 'Département', region: 'Région', country: 'Pays', france: 'National', world: 'International' }[it.type] || ''}</small>`,
    onPick: it => { input.value = it.label; input._where = it; onPick && onPick(it); }
  });
  input.addEventListener('input', () => { input._where = null; });
}
function whereFromInput(input) {
  if (input._where) return input._where;
  const v = input.value.trim(); if (!v) return null;
  return { type: 'text', label: v };
}
function bindQuickSearch(form) {
  const q = form.querySelector('[name=q]'), w = form.querySelector('[name=w]');
  bindWhatAC(q); bindWhereAC(w);
  const lw = lastWhere().where; if (lw) { w.value = lw.label; w._where = lw; }
  form.addEventListener('submit', e => { e.preventDefault(); go(searchURL({ ...EMPTY_QUERY, q: q.value.trim(), where: whereFromInput(w) })); });
}

/* =====================================================================
   PAGE 2 — Recherche (formulaire complet)
   ===================================================================== */
const CHK = (name, opts, sel) => `<div class="chk" role="group">${opts.map(([v, l]) => `<label><input type="checkbox" name="${name}" value="${v}" ${sel.includes(v) ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
PAGES.tableau = (el, ctx) => PAGES[''](el, ctx);
PAGES.recherche = async (el, ctx) => {
  const q = decodeQuery(ctx.params.get('s') || '') || normalizeQuery({ ...lastWhere(), ...(R.sig ? { ...R.query } : {}) });
  const en = enabledConnectors();
  el.innerHTML = `<div class="page">${pageHead('Recherche', 'Interrogez toutes vos sources actives en une fois. Les filtres non pris en charge par une source sont appliqués ensuite sur les résultats, sans rien inventer.')}
  <form id="sf" class="stack" autocomplete="off">
    <div class="cd"><div class="bd stack">
      <div class="frow c2">
        <div class="fld ac"><label for="sf-q">Métier, intitulé, compétence, entreprise ou mot-clé</label><input class="inp" id="sf-q" name="q" value="${esc(q.q)}" placeholder="ex. développeur React, cariste, comptable…"></div>
        <div class="fld ac"><label for="sf-w">Lieu</label><div class="hstack" style="flex-wrap:nowrap"><input class="inp" id="sf-w" name="w" value="${esc(q.where?.label || '')}" placeholder="Ville, code postal, département, région, pays, France, Monde"><button type="button" class="btn b-out z-i" id="sf-geo" title="Autour de moi (géolocalisation)" aria-label="Utiliser ma position">${ic('MapPin', 's4')}</button></div></div>
      </div>
      <div class="frow c4">
        <div class="fld"><label for="sf-r">Rayon</label><select class="inp" id="sf-r" name="radius">${[5, 10, 20, 30, 50, 80, 100, 150].map(r => `<option value="${r}" ${q.radius == r ? 'selected' : ''}>${r} km</option>`).join('')}</select></div>
        <div class="fld"><label for="sf-d">Publication</label><select class="inp" id="sf-d" name="postedWithin"><option value="">Toutes dates</option>${[[1, 'Dernières 24 h'], [3, '3 derniers jours'], [7, '7 derniers jours'], [14, '14 derniers jours'], [31, '31 derniers jours']].map(([v, l]) => `<option value="${v}" ${q.postedWithin == v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="fld"><label for="sf-c">Entreprise</label><input class="inp" id="sf-c" name="company" value="${esc(q.company)}" placeholder="Nom de l’entreprise"></div>
        <div class="fld"><label for="sf-s">Secteur</label><select class="inp" id="sf-s" name="sector"><option value="">Tous secteurs</option>${SECTORS.map(x => `<option ${q.sector === x ? 'selected' : ''}>${x}</option>`).join('')}</select></div>
      </div>
    </div></div>
    <div class="g2">
      <div class="cd"><div class="cdh"><h3>Contrat et rythme</h3></div><div class="bd stack">
        <div class="fld"><span class="lb">Type de contrat</span>${CHK('contracts', Object.entries(CONTRACT_LABELS), q.contracts)}</div>
        <div class="fld"><span class="lb">Temps de travail</span>${CHK('workTime', [['full', 'Temps plein'], ['part', 'Temps partiel']], q.workTime)}</div>
        <div class="fld"><span class="lb">Mode de travail</span>${CHK('remote', Object.entries(REMOTE_LABELS), q.remote)}</div>
      </div></div>
      <div class="cd"><div class="cdh"><h3>Profil et salaire</h3></div><div class="bd stack">
        <div class="fld"><span class="lb">Niveau</span>${CHK('levels', Object.entries(LEVEL_LABELS), q.levels)}</div>
        <div class="swl"><div><b>Débutant accepté</b><small>Uniquement les offres qui l’indiquent</small></div>${sw('beginner', q.beginner, 'Débutant accepté')}</div>
        <div class="swl"><div><b>Sans diplôme</b><small>Uniquement les offres qui l’indiquent</small></div>${sw('noDiploma', q.noDiploma, 'Sans diplôme')}</div>
        <div class="frow c2"><div class="fld"><label for="sf-smin">Salaire annuel min.</label><input class="inp" type="number" min="0" step="1000" id="sf-smin" name="salaryMin" value="${q.salaryMin || ''}" placeholder="ex. 30000"></div><div class="fld"><label for="sf-smax">Salaire annuel max.</label><input class="inp" type="number" min="0" step="1000" id="sf-smax" name="salaryMax" value="${q.salaryMax || ''}"></div></div>
      </div></div>
    </div>
    <div class="cd"><div class="cdh"><h3>Sources et affichage</h3><a class="btn b-gh z-sm" href="#/sources">Gérer les sources</a></div><div class="bd stack">
      <div class="fld"><span class="lb">Limiter à certaines sources (vide = toutes les sources actives)</span>${CHK('sources', en.map(c => [c.id, c.name + (c.mode === 'proxy' && !proxy.enabled && !snapshotHas(c.id) ? ' (clé requise)' : '')]), q.sources)}</div>
      <div class="frow c2">
        <div class="fld"><label for="sf-o">Tri</label><select class="inp" id="sf-o" name="sort">${[['relevance', 'Pertinence'], ['date', 'Date de publication'], ['salary', 'Salaire'], ['distance', 'Distance']].map(([v, l]) => `<option value="${v}" ${q.sort === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="swl" style="border:0"><div><b>Inclure les offres non renseignées</b><small>Garder une offre quand l’information filtrée est absente</small></div>${sw('includeUnknown', q.includeUnknown, 'Inclure les offres non renseignées')}</div>
      </div>
    </div></div>
    <div class="hstack" style="justify-content:flex-end;position:sticky;bottom:calc(var(--tb-h) + 8px)"><button type="button" class="btn b-out z-def" id="sf-reset">Réinitialiser</button><button class="btn b-def z-def" type="submit">${ic('search', 's4')}Lancer la recherche</button></div>
  </form></div>`;
  const f = $('#sf', el), wIn = $('#sf-w', el);
  bindWhatAC($('#sf-q', el)); bindWhereAC(wIn);
  if (q.where) wIn._where = q.where;
  $('#sf-geo', el).addEventListener('click', () => locateMe(wIn));
  $('#sf-reset', el).addEventListener('click', () => go('recherche?s=' + encodeQuery(EMPTY_QUERY)));
  f.addEventListener('submit', e => { e.preventDefault(); go(searchURL(readSearchForm(f, wIn))); });
};
function readSearchForm(f, wIn) {
  const fd = new FormData(f), all = n => fd.getAll(n);
  const num = n => { const v = +fd.get(n); return v > 0 ? v : null; };
  return normalizeQuery({
    q: (fd.get('q') || '').trim(), where: whereFromInput(wIn), radius: +fd.get('radius') || 30,
    contracts: all('contracts'), workTime: all('workTime'), remote: all('remote'), levels: all('levels'),
    beginner: fd.has('beginner'), noDiploma: fd.has('noDiploma'), salaryMin: num('salaryMin'), salaryMax: num('salaryMax'),
    postedWithin: num('postedWithin'), company: (fd.get('company') || '').trim(), sector: fd.get('sector') || '',
    sources: all('sources'), includeUnknown: fd.has('includeUnknown'), sort: fd.get('sort') || 'relevance'
  });
}
function locateMe(input) {
  if (!S().settings.consent?.geo) { toast('info', 'Géolocalisation désactivée', 'Activez-la dans vos préférences de confidentialité.', 'Ouvrir', () => consentUI && consentUI.open()); return; }
  if (!navigator.geolocation) { toast('err', 'Géolocalisation indisponible', 'Votre navigateur ne la prend pas en charge.'); return; }
  input.value = 'Localisation…';
  navigator.geolocation.getCurrentPosition(async pos => {
    try { const w = await geo.reverse(pos.coords.latitude, pos.coords.longitude); if (!w) throw new Error('Commune introuvable'); input.value = w.label; input._where = w; toast('ok', 'Position trouvée', w.label); }
    catch (e) { input.value = ''; toast('err', 'Position non résolue', e.message); }
  }, err => { input.value = ''; toast('err', 'Position refusée', err.message); }, { timeout: 10000, maximumAge: 600000 });
}

/* =====================================================================
   PAGE 3 — Résultats (multi-sources, filtres instantanés, dédoublonnage)
   ===================================================================== */
PAGES.resultats = async (el, ctx) => {
  const fromURL = decodeQuery(ctx.params.get('s') || '');
  if (!fromURL && !R.sig) {
    el.innerHTML = `<div class="page">${pageHead('Résultats', 'Lancez une recherche pour afficher les offres.')}<div class="cd">${empty('JobSearch', 'Aucune recherche en cours.', '<a class="btn b-def z-def" href="#/recherche">Nouvelle recherche</a>')}</div></div>`;
    return;
  }
  let q = fromURL || R.query;
  el.innerHTML = `<div class="page">
    <div class="ph-h"><div><h1>Résultats</h1><p id="rs-desc"></p></div><div class="b">
      <a class="btn b-out z-sm" href="#/recherche?s=${encodeQuery(q)}">${ic('FilterHorizontal', 's4')}Modifier</a>
      <button class="btn b-out z-sm" id="rs-alert">${ic('BellPlus', 's4')}Créer une alerte</button>
      <button class="btn b-out z-sm" id="rs-reload">${ic('ArrowReloadHorizontal', 's4')}Actualiser</button>
    </div></div>
    <div class="srcbar" id="rs-src" aria-live="polite"></div>
    <div class="g-side">
      <aside class="filters" id="rs-f" aria-label="Filtres"></aside>
      <section class="stack" style="min-width:0">
        <div class="res-h"><div class="cnt" id="rs-cnt" aria-live="polite"></div><div class="hstack"><button class="btn b-out z-sm" id="rs-fm" style="display:none">${ic('FilterHorizontal', 's4')}Filtres</button><button class="btn b-out z-sm mut" data-menu="rsort" id="rs-sort"></button></div></div>
        <div class="chips" id="rs-chips"></div>
        <div id="rs-note"></div>
        <div class="ak-cspot jobs" id="rs-list"></div>
        <div class="more" id="rs-more"></div>
      </section>
    </div></div>`;
  const mobile = matchMedia('(max-width: 899px)');
  const fBox = $('#rs-f', el);
  const setQ = (patch, refetch = false) => { q = normalizeQuery({ ...q, ...patch }); history.replaceState(null, '', '#/' + searchURL(q)); if (refetch) runSearch(q, { force: true }); else { R.query = q; R.shown = S().settings.pageSize || 20; draw(); } };
  function filtersHTML() {
    return `<div class="cd"><div class="cdh"><h3>Affiner</h3><button class="btn b-gh z-sm" id="rf-clear">Effacer</button></div><div class="bd stack">
      <div class="fld"><span class="lb">Contrat</span>${CHK('contracts', Object.entries(CONTRACT_LABELS), q.contracts)}</div>
      <div class="fld"><span class="lb">Mode de travail</span>${CHK('remote', Object.entries(REMOTE_LABELS), q.remote)}</div>
      <div class="fld"><span class="lb">Temps de travail</span>${CHK('workTime', [['full', 'Temps plein'], ['part', 'Temps partiel']], q.workTime)}</div>
      <div class="fld"><span class="lb">Niveau</span>${CHK('levels', Object.entries(LEVEL_LABELS), q.levels)}</div>
      <div class="swl"><div><b>Débutant accepté</b></div>${sw('beginner', q.beginner, 'Débutant accepté')}</div>
      <div class="swl"><div><b>Sans diplôme</b></div>${sw('noDiploma', q.noDiploma, 'Sans diplôme')}</div>
      <!-- AK Design : AlphaKorner/ui-range-slider -->
      ${rangeHTML('Salaire annuel', 0, 150000, 5000, q.salaryMin || 0, q.salaryMax || 150000, ['0', '50 k', '100 k', '150 k+'])}
      <div class="swl"><div><b>Salaire indiqué uniquement</b></div>${sw('salaryOnly', q.salaryOnly, 'Salaire indiqué uniquement')}</div>
      <div class="fld"><label for="rf-d">Publication</label><select class="inp" id="rf-d" name="postedWithin"><option value="">Toutes dates</option>${[[1, '24 h'], [3, '3 jours'], [7, '7 jours'], [14, '14 jours'], [31, '31 jours']].map(([v, l]) => `<option value="${v}" ${q.postedWithin == v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${(q.where && (q.where.type === 'commune' || q.where.type === 'postcode')) ? `<div class="fld"><label for="rf-r">Rayon autour de ${esc(q.where.label)}</label><select class="inp" id="rf-r" name="radius">${[5, 10, 20, 30, 50, 80, 100, 150].map(r => `<option value="${r}" ${q.radius == r ? 'selected' : ''}>${r} km</option>`).join('')}</select></div>` : ''}
      <div class="fld"><label for="rf-c">Entreprise</label><input class="inp" id="rf-c" name="company" value="${esc(q.company)}" placeholder="Filtrer par entreprise"></div>
      <div class="fld"><span class="lb">Sources</span>${CHK('sources', enabledConnectors().map(c => [c.id, c.name]), q.sources)}</div>
      <div class="swl"><div><b>Inclure les non renseignées</b><small>Offres sans l’information filtrée</small></div>${sw('includeUnknown', q.includeUnknown, 'Inclure les offres non renseignées')}</div>
    </div></div>`;
  }
  function mountFilters(root) {
    root.innerHTML = filtersHTML(); hyd(root);
    initRange($('.ak-rg', root), (v, k) => k && v >= 150000 ? '150 k€ +' : v ? Math.round(v / 1000) + ' k€' : '0 €', (a, b) => setQ({ salaryMin: a || null, salaryMax: b >= 150000 ? null : b }));
    root.addEventListener('change', e => {
      const t = e.target; if (!t.name || t.closest('.ak-rg')) return;
      if (t.type === 'checkbox' && t.getAttribute('role') !== 'switch') setQ({ [t.name]: $$(`input[name=${t.name}]:checked`, root).map(x => x.value) });
      else if (t.getAttribute('role') === 'switch') setQ({ [t.name]: t.checked });
      else if (t.name === 'postedWithin') setQ({ postedWithin: +t.value || null });
      else if (t.name === 'radius') setQ({ radius: +t.value }, true);
    });
    $('#rf-c', root).addEventListener('input', debounce(e => setQ({ company: e.target.value.trim() }), 300));
    $('#rf-clear', root).addEventListener('click', () => { setQ({ contracts: [], remote: [], workTime: [], levels: [], beginner: false, noDiploma: false, salaryMin: null, salaryMax: null, salaryOnly: false, postedWithin: null, company: '', sources: [], includeUnknown: true }); mountFilters(mobile.matches ? $('#rp .shb') : fBox); });
  }
  const placeFilters = () => { if (mobile.matches) { fBox.innerHTML = ''; fBox.style.display = 'none'; $('#rs-fm', el).style.display = ''; } else { fBox.style.display = ''; $('#rs-fm', el).style.display = 'none'; mountFilters(fBox); } };
  placeFilters(); mobile.addEventListener('change', placeFilters);
  $('#rs-fm', el).addEventListener('click', () => { const p = openPanel({ title: 'Filtres', body: '<div id="rp-f"></div>', foot: '<button class="btn b-def z-def" data-close2>Voir les résultats</button>' }); mountFilters($('#rp-f', p)); p.querySelector('[data-close2]').addEventListener('click', closePanel); });
  MENUS.rsort = { al: 'end', r: () => [['relevance', 'Pertinence'], ['date', 'Plus récentes'], ['salary', 'Salaire'], ['distance', 'Distance']].map(([v, l]) => mItem(l + (q.sort === v ? ' ✓' : ''), 'rsort', v)).join('') };
  ACT.rsort = v => setQ({ sort: v });
  $('#rs-reload', el).addEventListener('click', () => runSearch(q, { force: true }));
  $('#rs-alert', el).addEventListener('click', () => alertEditor({ name: describeQuery(q), query: q }));

  function draw() {
    $('#rs-desc', el).textContent = describeQuery(q);
    $('#rs-sort', el).innerHTML = ic('arrow-up-down', 's35') + ({ relevance: 'Pertinence', date: 'Plus récentes', salary: 'Salaire', distance: 'Distance' }[q.sort]);
    // progression par source
    const prog = R.progress;
    $('#rs-src', el).innerHTML = enabledConnectors().map(c => {
      const p = prog[c.id] || { state: R.running ? 'loading' : 'idle' };
      const tone = p.state === 'ok' ? 'ok' : p.state === 'error' ? 'err' : p.state === 'skipped' ? 'n' : 'warn';
      const label = p.state === 'ok' ? `${c.name} · ${p.count}${p.snap ? ' · collecte' : ''}` : p.state === 'error' ? `${c.name} · erreur` : p.state === 'skipped' ? `${c.name} · inactif` : `${c.name}…`;
      return `<span class="src so-${tone} ${p.state === 'loading' ? 'loading' : ''}" title="${esc(p.error || (p.snap ? 'Collecte GitHub du ' + fmtDate(p.snap, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : p.ms ? p.ms + ' ms' : ''))}"><i></i>${esc(label)}</span>`;
    }).join('');
    const { jobs, excluded } = applyFilters(R.merged, q);
    const list = $('#rs-list', el);
    const cvSkills = activeCVSkills();
    if (!jobs.length) {
      list.innerHTML = R.running ? skeletons(6) : '';
      if (!R.running) list.insertAdjacentHTML('afterend', '');
    } else {
      list.innerHTML = jobs.slice(0, R.shown).map(j => jobCard(j, { match: cvSkills })).join('');
    }
    hyd(list);
    const srcN = new Set(jobs.flatMap(j => j.sources.map(s => s.source))).size;
    $('#rs-cnt', el).innerHTML = R.running && !jobs.length ? 'Recherche en cours…' : `<b>${plural(jobs.length, 'offre')}</b> <span class="mu">· ${plural(srcN, 'source')} · ${R.raw.length - R.merged.length > 0 ? plural(R.raw.length - R.merged.length, 'doublon fusionné', 'doublons fusionnés') : 'aucun doublon'}${R.running ? ' · chargement…' : ''}</span>`;
    const notes = [];
    if (!R.running && !jobs.length) notes.push(`<div class="cd">${empty('JobSearch', 'Aucune offre ne correspond. Élargissez le lieu, retirez des filtres ou activez d’autres sources.', '<a class="btn b-out z-sm" href="#/sources">Voir les sources</a>')}</div>`);
    if (excluded.unknown) notes.push(`<div class="callout">${ic('InformationCircle')}<div>${plural(excluded.unknown, 'offre écartée', 'offres écartées')} car l’information filtrée n’est pas fournie par la source. <button class="btn b-gh z-sm" data-inc>Les inclure</button></div></div>`);
    if (excluded.expired) notes.push(`<div class="note">${plural(excluded.expired, 'offre expirée masquée', 'offres expirées masquées')}.</div>`);
    if (!frenchReady() && q.where && !['world'].includes(q.where.type)) notes.push(`<div class="callout warn">${ic('AlertCircle')}<div><b>Couverture locale limitée.</b> Les sources publiques sans clé publient surtout du télétravail et de l’international. Pour les offres locales en France (commerce, intérim, CDI…), ajoutez une clé Adzuna gratuite dans les Secrets du dépôt GitHub : la collecte automatique s’en charge (voir <a class="lnk" href="#/sources">Sources API</a>).</div></div>`);
    $('#rs-note', el).innerHTML = notes.join(''); hyd($('#rs-note', el));
    const inc = $('[data-inc]', el); inc && inc.addEventListener('click', () => { setQ({ includeUnknown: true }); placeFilters(); });
    $('#rs-more', el).innerHTML = jobs.length > R.shown ? `<button class="btn b-out z-def" id="rs-mbtn">Afficher plus (${jobs.length - R.shown} restantes)</button>` : '';
    const mb = $('#rs-mbtn', el); mb && mb.addEventListener('click', () => { R.shown += S().settings.pageSize || 20; draw(); });
    // chips de filtres actifs
    const chips = [];
    q.contracts.forEach(c => chips.push(['contracts', c, CONTRACT_LABELS[c]]));
    q.remote.forEach(c => chips.push(['remote', c, REMOTE_LABELS[c]]));
    q.levels.forEach(c => chips.push(['levels', c, LEVEL_LABELS[c]]));
    if (q.salaryMin) chips.push(['salaryMin', null, '≥ ' + fmtMoney(q.salaryMin)]);
    if (q.postedWithin) chips.push(['postedWithin', null, '≤ ' + q.postedWithin + ' j']);
    if (q.company) chips.push(['company', null, q.company]);
    $('#rs-chips', el).innerHTML = chips.map(([k, v, l]) => `<button class="src so-b" data-k="${k}" data-v="${v ?? ''}">${esc(l)}${ic('x')}</button>`).join('');
  }
  $('#rs-chips', el).addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const k = b.dataset.k; setQ({ [k]: Array.isArray(q[k]) ? q[k].filter(x => x !== b.dataset.v) : (k === 'company' ? '' : null) }); placeFilters(); });
  bindJobActions($('#rs-list', el), a => { if (a !== 'fav') draw(); });
  const off = () => R.listeners.delete(draw);
  R.listeners.add(draw);
  window.addEventListener('hashchange', off, { once: true });
  runSearch(q);
  draw();
};
function activeCVSkills() { const cv = S().cvs.find(c => c.active) || S().cvs[0]; return cv ? cv.skills || [] : null; }

/* =====================================================================
   PAGE 4 — Détail d'une annonce (données réelles uniquement)
   ===================================================================== */
PAGES.offre = async (el, ctx) => {
  const id = ctx.seg.slice(1).join('/');
  let j = await findJob(id);
  if (!j) { el.innerHTML = `<div class="page"><div class="cd">${empty('AlertCircle', 'Annonce introuvable dans le cache local. Elle a peut-être été retirée ou l’historique a été effacé.', '<a class="btn b-def z-def" href="#/resultats">Retour aux résultats</a>')}</div></div>`; return; }
  actions.markViewed(j);
  const draw = () => {
    const fav = S().favorites.includes(j.id), app = S().applications.find(a => a.jobId === j.id), followed = j.company && actions.isFavCompany(j.company);
    const st = jobStatus(j); const cvSkills = activeCVSkills(); const m = cvSkills ? matchJob(j, cvSkills, S().profile) : null;
    const terms = j.sources.map(s => CONNECTORS[s.source]).filter(Boolean);
    el.innerHTML = `<div class="page">
      <a class="btn b-gh z-sm" href="javascript:history.back()" style="align-self:flex-start">${ic('chevron-left', 's4')}Retour</a>
      <div class="jd-h">${logoHTML(j)}<div style="min-width:0;flex:1"><h1>${esc(j.title)}</h1>
        <div class="jc-co" style="font-size:14px;margin-top:6px">${j.company ? `<span>${ic('Office')}${esc(j.company)}</span>` : ''}${j.location.label ? `<span>${ic('MapPin')}${esc(j.location.label)}</span>` : ''}${j.publishedAt ? `<span>${ic('Calendar01')}Publiée le ${fmtDate(j.publishedAt)}</span>` : ''}</div>
        <div class="jc-tags" style="margin-top:12px">${validityPill(j)}${jobChips(j)}</div></div></div>
      <div class="hstack">
        <a class="btn b-def z-def" href="${esc(j.applyUrl || j.url)}" target="_blank" rel="noopener noreferrer">${ic('ExternalLink', 's4')}${j.applyUrl ? 'Postuler sur le site d’origine' : 'Voir l’annonce originale'}</a>
        <button class="btn b-out z-def" id="d-fav">${ic(fav ? 'HeartCheck' : 'HeartAdd', 's4')}${fav ? 'En favori' : 'Favori'}</button>
        <button class="btn b-out z-def" id="d-app">${ic('LayoutThreeColumn', 's4')}${app ? 'Candidature suivie' : 'Suivre la candidature'}</button>
        ${j.company ? `<button class="btn b-out z-def" id="d-co">${ic(followed ? 'CheckCheck' : 'BellPlus', 's4')}${followed ? 'Entreprise suivie' : 'Suivre l’entreprise'}</button>` : ''}
        <button class="btn b-gh z-def" id="d-share">${ic('JobShare', 's4')}Partager</button>
        <button class="btn b-gh z-def" id="d-hide">${ic('EyeOff', 's4')}Masquer</button>
      </div>
      ${st !== 'active' ? `<div class="callout ${st === 'expired' ? 'err' : 'warn'}">${ic('AlertCircle')}<div>${st === 'expired' ? '<b>Cette offre est expirée</b> selon la source.' : `<b>Validité non confirmée.</b> Dernière vérification ${relTime(j.verifiedAt)} (au-delà de ${VERIFY_TTL_H} h). L’offre peut avoir été pourvue.`} <button class="btn b-gh z-sm" id="d-verify">${ic('ArrowReloadHorizontal', 's35')}Vérifier maintenant</button></div></div>` : ''}
      <div class="g-side" style="grid-template-columns:1fr">
        <div class="g2" style="align-items:start;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)">
          <div class="cd"><div class="cdh"><h3>Description</h3><span class="mu">Fournie par ${sourcesLabel(j)}</span></div><div class="bd">
            ${!j.detailLoaded ? `<div class="callout" style="margin-bottom:14px">${ic('InformationCircle')}<div>La source ne fournit qu’un extrait de l’annonce. Lisez le texte complet sur le site d’origine.</div></div>` : ''}
            <div class="jd-body">${j.descriptionHtml || '<p class="mu">Aucune description fournie par la source.</p>'}</div></div></div>
          <div class="stack">
            <div class="cd"><div class="cdh"><h3>Informations</h3></div><div class="bd"><dl class="kv">
              <dt>Contrat</dt><dd>${j.contracts.map(c => CONTRACT_LABELS[c]).join(', ') || '<span class="mu">Non communiqué</span>'}</dd>
              <dt>Lieu</dt><dd>${esc(j.location.label || 'Non communiqué')}${j.remoteScope.length ? `<br><span class="mu">Télétravail : ${esc(j.remoteScope.join(', '))}</span>` : ''}</dd>
              <dt>Mode</dt><dd>${j.remote ? REMOTE_LABELS[j.remote] : '<span class="mu">Non communiqué</span>'}</dd>
              <dt>Salaire</dt><dd>${j.salary.label ? esc(j.salary.label) + (j.salary.predicted ? '<br><span class="mu">Estimation calculée par la source, pas un salaire annoncé.</span>' : '') : '<span class="mu">Non communiqué</span>'}</dd>
              <dt>Expérience</dt><dd>${esc(j.experience.label || (j.experience.level ? LEVEL_LABELS[j.experience.level] : '')) || '<span class="mu">Non communiquée</span>'}</dd>
              ${j.education.label ? `<dt>Formation</dt><dd>${esc(j.education.label)}</dd>` : ''}
              ${j.sector ? `<dt>Secteur</dt><dd>${esc(j.sector)}</dd>` : ''}
              <dt>Publiée</dt><dd>${j.publishedAt ? fmtDate(j.publishedAt, { day: 'numeric', month: 'long', year: 'numeric' }) : '<span class="mu">Non communiqué</span>'}</dd>
              <dt>Récupérée</dt><dd>${fmtDate(j.fetchedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</dd>
              <dt>Vérifiée</dt><dd>${fmtDate(j.verifiedAt, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</dd>
              ${j.expiresAt ? `<dt>Expire</dt><dd>${fmtDate(j.expiresAt)}</dd>` : ''}
              <dt>Identifiant</dt><dd><code style="font-size:11.5px">${esc(j.id)}</code></dd>
            </dl></div></div>
            ${m ? `<div class="cd"><div class="cdh"><h3>Correspondance avec votre CV</h3><a class="btn b-gh z-sm" href="#/cv">CV</a></div><div class="bd stack">
              ${m.required.length ? `<div class="hstack" style="gap:16px;flex-wrap:nowrap"><div class="score-ring" style="--p:${m.score}"><b>${m.score}%</b></div><div class="note">${m.matched.length} compétence(s) sur ${m.required.length} détectée(s) dans l’annonce.${m.reasons.length ? '<br>' + m.reasons.map(esc).join('<br>') : ''}${!m.reliable ? '<br><b>Peu de compétences détectées : score indicatif.</b>' : ''}</div></div>
              ${m.matched.length ? `<div class="fld"><span class="lb">Compétences présentes</span><div class="skill-list">${m.matched.map(s => pill(esc(s), 'ok')).join('')}</div></div>` : ''}
              ${m.missing.length ? `<div class="fld"><span class="lb">Compétences manquantes</span><div class="skill-list">${m.missing.map(s => pill(esc(s), 'warn')).join('')}</div></div>` : ''}` : `<div class="note">${esc(m.note)}</div>`}
              <a class="btn b-out z-sm" href="#/assistant?job=${encodeURIComponent(j.id)}">${ic('AiSparkles', 's4')}Préparer ma candidature</a>
            </div></div>` : `<div class="cd"><div class="bd note">${ic('AiFile', 's4')}Importez un CV pour calculer la correspondance avec cette offre. <a class="lnk" href="#/cv">Analyse CV</a></div></div>`}
            <div class="cd"><div class="cdh"><h3>Provenance</h3><span class="mu">${plural(j.sources.length, 'source')}</span></div><div class="bd prov">
              ${j.sources.map(s => `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${ic('Database', 's4')}${esc(s.sourceName)}${ic('ExternalLink')}</a>`).join('')}
              ${terms.length ? `<p class="note" style="margin-top:6px">${terms.map(t => `<b>${esc(t.name)}</b> : ${esc(t.terms)}`).join('<br>')}</p>` : ''}
            </div></div>
          </div>
        </div>
      </div></div>`;
    hyd(el);
    $('#d-fav', el).addEventListener('click', () => { actions.toggleFavorite(j); renderNav(); draw(); });
    $('#d-app', el).addEventListener('click', () => { const a = actions.addApplication(j); renderNav(); appEditor(a.id); });
    const co = $('#d-co', el); co && co.addEventListener('click', () => { const on = actions.toggleFavCompany(j.company); toast('ok', on ? 'Entreprise suivie' : 'Entreprise retirée', j.company); draw(); });
    $('#d-share', el).addEventListener('click', () => shareJob(j));
    $('#d-hide', el).addEventListener('click', () => { actions.hide(j); toast('ok', 'Offre masquée', j.title, 'Annuler', () => actions.unhide(j.dedupKey)); history.back(); });
    const v = $('#d-verify', el); v && v.addEventListener('click', async () => {
      v.disabled = true; v.textContent = 'Vérification…';
      try { const n = await verifyJob(j); j = n; jobCache.put(n); remember([n]);
        if (n.closed) toast('err', 'Offre retirée', 'La source indique que l’offre n’est plus publiée.');
        else if (n.verifiedUnknown) toast('info', 'Non retrouvée', 'L’offre n’a pas été retrouvée dans la recherche de la source : elle peut être retirée. Vérifiez sur le site d’origine.');
        else toast('ok', 'Offre toujours publiée', 'Vérifiée à l’instant auprès de la source.');
        draw();
      } catch (e) { toast('err', 'Vérification impossible', e.message); v.disabled = false; v.textContent = 'Réessayer'; }
    });
  };
  draw();
};

/* =====================================================================
   PAGE 5 — Entreprises (suivies + pages carrières ATS)
   ===================================================================== */
PAGES.entreprises = async el => {
  const draw = () => {
    const s = S(), boards = s.settings.atsBoards || [];
    const counts = new Map(); R.merged.forEach(j => { if (j.company) counts.set(j.company, (counts.get(j.company) || 0) + 1); });
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    el.innerHTML = `<div class="page">${pageHead('Entreprises', 'Suivez des entreprises et ajoutez leurs pages carrières officielles : leurs offres sont alors interrogées directement à la source (API publiques Greenhouse, Lever, Ashby, SmartRecruiters, Recruitee).')}
      <div class="g2" style="align-items:start">
        <div class="cd"><div class="cdh"><h3>Entreprises suivies</h3><span class="mu">${s.favCompanies.length}</span></div>
          <div class="bd" style="padding-bottom:0"><form id="fc-f" class="hstack" style="flex-wrap:nowrap"><input class="inp" name="n" placeholder="Nom d’une entreprise à suivre" required maxlength="140"><button class="btn b-def z-def">${ic('plus', 's4')}Suivre</button></form></div>
          <div class="list" style="margin-top:12px">${s.favCompanies.length ? s.favCompanies.map(c => `<div class="li">${ic('Office', 's4 mu')}<div class="grow"><div class="t">${esc(c.name)}</div><div class="s">Suivie ${relTime(c.addedAt)}</div></div><a class="btn b-out z-sm" href="#/${searchURL({ ...EMPTY_QUERY, q: c.name, company: c.name, where: { type: 'world', label: 'Monde / télétravail' } })}">Offres</a><button class="btn b-gh z-ixs" data-unf="${esc(c.name)}" aria-label="Ne plus suivre ${esc(c.name)}">${ic('x', 's4')}</button></div>`).join('') : empty('Office', 'Aucune entreprise suivie. Les alertes « entreprise favorite » se basent sur cette liste.')}</div></div>

        <div class="cd"><div class="cdh"><h3>Pages carrières connectées</h3><span class="mu">${boards.length}</span></div>
          <div class="bd"><form id="ats-f" class="stack">
            <div class="frow c3"><div class="fld"><label for="ats-a">Plateforme</label><select class="inp" id="ats-a" name="ats">${Object.entries(ATS).map(([k, a]) => `<option value="${k}">${a.label}</option>`).join('')}</select></div>
            <div class="fld"><label for="ats-s">Identifiant</label><input class="inp" id="ats-s" name="slug" required pattern="[A-Za-z0-9._-]+" placeholder="ex. datadog"></div>
            <div class="fld"><label for="ats-l">Nom affiché</label><input class="inp" id="ats-l" name="label" placeholder="Facultatif"></div></div>
            <p class="note" id="ats-h"></p>
            <div class="hstack"><button class="btn b-def z-def" type="submit">${ic('AddCircle', 's4')}Tester et ajouter</button></div>
          </form></div>
          <div class="list">${boards.map((b, i) => `<div class="li">${ic('BriefcaseBusiness', 's4 mu')}<div class="grow"><div class="t">${esc(b.label || b.slug)}</div><div class="s">${ATS[b.ats]?.label || b.ats} · ${esc(b.slug)}${b.lastCount != null ? ' · ' + plural(b.lastCount, 'offre') + ' au dernier test' : ''}</div></div><button class="btn b-out z-sm" data-test="${i}">Tester</button><button class="btn b-gh z-ixs" data-rm="${i}" aria-label="Retirer">${ic('x', 's4')}</button></div>`).join('')}</div></div>
      </div>
      <div class="cd"><div class="cdh"><h3>Entreprises dans vos derniers résultats</h3><span class="mu">${R.merged.length ? plural(R.merged.length, 'offre') + ' analysée(s)' : 'aucune recherche'}</span></div>
        <div class="list">${top.length ? top.map(([n, c]) => `<div class="li">${logoHTML({ company: n }, 'jc-logo')}<div class="grow"><div class="t">${esc(n)}</div><div class="s">${plural(c, 'offre')} dans la recherche en cours</div></div><button class="btn b-out z-sm" data-fol="${esc(n)}">${actions.isFavCompany(n) ? 'Suivie' : 'Suivre'}</button></div>`).join('') : empty('JobSearch', 'Lancez une recherche pour voir les entreprises qui recrutent.')}</div></div>
    </div>`;
    hyd(el);
    const hint = () => { const a = ATS[$('#ats-a', el).value]; $('#ats-h', el).innerHTML = `Identifiant visible dans l’URL de la page carrières (ex. <code>${a.example}</code>). Documentation : <a class="lnk" href="${a.docs}" target="_blank" rel="noopener">${a.label}</a>.`; };
    $('#ats-a', el).addEventListener('change', hint); hint();
    $('#fc-f', el).addEventListener('submit', e => { e.preventDefault(); const n = e.target.n.value.trim(); if (n && !actions.isFavCompany(n)) actions.toggleFavCompany(n); draw(); });
    $('#ats-f', el).addEventListener('submit', async e => {
      e.preventDefault(); const f = e.target, b = { ats: f.ats.value, slug: f.slug.value.trim(), label: f.label.value.trim() };
      if (boards.some(x => x.ats === b.ats && x.slug === b.slug)) { toast('info', 'Déjà ajoutée', b.slug); return; }
      const btn = f.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Test en cours…';
      try { const jobs = await fetchBoard(b); b.lastCount = jobs.length; b.addedAt = nowISO(); store.update('settings', st => ({ ...st, atsBoards: [...(st.atsBoards || []), b] })); remember(jobs); toast('ok', 'Page carrières ajoutée', `${b.label || b.slug} : ${plural(jobs.length, 'offre')} publiée(s).`); draw(); }
      catch (err) { toast('err', 'Ajout impossible', err.kind === 'http' ? 'Identifiant introuvable sur cette plateforme.' : err.message); btn.disabled = false; btn.innerHTML = 'Tester et ajouter'; }
    });
  };
  el.addEventListener('click', async e => {
      const t = e.target.closest('button'); if (!t) return;
      const boards = S().settings.atsBoards || [];
      if (t.dataset.unf) { actions.toggleFavCompany(t.dataset.unf); draw(); }
      else if (t.dataset.fol) { actions.toggleFavCompany(t.dataset.fol); draw(); }
      else if (t.dataset.rm) { const i = +t.dataset.rm; store.update('settings', st => ({ ...st, atsBoards: st.atsBoards.filter((_, k) => k !== i) })); draw(); }
      else if (t.dataset.test) { const i = +t.dataset.test, b = boards[i]; t.disabled = true; t.textContent = '…'; try { const jobs = await fetchBoard(b); remember(jobs); store.update('settings', st => { st.atsBoards[i].lastCount = jobs.length; return st; }); toast('ok', b.label || b.slug, plural(jobs.length, 'offre') + ' publiée(s).'); } catch (err) { toast('err', b.label || b.slug, err.message); } draw(); }
  });
  draw();
};

/* =====================================================================
   PAGE 6 — Favoris
   ===================================================================== */
PAGES.favoris = async el => {
  const ids = S().favorites;
  const jobs = (await Promise.all(ids.map(id => findJob(id)))).filter(Boolean);
  remember(jobs);
  el.innerHTML = `<div class="page">${pageHead('Favoris', `${plural(jobs.length, 'offre sauvegardée', 'offres sauvegardées')}. Les offres sont conservées localement avec leur date de dernière vérification.`, jobs.length ? `<button class="btn b-out z-sm" id="fv-verify">${ic('ArrowReloadHorizontal', 's4')}Vérifier la validité</button><a class="btn b-out z-sm" href="#/assistant?t=compare">${ic('AiSearch', 's4')}Comparer</a>` : '')}
    ${jobs.length ? `<div class="ak-cspot jobs" id="fv-list">${jobs.map(j => jobCard(j, { match: activeCVSkills() })).join('')}</div>` : `<div class="cd">${empty('HeartAdd', 'Aucun favori pour le moment. Cliquez sur « Favori » sur une offre pour la retrouver ici.', '<a class="btn b-def z-def" href="#/recherche">Chercher des offres</a>')}</div>`}
    ${ids.length > jobs.length ? `<p class="note">${ids.length - jobs.length} favori(s) introuvable(s) dans le cache local.</p>` : ''}</div>`;
  if (!jobs.length) return;
  bindJobActions($('#fv-list', el), a => { if (a === 'fav') route(); });
  $('#fv-verify', el).addEventListener('click', async e => {
    const b = e.currentTarget; b.disabled = true; let ok = 0, closed = 0, err = 0;
    for (const j of jobs) { b.textContent = `Vérification ${ok + closed + err + 1}/${jobs.length}…`; try { const n = await verifyJob(j); jobCache.put(n); if (n.closed) closed++; else ok++; } catch { err++; } }
    toast(closed ? 'info' : 'ok', 'Vérification terminée', `${ok} vérifiée(s), ${closed} retirée(s), ${err} non vérifiable(s).`);
    route();
  });
};

/* =====================================================================
   PAGE 7 — Candidatures (kanban AK sq-task-management + liste)
   ===================================================================== */
let appView = 'kanban';
PAGES.candidatures = async (el, ctx) => {
  const draw = () => {
    const s = S(), apps = s.applications, sts = s.settings.statuses;
    el.innerHTML = `<div class="page">${pageHead('Candidatures', 'Glissez les cartes d’une colonne à l’autre pour mettre à jour le statut. Les relances sont planifiées automatiquement 7 jours après l’envoi.', `<button class="btn b-def z-sm" id="ap-new">${ic('plus', 's4')}Ajouter</button>`)}
      <!-- AK Design : AlphaKorner/ui-tabs-slide -->
      <div class="ak-tab" id="ap-tabs">${tabsHTML('ap', [{ id: 'kanban', label: 'Kanban', icon: 'LayoutThreeColumn' }, { id: 'list', label: 'Liste', icon: 'LayoutList', n: apps.length }], appView)}</div>
      ${!apps.length ? `<div class="cd">${empty('LayoutThreeColumn', 'Aucune candidature. Depuis une annonce, cliquez « Suivre la candidature », ou ajoutez-en une manuellement.')}</div>` : appView === 'kanban' ? `
      <!-- AK Design : AlphaKorner/sq-task-management -->
      <div class="kanban" id="ap-scroll"><div class="board" id="ap-board">${sts.map(st => { const list = apps.filter(a => a.status === st.id); return `<div class="col" data-st="${st.id}"><div class="col-in"><div class="col-h"><div class="hstack" style="gap:8px"><span class="stdot" style="background:${st.color}"></span><span style="font-size:14px;font-weight:500">${esc(st.label)}</span><span class="cn">${list.length}</span></div></div><div class="cards">${list.map(appCard).join('')}<button class="btn b-gh addt" data-add="${st.id}">${ic('plus', 's35')}<span>Ajouter</span></button></div></div></div>`; }).join('')}</div></div>` : `
      <div class="tbl"><div class="tw"><table><thead><tr><th>Poste</th><th>Entreprise</th><th>Statut</th><th>Envoyée</th><th>Relance</th><th>Entretien</th><th></th></tr></thead><tbody>${apps.map(a => { const st = sts.find(x => x.id === a.status) || sts[0]; return `<tr><td class="wrap"><button class="hc" data-open="${a.id}" style="color:var(--foreground);font-weight:500;text-align:left">${esc(a.job.title)}</button></td><td>${esc(a.job.company || '—')}</td><td><span class="tb" style="border-color:${st.color}66;color:${st.color}">${esc(st.label)}</span></td><td>${a.appliedAt ? fmtDate(a.appliedAt) : '—'}</td><td>${a.followUpAt ? fmtDate(a.followUpAt) : '—'}</td><td>${a.interviewAt ? fmtDate(a.interviewAt, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}</td><td><button class="btn b-gh z-ixs" data-open="${a.id}" aria-label="Modifier">${ic('Pencil', 's4')}</button></td></tr>`; }).join('')}</tbody></table></div></div>`}
    </div>`;
    hyd(el);
    initTabs($('#ap-tabs', el), t => { if (t !== appView) { appView = t; draw(); } });
    $('#ap-new', el).addEventListener('click', () => manualApp('todo'));
    if (appView === 'kanban' && apps.length) initKanban($('#ap-board', el), $('#ap-scroll', el), (id, st, beforeId) => {
      const list = [...S().applications]; const a = list.find(x => x.id === id);
      if (a.status !== st) actions.updateApplication(id, { status: st });
      const cur = S().applications.filter(x => x.id !== id), moved = S().applications.find(x => x.id === id);
      const idx = beforeId ? cur.findIndex(x => x.id === beforeId) : cur.length;
      cur.splice(idx < 0 ? cur.length : idx, 0, moved); store.set('applications', cur);
      draw(); renderNav();
    });
  };
  el.addEventListener('click', e => { const o = e.target.closest('[data-open]'); if (o) appEditor(o.dataset.open); const ad = e.target.closest('[data-add]'); if (ad) manualApp(ad.dataset.add); });
  el.addEventListener('pointerup', e => { const c = e.target.closest('.card'); if (c && !document.body.classList.contains('dragging') && !e.target.closest('button,a')) setTimeout(() => { if (!document.querySelector('.kanban .ghost')) appEditor(c.dataset.id); }, 0); });
  PAGES.candidatures._draw = draw;
  draw();
  const open = ctx.params.get('open'); if (open) appEditor(open);
};
function appCard(a) {
  const now = Date.now(), late = a.followUpAt && new Date(a.followUpAt).getTime() < now && !['accepted', 'rejected'].includes(a.status);
  return `<div class="card" data-id="${a.id}"><div class="ct"><h3>${esc(a.job.title)}</h3><div class="co">${esc(a.job.company || 'Entreprise non renseignée')}${a.job.location ? ' · ' + esc(a.job.location) : ''}</div>${a.notes ? `<p class="desc">${esc(a.notes)}</p>` : ''}</div><div class="cb2"><span>${ic('Calendar01')}${a.appliedAt ? 'Envoyée ' + fmtDate(a.appliedAt, { day: 'numeric', month: 'short' }) : 'Créée ' + fmtDate(a.createdAt, { day: 'numeric', month: 'short' })}</span>${a.interviewAt ? `<span style="color:#a78bfa">${ic('CalendarUser')}${fmtDate(a.interviewAt, { day: 'numeric', month: 'short' })}</span>` : a.followUpAt ? `<span style="${late ? 'color:var(--warn)' : ''}">${ic('AlarmClock')}${fmtDate(a.followUpAt, { day: 'numeric', month: 'short' })}</span>` : ''}</div></div>`;
}
function manualApp(status) {
  const p = openPanel({ title: 'Nouvelle candidature', body: `<form id="ma" class="stack"><div class="fld"><label for="ma-t">Poste</label><input class="inp" id="ma-t" name="title" required maxlength="200"></div><div class="fld"><label for="ma-c">Entreprise</label><input class="inp" id="ma-c" name="company" maxlength="140"></div><div class="fld"><label for="ma-l">Lieu</label><input class="inp" id="ma-l" name="location" maxlength="140"></div><div class="fld"><label for="ma-u">Lien de l’annonce</label><input class="inp" id="ma-u" name="url" type="url" placeholder="https://"></div></form>`, foot: `<button class="btn b-out z-def" data-close>Annuler</button><button class="btn b-def z-def" form="ma">Créer</button>` });
  p.querySelector('.shf [data-close]').addEventListener('click', closePanel);
  $('#ma', p).addEventListener('submit', e => { e.preventDefault(); const f = e.target; const a = actions.addApplication(null, { title: f.title.value.trim(), company: f.company.value.trim(), location: f.location.value.trim(), url: f.url.value.trim(), status }); closePanel(); renderNav(); setTimeout(() => appEditor(a.id), 320); });
}
const toLocalInput = (iso, withTime) => { if (!iso) return ''; const d = new Date(iso); const z = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}` + (withTime ? `T${z(d.getHours())}:${z(d.getMinutes())}` : ''); };
const fromLocalInput = v => v ? new Date(v).toISOString() : null;
function appEditor(id, after) {
  const a = S().applications.find(x => x.id === id); if (!a) return;
  const sts = S().settings.statuses;
  const p = openPanel({
    title: esc(a.job.title), onClose: () => { if (parseHash().page === 'candidatures') { const d = PAGES.candidatures._draw; d ? d() : route(); } else if (parseHash().page === 'calendrier') route(); after && after(); },
    body: `<div class="note">${esc(a.job.company || '')}${a.job.location ? ' · ' + esc(a.job.location) : ''} · ${esc(a.job.source || '')}${a.job.url ? ` · <a class="lnk" href="${esc(a.job.url)}" target="_blank" rel="noopener noreferrer">annonce</a>` : ''}${a.jobId ? ` · <a class="lnk" href="#/offre/${encodeURIComponent(a.jobId)}">fiche</a>` : ''}</div>
    <form id="ae" class="stack">
      <div class="fld"><label for="ae-s">Statut</label><select class="inp" id="ae-s" name="status">${sts.map(s => `<option value="${s.id}" ${a.status === s.id ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}</select></div>
      <div class="frow c2"><div class="fld"><label for="ae-a">Date d’envoi</label><input class="inp" type="date" id="ae-a" name="appliedAt" value="${toLocalInput(a.appliedAt)}"></div><div class="fld"><label for="ae-f">Relance prévue</label><input class="inp" type="date" id="ae-f" name="followUpAt" value="${toLocalInput(a.followUpAt)}"></div></div>
      <div class="fld"><label for="ae-i">Entretien</label><input class="inp" type="datetime-local" id="ae-i" name="interviewAt" value="${toLocalInput(a.interviewAt, true)}"></div>
      <div class="frow c2"><div class="fld"><label for="ae-c">Contact</label><input class="inp" id="ae-c" name="contact" value="${esc(a.contact || '')}" placeholder="Nom, e-mail, téléphone" maxlength="200"></div>
      <div class="fld"><label for="ae-v">CV envoyé</label><select class="inp" id="ae-v" name="cvId"><option value="">—</option>${S().cvs.map(c => `<option value="${c.id}" ${a.cvId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div></div>
      <div class="fld"><label for="ae-n">Notes</label><textarea class="inp" id="ae-n" name="notes" rows="5" maxlength="5000">${esc(a.notes || '')}</textarea></div>
    </form>
    <div class="fld"><span class="lb">Historique</span><div class="tl">${(a.history || []).map(h => { const st = sts.find(s => s.id === h.status); return `<div><i style="background:${st ? st.color : '#888'}"></i>${esc(st ? st.label : h.status)} <span class="mu">· ${fmtDate(h.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></div>`; }).join('')}</div></div>`,
    foot: `<button class="btn b-gh z-def danger" id="ae-del">${ic('DeleteThrow', 's4')}Supprimer</button><span class="sp"></span><button class="btn b-def z-def" form="ae">Enregistrer</button>`
  });
  $('#ae', p).addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    actions.updateApplication(a.id, { status: f.status.value, appliedAt: fromLocalInput(f.appliedAt.value), followUpAt: fromLocalInput(f.followUpAt.value), interviewAt: fromLocalInput(f.interviewAt.value), contact: f.contact.value.trim(), cvId: f.cvId.value || null, notes: f.notes.value });
    toast('ok', 'Candidature enregistrée', a.job.title); closePanel(); renderNav();
  });
  $('#ae-del', p).addEventListener('click', () => {
    const backup = S().applications; actions.removeApplication(a.id); closePanel(); renderNav();
    toast('ok', 'Candidature supprimée', a.job.title, 'Annuler', () => { store.set('applications', backup); route(); });
  });
}

/* =====================================================================
   PAGE 8 — Calendrier des entretiens (AK reui-calendar) + export .ics
   ===================================================================== */
let calView = new Date(); calView.setDate(1); let calSel = new Date();
PAGES.calendrier = async el => {
  const events = () => S().applications.flatMap(a => [
    a.interviewAt ? { at: a.interviewAt, type: 'itw', label: 'Entretien · ' + (a.job.company || a.job.title), a } : null,
    a.followUpAt && !['accepted', 'rejected'].includes(a.status) ? { at: a.followUpAt, type: 'fu', label: 'Relance · ' + (a.job.company || a.job.title), a } : null
  ].filter(Boolean)).sort((x, y) => new Date(x.at) - new Date(y.at));
  const draw = () => {
    const evs = events(), day = evs.filter(e => new Date(e.at).toDateString() === calSel.toDateString());
    const next = evs.filter(e => new Date(e.at) >= new Date(new Date().toDateString())).slice(0, 8);
    el.innerHTML = `<div class="page">${pageHead('Calendrier des entretiens', 'Entretiens et relances issus de vos candidatures. Exportez-les vers votre agenda (Google, Outlook, Apple) au format .ics.', `<button class="btn b-out z-sm" id="cal-ics" ${evs.length ? '' : 'disabled'}>${ic('FileDownload', 's4')}Exporter (.ics)</button><button class="btn b-def z-sm" id="cal-add">${ic('plus', 's4')}Planifier un entretien</button>`)}
      <div class="g2" style="grid-template-columns:minmax(0,1.7fr) minmax(0,1fr);align-items:start">
        <div class="cd"><div class="bd"><!-- AK Design : reui-calendar --><div class="cn-calendar agenda" id="cal"></div></div></div>
        <div class="stack">
          <div class="cd"><div class="cdh"><h3>${calSel.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</h3></div><div class="list">${day.length ? day.map(evRow).join('') : empty('Calendar03', 'Rien de prévu ce jour-là.')}</div></div>
          <div class="cd"><div class="cdh"><h3>À venir</h3></div><div class="list">${next.length ? next.map(evRow).join('') : empty('CalendarCheck', 'Aucun entretien ni relance à venir.')}</div></div>
        </div></div></div>`;
    hyd(el);
    agenda($('#cal', el), { view: calView, selected: calSel, events: evs, onSelect: d => { calSel = d; draw(); }, onNav: n => { calView = new Date(calView.getFullYear(), calView.getMonth() + n, 1); draw(); } });
    $('#cal-ics', el).addEventListener('click', () => downloadICS(evs));
    $('#cal-add', el).addEventListener('click', () => {
      const open = S().applications.filter(a => !['accepted', 'rejected'].includes(a.status));
      if (!open.length) { toast('info', 'Aucune candidature', 'Créez d’abord une candidature.'); return; }
      const p = openPanel({ title: 'Planifier un entretien', body: `<form id="pi" class="stack"><div class="fld"><label for="pi-a">Candidature</label><select class="inp" id="pi-a" name="a">${open.map(a => `<option value="${a.id}">${esc(a.job.title)} — ${esc(a.job.company || '')}</option>`).join('')}</select></div><div class="fld"><label for="pi-d">Date et heure</label><input class="inp" type="datetime-local" id="pi-d" name="d" required value="${toLocalInput(new Date(calSel.getFullYear(), calSel.getMonth(), calSel.getDate(), 10).toISOString(), true)}"></div></form>`, foot: `<button class="btn b-def z-def" form="pi">Planifier</button>` });
      $('#pi', p).addEventListener('submit', e => { e.preventDefault(); const f = e.target; actions.updateApplication(f.a.value, { interviewAt: fromLocalInput(f.d.value), status: 'interview' }); toast('ok', 'Entretien planifié', ''); closePanel(); draw(); });
    });
    $$('[data-ev]', el).forEach(b => b.addEventListener('click', () => appEditor(b.dataset.ev)));
  };
  draw();
};
function evRow(e) { return `<button class="li" data-ev="${e.a.id}">${ic(e.type === 'itw' ? 'CalendarUser' : 'AlarmClock', 's4', e.type === 'itw' ? 'color:#a78bfa' : 'color:var(--warn)')}<div class="grow"><div class="t">${esc(e.label)}</div><div class="s">${esc(e.a.job.title)} · ${fmtDate(e.at, { weekday: 'short', day: 'numeric', month: 'short', hour: e.type === 'itw' ? '2-digit' : undefined, minute: e.type === 'itw' ? '2-digit' : undefined })}</div></div></button>`; }
function downloadICS(evs) {
  const z = n => String(n).padStart(2, '0');
  const dt = d => `${d.getUTCFullYear()}${z(d.getUTCMonth() + 1)}${z(d.getUTCDate())}T${z(d.getUTCHours())}${z(d.getUTCMinutes())}00Z`;
  const escI = s => String(s || '').replace(/([,;\\])/g, '\\$1').replace(/\n/g, '\\n');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//JobHub//FR', 'CALSCALE:GREGORIAN'];
  evs.forEach((e, i) => { const s = new Date(e.at), en = new Date(s.getTime() + (e.type === 'itw' ? 3600e3 : 1800e3)); lines.push('BEGIN:VEVENT', `UID:${e.a.id}-${e.type}-${i}@jobhub`, `DTSTAMP:${dt(new Date())}`, `DTSTART:${dt(s)}`, `DTEND:${dt(en)}`, `SUMMARY:${escI(e.label)}`, `DESCRIPTION:${escI(e.a.job.title + (e.a.job.url ? '\n' + e.a.job.url : ''))}`, 'END:VEVENT'); });
  lines.push('END:VCALENDAR');
  downloadBlob(new Blob([lines.join('\r\n')], { type: 'text/calendar' }), 'jobhub-agenda.ics');
}
function downloadBlob(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }

/* =====================================================================
   PAGE 9 — Assistant IA
   L'IA passe par le proxy (clé Anthropic côté serveur). Rien n'est envoyé
   sans consentement global + confirmation explicite de chaque envoi.
   Sans IA, des outils locaux déterministes restent disponibles : ils
   n'utilisent que les données réelles de l'annonce et du profil.
   ===================================================================== */
const AI_TASKS = [
  { id: 'letter', label: 'Lettre de motivation', icon: 'AiMail', needJob: true },
  { id: 'interview', label: 'Préparer l’entretien', icon: 'AiUser', needJob: true },
  { id: 'compare', label: 'Comparer des offres', icon: 'AiSearch' },
  { id: 'help', label: 'Aide à la candidature', icon: 'AiIdea' }
];
function aiReady() { const s = S().settings; return { proxy: proxy.enabled, enabled: !!s.aiEnabled, consent: !!s.consent?.ai }; }
async function pickableJobs() {
  const ids = [...new Set([...S().favorites, ...S().applications.map(a => a.jobId).filter(Boolean), ...S().viewed.slice(0, 30).map(v => v.id)])];
  return (await Promise.all(ids.map(id => findJob(id)))).filter(Boolean);
}
async function cvText(cvId) { const cv = S().cvs.find(c => c.id === cvId) || S().cvs.find(c => c.active) || S().cvs[0]; if (!cv) return null; const f = await idb.get('files', cv.id).catch(() => null); return f ? { cv, text: f.text } : null; }
const jobText = j => [`Intitulé : ${j.title}`, j.company ? `Entreprise : ${j.company}` : '', j.location.label ? `Lieu : ${j.location.label}` : '', j.contracts.length ? `Contrat : ${j.contracts.map(c => CONTRACT_LABELS[c]).join(', ')}` : '', j.salary.label ? `Salaire : ${j.salary.label}` : '', `Source : ${j.sourceName} (${j.url})`, '', stripHTML(j.descriptionHtml || j.excerpt)].filter(x => x !== '').join('\n').slice(0, 12000);

/** Confirmation explicite avant tout envoi vers le service IA. */
function confirmSend(summary) {
  return new Promise(resolve => {
    const p = openPanel({ title: 'Confirmer l’envoi à l’assistant IA', body: `<div class="callout warn">${ic('ShieldUser')}<div>Les éléments ci-dessous vont être transmis à <b>votre proxy JobHub</b>, qui les envoie à l’API Claude d’Anthropic pour générer la réponse. Rien d’autre n’est envoyé, et rien n’est conservé par JobHub côté serveur.</div></div><ul class="stack" style="list-style:disc;padding-left:20px;font-size:14px">${summary.map(x => `<li>${x}</li>`).join('')}</ul><p class="note">L’IA a pour consigne stricte de n’utiliser que ces informations et de signaler ce qu’elle ignore. Relisez toujours le résultat.</p>`, foot: `<button class="btn b-out z-def" id="cs-no">Annuler</button><button class="btn b-def z-def" id="cs-yes">${ic('AiSparkles', 's4')}Envoyer</button>`, onClose: () => resolve(false) });
    $('#cs-no', p).addEventListener('click', () => closePanel());
    $('#cs-yes', p).addEventListener('click', () => { const r = resolve; resolve = () => {}; r(true); closePanel(); });
  });
}

PAGES.assistant = async (el, ctx) => {
  const jobs = await pickableJobs(); remember(jobs);
  let task = ctx.params.get('t') || 'letter';
  const preJob = ctx.params.get('job');
  const st = aiReady(), ok = st.proxy && st.enabled && st.consent;
  el.innerHTML = `<div class="page">${pageHead('Assistant IA', 'Lettres, préparation d’entretien, comparaison d’offres et conseils, à partir de vos annonces et de votre CV — sans jamais inventer d’informations sur les entreprises.')}
    <div class="callout ${ok ? 'ok' : 'warn'}">${ic(ok ? 'CircleCheck' : 'AlertCircle')}<div>${ok ? '<b>IA connectée</b> via votre proxy. Chaque envoi vous est présenté avant transmission.' : `<b>IA non active.</b> ${!st.proxy ? 'Configurez le proxy JobHub avec une clé Anthropic. ' : ''}${!st.enabled ? 'Activez l’assistant dans les paramètres. ' : ''}${!st.consent ? 'Donnez votre consentement au traitement IA. ' : ''}Les outils locaux ci-dessous fonctionnent sans IA. <a class="lnk" href="#/parametres?s=ai">Paramètres IA</a>`}</div></div>
    <div class="ak-tab" id="ai-tabs">${tabsHTML('ai', AI_TASKS, task)}</div>
    <div id="ai-body"></div></div>`;
  hyd(el);
  const body = $('#ai-body', el);
  const jobOpts = sel => jobs.length ? jobs.map(j => `<option value="${esc(j.id)}" ${sel === j.id ? 'selected' : ''}>${esc(j.title)}${j.company ? ' — ' + esc(j.company) : ''}</option>`).join('') : '<option value="">Aucune offre (ajoutez des favoris)</option>';
  const cvOpts = () => S().cvs.length ? S().cvs.map(c => `<option value="${c.id}" ${c.active ? 'selected' : ''}>${esc(c.name)}</option>`).join('') : '<option value="">Aucun CV importé</option>';
  function drawTask() {
    const t = AI_TASKS.find(x => x.id === task);
    if (task === 'compare') {
      body.innerHTML = `<div class="cd"><div class="cdh"><h3>Comparer des offres</h3><span class="mu">2 à 4 offres</span></div><div class="bd stack">
        <div class="chk" id="cmp-sel">${jobs.length ? jobs.map(j => `<label><input type="checkbox" value="${esc(j.id)}" ${S().favorites.includes(j.id) && S().favorites.indexOf(j.id) < 3 ? 'checked' : ''}>${esc(j.title.slice(0, 40))}${j.company ? ' · ' + esc(j.company.slice(0, 20)) : ''}</label>`).join('') : '<span class="note">Ajoutez des offres en favori pour les comparer.</span>'}</div>
        <div class="hstack"><button class="btn b-out z-def" id="cmp-local">${ic('LayoutGrid', 's4')}Tableau comparatif</button><button class="btn b-def z-def" id="cmp-ai" ${ok ? '' : 'disabled'}>${ic('AiSparkles', 's4')}Analyse IA</button></div>
        <div id="cmp-out"></div></div></div>`;
      const sel = () => $$('#cmp-sel input:checked', body).map(i => jobIndex.get(i.value)).filter(Boolean).slice(0, 4);
      $('#cmp-local', body).addEventListener('click', () => {
        const js = sel(); if (js.length < 2) { toast('info', 'Sélection', 'Choisissez au moins 2 offres.'); return; }
        const cv = activeCVSkills();
        const rows = [['Entreprise', j => esc(j.company || '—')], ['Lieu', j => esc(j.location.label || '—')], ['Contrat', j => j.contracts.map(c => CONTRACT_LABELS[c]).join(', ') || '—'], ['Mode', j => j.remote ? REMOTE_LABELS[j.remote] : '—'], ['Salaire', j => esc(j.salary.label || 'Non communiqué')], ['Niveau', j => j.experience.level ? LEVEL_LABELS[j.experience.level] : '—'], ['Publiée', j => j.publishedAt ? relTime(j.publishedAt) : '—'], ['Validité', j => STATUS_LABELS[jobStatus(j)]], ['Source', j => sourcesLabel(j)]];
        if (cv) rows.push(['Correspondance CV', j => { const m = matchJob(j, cv, S().profile); return m.required.length ? m.score + ' %' : 'n/d'; }], ['Compétences manquantes', j => { const m = matchJob(j, cv, S().profile); return esc(m.missing.slice(0, 6).join(', ') || '—'); }]);
        $('#cmp-out', body).innerHTML = `<div class="tbl"><div class="tw"><table><thead><tr><th></th>${js.map(j => `<th class="wrap" style="white-space:normal;min-width:180px"><a class="lnk" href="#/offre/${encodeURIComponent(j.id)}">${esc(j.title)}</a></th>`).join('')}</tr></thead><tbody>${rows.map(([l, f]) => `<tr><td class="mu">${l}</td>${js.map(j => `<td class="wrap">${f(j)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></div><p class="note" style="margin-top:8px">Tableau construit uniquement à partir des données fournies par les sources.</p>`;
      });
      $('#cmp-ai', body).addEventListener('click', async () => {
        const js = sel(); if (js.length < 2) { toast('info', 'Sélection', 'Choisissez au moins 2 offres.'); return; }
        const cv = await cvText(); const withCV = cv && $('#ai-withcv', body)?.checked !== false;
        if (!await confirmSend([...js.map(j => `Annonce « ${esc(j.title)} » (${esc(j.sourceName)})`), withCV ? `Texte de votre CV « ${esc(cv.cv.name)} »` : 'Aucun CV', 'Vos préférences de profil (contrats, mode de travail, salaire minimum)'])) return;
        runAI('compare', { jobs: js.map(jobText), cv: withCV ? cv.text.slice(0, 15000) : null, profile: profilePayload() }, $('#cmp-out', body));
      });
      return;
    }
    body.innerHTML = `<div class="cd"><div class="cdh"><h3>${t.label}</h3></div><div class="bd stack">
      <div class="frow c2">${task !== 'help' || jobs.length ? `<div class="fld"><label for="ai-j">Offre</label><select class="inp" id="ai-j">${task === 'help' ? '<option value="">— Aucune offre précise —</option>' : ''}${jobOpts(preJob)}</select></div>` : ''}
      <div class="fld"><label for="ai-c">CV</label><select class="inp" id="ai-c">${cvOpts()}</select></div></div>
      ${task === 'help' ? `<div class="fld"><label for="ai-q">Votre question</label><textarea class="inp" id="ai-q" rows="3" maxlength="2000" placeholder="ex. Comment valoriser une reconversion dans ma candidature ?"></textarea></div>` : ''}
      ${task === 'letter' ? `<div class="frow c2"><div class="fld"><label for="ai-tone">Ton</label><select class="inp" id="ai-tone"><option>Professionnel</option><option>Chaleureux</option><option>Concis</option><option>Dynamique</option></select></div><div class="fld"><label for="ai-len">Longueur</label><select class="inp" id="ai-len"><option value="court">Courte (≈ 180 mots)</option><option value="moyen" selected>Moyenne (≈ 280 mots)</option><option value="long">Longue (≈ 400 mots)</option></select></div></div>` : ''}
      <div class="hstack">${task !== 'help' ? `<button class="btn b-out z-def" id="ai-local">${ic('NotebookPen', 's4')}${task === 'letter' ? 'Modèle local (sans IA)' : 'Fiche de préparation (sans IA)'}</button>` : ''}<button class="btn b-def z-def" id="ai-go" ${ok ? '' : 'disabled'}>${ic('AiSparkles', 's4')}Générer avec l’IA</button></div>
      <div id="ai-out"></div></div></div>`;
    hyd(body);
    const getJob = () => { const v = $('#ai-j', body)?.value; return v ? jobIndex.get(v) : null; };
    const loc = $('#ai-local', body);
    loc && loc.addEventListener('click', async () => {
      const j = getJob(); if (!j) { toast('info', 'Offre requise', 'Sélectionnez une offre.'); return; }
      const out = $('#ai-out', body);
      out.innerHTML = task === 'letter' ? localLetter(j) : localInterview(j);
      hyd(out); bindCopy(out);
    });
    $('#ai-go', body).addEventListener('click', async () => {
      const j = getJob(); if (t.needJob && !j) { toast('info', 'Offre requise', 'Sélectionnez une offre.'); return; }
      const cv = await cvText($('#ai-c', body).value);
      const q = $('#ai-q', body)?.value.trim();
      if (task === 'help' && !q) { toast('info', 'Question requise', 'Écrivez votre question.'); return; }
      if (!await confirmSend([j ? `Annonce « ${esc(j.title)} » (${esc(j.sourceName)})` : null, cv ? `Texte de votre CV « ${esc(cv.cv.name)} »` : 'Aucun CV', 'Vos préférences de profil', q ? 'Votre question' : null].filter(Boolean))) return;
      runAI(task, { job: j ? jobText(j) : null, cv: cv ? cv.text.slice(0, 15000) : null, profile: profilePayload(), question: q || null, tone: $('#ai-tone', body)?.value, length: $('#ai-len', body)?.value }, $('#ai-out', body));
    });
  }
  initTabs($('#ai-tabs', el), id => { task = id; drawTask(); });
  drawTask();
};
function profilePayload() { const p = S().profile; return { targetJobs: p.targetJobs, contracts: p.contracts, remote: p.remote, salaryMin: p.salaryMin, languages: p.languages, summary: p.summary }; }
async function runAI(task, payload, out) {
  out.innerHTML = skeletons(1);
  try {
    const r = await proxy.ai(task, payload);
    out.innerHTML = `<div class="cd" style="margin-top:4px"><div class="cdh"><h3>Résultat</h3><div class="hstack"><span class="mu">${esc(r.model || 'Claude')}</span><button class="btn b-out z-sm" data-copy>${ic('Copy', 's35')}Copier</button></div></div><div class="bd"><div class="ai-out" data-text></div><p class="note" style="margin-top:12px">Texte généré par IA à partir des seules informations transmises. Vérifiez chaque affirmation avant de l’utiliser.</p></div></div>`;
    $('[data-text]', out).textContent = r.text || '';
    hyd(out); bindCopy(out);
  } catch (e) { out.innerHTML = `<div class="callout err">${ic('AlertCircle')}<div><b>L’assistant n’a pas pu répondre.</b><br>${esc(e.message)}</div></div>`; hyd(out); }
}
function bindCopy(root) { const b = $('[data-copy]', root); b && b.addEventListener('click', async () => { try { await navigator.clipboard.writeText($('[data-text]', root).innerText); toast('ok', 'Copié', 'Le texte est dans le presse-papiers.'); } catch (e) { toast('err', 'Copie impossible', e.message); } }); }
/** Modèle de lettre local : uniquement des données réelles + des repères [à compléter]. */
function letterText(j) {
  const p = S().profile, cvS = activeCVSkills() || [], m = matchJob(j, cvS, p);
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ') || '[Prénom Nom]';
  const skills = m.matched.slice(0, 4);
  const txt = `${name}
${p.email || '[e-mail]'}${p.phone ? ' · ' + p.phone : ''}

${j.company ? j.company : '[Entreprise]'}
${j.location.label || ''}

Objet : candidature au poste de ${j.title}${j.contracts.length ? ' (' + j.contracts.map(c => CONTRACT_LABELS[c]).join(', ') + ')' : ''}

Madame, Monsieur,

Votre offre « ${j.title} »${j.publishedAt ? ', publiée le ' + fmtDate(j.publishedAt, { day: 'numeric', month: 'long' }) : ''} sur ${j.sourceName}, a retenu toute mon attention. [Expliquez en une phrase ce qui vous attire dans ce poste ou cette entreprise — information à vérifier sur leur site.]

${skills.length ? `L’annonce mentionne notamment ${skills.join(', ')} : ce sont des compétences que je mets en œuvre [précisez le contexte : poste, projet, résultat chiffré].` : '[Citez deux ou trois compétences demandées dans l’annonce et illustrez-les par une expérience concrète.]'}${m.missing.length ? `\n\n[Points demandés à aborder avec honnêteté : ${m.missing.slice(0, 4).join(', ')} — indiquez votre niveau réel ou votre plan de montée en compétence.]` : ''}

${p.summary ? p.summary + '\n\n' : ''}Je serais heureux·se d’échanger avec vous pour vous présenter ma motivation plus en détail.

Je vous prie d’agréer, Madame, Monsieur, l’expression de mes salutations distinguées.

${name}`;
  return txt;
}
function localLetter(j) {
  const txt = letterText(j);
  return `<div class="cd" style="margin-top:4px"><div class="cdh"><h3>Modèle de lettre</h3><button class="btn b-out z-sm" data-copy>${ic('Copy', 's35')}Copier</button></div><div class="bd"><div class="ai-out" data-text>${esc(txt)}</div><p class="note" style="margin-top:12px">Modèle généré localement à partir de l’annonce et de votre profil. Les passages entre crochets sont à compléter par vous : aucune information n’a été inventée.</p></div></div>`;
}
/** Fiche de préparation locale : compétences réellement détectées + questions classiques d'entretien. */
function localInterview(j) {
  const cvS = activeCVSkills() || [], m = matchJob(j, cvS, S().profile);
  const req = m.required.length ? m.required : extractSkills(j.title + ' ' + stripHTML(j.descriptionHtml || j.excerpt));
  const generic = ['Présentez-vous en deux minutes en reliant votre parcours à ce poste.', 'Pourquoi ce poste et pourquoi cette entreprise ? (renseignez-vous sur son site officiel)', 'Racontez une réussite dont vous êtes fier·e (méthode STAR : situation, tâche, action, résultat).', 'Parlez d’une difficulté rencontrée et de ce que vous en avez appris.', 'Quelles sont vos disponibilités et vos attentes (salaire, rythme, télétravail) ?', 'Quelles questions avez-vous pour nous ?'];
  const txt = `Poste : ${j.title}${j.company ? ' — ' + j.company : ''}\n\nCompétences citées dans l’annonce :\n${req.length ? req.map(s => `• ${s}${cvS.length ? (cvS.includes(s) ? ' — présente dans votre CV : préparez un exemple concret' : ' — absente de votre CV : préparez une réponse honnête') : ''}`).join('\n') : '• Aucune compétence du référentiel détectée : relisez l’annonce complète.'}\n\nQuestions fréquentes à préparer :\n${generic.map(g => '• ' + g).join('\n')}\n\nÀ vérifier avant l’entretien :\n• L’annonce originale : ${j.url}\n• Le site officiel de l’entreprise et ses actualités récentes\n• Le trajet ou les modalités de visioconférence`;
  return `<div class="cd" style="margin-top:4px"><div class="cdh"><h3>Fiche de préparation</h3><button class="btn b-out z-sm" data-copy>${ic('Copy', 's35')}Copier</button></div><div class="bd"><div class="ai-out" data-text>${esc(txt)}</div></div></div>`;
}

/* =====================================================================
   PAGE 10 — Analyse CV (import PDF/DOCX local, versions, compétences)
   ===================================================================== */
PAGES.cv = async el => {
  const draw = async () => {
    const cvs = S().cvs, cur = cvs.find(c => c.active) || cvs[0];
    const favJobs = (await Promise.all(S().favorites.map(id => findJob(id)))).filter(Boolean);
    const file = cur ? await idb.get('files', cur.id).catch(() => null) : null;
    const info = file ? parseCV(file.text) : null;
    const skills = cur ? cur.skills || [] : [];
    const kw = cur ? keywordSuggestions(favJobs, skills) : [];
    const sj = suggestJobs(skills);
    const scores = cur ? favJobs.map(j => ({ j, m: matchJob(j, skills, S().profile) })).filter(x => x.m.required.length).sort((a, b) => b.m.score - a.m.score) : [];
    el.innerHTML = `<div class="page">${pageHead('Analyse CV', 'Votre CV est lu et analysé dans votre navigateur. Il est stocké uniquement sur cet appareil et n’est jamais envoyé sans votre action et votre accord explicites.')}
      <div class="g2" style="align-items:start">
        <div class="stack">
          <!-- AK Design : AlphaKorner/form-dropzone -->
          ${dropzoneHTML('Importer un CV', 'PDF, DOCX ou TXT · 10 Mo max', '.pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain', 'Lecture 100 % locale · plusieurs versions possibles')}
          <div class="cd"><div class="cdh"><h3>Versions</h3><span class="mu">${cvs.length}</span></div><div class="list">${cvs.length ? cvs.map(c => `<div class="li">${ic(c.id === cur?.id ? 'FileCheck' : 'AiFile', 's4', c.id === cur?.id ? 'color:var(--brand)' : '')}<div class="grow"><div class="t">${esc(c.name)}</div><div class="s">${esc(c.fileName)} · ${fmtDate(c.addedAt)} · ${plural(c.words || 0, 'mot')}${c.pages ? ' · ' + plural(c.pages, 'page') : ''}</div></div>${c.id === cur?.id ? pill('Actif', 'b') : `<button class="btn b-out z-sm" data-act-cv="${c.id}">Activer</button>`}<button class="btn b-gh z-ixs" data-ren="${c.id}" aria-label="Renommer">${ic('Pencil', 's4')}</button><button class="btn b-gh z-ixs" data-dl="${c.id}" aria-label="Télécharger l’original">${ic('FileDownload', 's4')}</button><button class="btn b-gh z-ixs" data-del="${c.id}" aria-label="Supprimer">${ic('DeleteThrow', 's4')}</button></div>`).join('') : empty('AiFile', 'Aucun CV importé.')}</div></div>
        </div>
        ${cur && info ? `<div class="stack">
          <div class="cd"><div class="cdh"><h3>Informations détectées</h3><span class="mu">${esc(cur.name)}</span></div><div class="bd"><dl class="kv">
            <dt>Nom</dt><dd>${esc(info.name || '—')}</dd><dt>E-mail</dt><dd>${esc(info.email || '—')}</dd><dt>Téléphone</dt><dd>${esc(info.phone || '—')}</dd>
            <dt>Liens</dt><dd>${info.links.length ? info.links.map(esc).join('<br>') : '—'}</dd>
            <dt>Expérience</dt><dd>${info.experienceYears != null ? info.experienceYears + ' ans (mentionné)' : info.yearSpan ? 'Dates couvrant ' + info.yearSpan + ' ans' : '—'}</dd>
            <dt>Langues</dt><dd>${info.languages.length ? info.languages.map(esc).join(', ') : '—'}</dd>
            <dt>Sections</dt><dd>${info.sections.length ? info.sections.join(', ') : '<span class="mu">Aucune rubrique standard détectée</span>'}</dd>
            <dt>Longueur</dt><dd>${plural(info.wordCount, 'mot')}${info.wordCount > 900 ? ' <span class="mu">(long : visez 1 à 2 pages)</span>' : ''}</dd>
          </dl><div class="hstack" style="margin-top:12px"><button class="btn b-out z-sm" id="cv-prof">${ic('UserCircle', 's35')}Compléter mon profil avec ces informations</button><button class="btn b-out z-sm" id="cv-raw">${ic('Eye', 's35')}Voir le texte extrait</button></div></div></div>
          <!-- AK Design : AlphaKorner/form-tags-input -->
          <div id="cv-tags">${tagsHTML('Compétences (modifiables)', 'Détectées automatiquement avec le référentiel local. Ajoutez ou retirez librement.')}</div>
        </div>` : '<div class="cd">' + empty('AiSearch', 'Importez un CV pour voir l’analyse : compétences, métiers correspondants, mots-clés manquants et score par offre.') + '</div>'}
      </div>
      ${cur ? `<div class="g2" style="align-items:start">
        <div class="cd"><div class="cdh"><h3>Métiers correspondant à vos compétences</h3></div><div class="list">${sj.length ? sj.map(x => `<div class="li">${ic('Briefcase01', 's4 mu')}<div class="grow"><div class="t">${esc(x.job)}</div><div class="s">${x.hit.map(esc).join(', ')}</div></div><a class="btn b-out z-sm" href="#/${searchURL({ ...EMPTY_QUERY, ...lastWhere(), q: x.job })}">Chercher</a></div>`).join('') : empty('Briefcase01', 'Pas assez de compétences reconnues pour proposer des métiers.')}</div></div>
        <div class="cd"><div class="cdh"><h3>Mots-clés demandés absents du CV</h3><span class="mu">d’après ${plural(favJobs.length, 'favori')}</span></div><div class="bd">${kw.length ? `<div class="skill-list">${kw.map(k => pill(`${esc(k.skill)} · ${k.n}`, 'warn')).join('')}</div><p class="note" style="margin-top:10px">N’ajoutez à votre CV que les compétences que vous maîtrisez réellement.</p>` : `<p class="note">${favJobs.length ? 'Votre CV couvre les compétences détectées dans vos favoris.' : 'Ajoutez des offres en favori pour comparer.'}</p>`}</div></div>
      </div>
      <div class="cd"><div class="cdh"><h3>Score CV ↔ offres favorites</h3><span class="mu">calcul local et explicable</span></div><div class="list">${scores.length ? scores.map(({ j, m }) => `<a class="li" href="#/offre/${encodeURIComponent(j.id)}"><div class="score-ring" style="--p:${m.score};width:44px;height:44px"><b style="font-size:12px">${m.score}</b></div><div class="grow"><div class="t">${esc(j.title)}</div><div class="s">${m.matched.length}/${m.required.length} compétences · manque : ${esc(m.missing.slice(0, 5).join(', ') || 'rien')}</div></div>${ic('chevron-right', 's35 mu')}</a>`).join('') : empty('HeartAdd', 'Aucune offre favorite avec des compétences reconnues.')}</div></div>
      <div class="cd"><div class="cdh"><h3>Analyse approfondie par IA</h3></div><div class="bd hstack"><p class="note sp">Relecture complète du CV (structure, clarté, points forts, axes d’amélioration). Le texte du CV est transmis uniquement après votre confirmation.</p><button class="btn b-def z-def" id="cv-ai" ${aiReady().proxy && aiReady().enabled && aiReady().consent ? '' : 'disabled'}>${ic('AiSparkles', 's4')}Analyser avec l’IA</button></div><div class="bd" id="cv-ai-out" style="padding-top:0"></div></div>` : ''}
    </div>`;
    hyd(el);
    initDropzone($('.ak-dz', el), { onFile: importCV });
    if (cur && info) {
      initTags($('#cv-tags .ak-tg', el), { max: 60, sugg: SKILLS.map(s => s.name), values: skills, placeholder: 'Ajouter une compétence…', onChange: v => store.update('cvs', list => list.map(c => c.id === cur.id ? { ...c, skills: v } : c)) });
      $('#cv-raw', el).addEventListener('click', () => openPanel({ title: 'Texte extrait', body: `<pre class="raw">${esc(file.text)}</pre><p class="note">Si le texte est vide ou illisible, le PDF est probablement une image scannée : exportez votre CV en PDF « texte » depuis votre traitement de texte.</p>`, wide: true }));
      $('#cv-prof', el).addEventListener('click', () => { const [fn, ...ln] = (info.name || '').split(' '); store.update('profile', p => ({ ...p, firstName: p.firstName || fn || '', lastName: p.lastName || ln.join(' '), email: p.email || info.email || '', phone: p.phone || info.phone || '', skills: [...new Set([...(p.skills || []), ...skills])], languages: [...new Set([...(p.languages || []), ...info.languages])] })); toast('ok', 'Profil complété', 'Seuls les champs vides ont été remplis.'); });
      const ai = $('#cv-ai', el); ai && ai.addEventListener('click', async () => { if (!await confirmSend([`Texte complet de votre CV « ${esc(cur.name)} » (${plural(info.wordCount, 'mot')})`, 'Vos métiers visés'])) return; runAI('cv_review', { cv: file.text.slice(0, 20000), profile: profilePayload() }, $('#cv-ai-out', el)); });
    }
  };
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.actCv) { store.update('cvs', l => l.map(c => ({ ...c, active: c.id === b.dataset.actCv }))); draw(); }
    else if (b.dataset.ren) { const c = S().cvs.find(x => x.id === b.dataset.ren); const p = openPanel({ title: 'Renommer la version', body: `<form id="rn" class="fld"><label for="rn-n">Nom</label><input class="inp" id="rn-n" name="n" value="${esc(c.name)}" maxlength="80" required></form>`, foot: '<button class="btn b-def z-def" form="rn">Enregistrer</button>' }); $('#rn', p).addEventListener('submit', ev => { ev.preventDefault(); const n = ev.target.n.value.trim(); store.update('cvs', l => l.map(x => x.id === c.id ? { ...x, name: n } : x)); closePanel(); draw(); }); }
    else if (b.dataset.dl) { const f = await idb.get('files', b.dataset.dl); const c = S().cvs.find(x => x.id === b.dataset.dl); if (f?.blob) downloadBlob(f.blob, c.fileName); }
    else if (b.dataset.del) { const id = b.dataset.del; await idb.del('files', id).catch(() => {}); store.update('cvs', l => { const n = l.filter(x => x.id !== id); if (n.length && !n.some(x => x.active)) n[0].active = true; return n; }); toast('ok', 'CV supprimé', 'Le fichier a été effacé de cet appareil.'); draw(); }
  });
  async function importCV(f, progress) {
    progress(15, 'Lecture…');
    const r = await readCVFile(f);
    progress(70, 'Analyse…');
    if (!r.text || r.text.length < 40) throw new Error('Texte illisible (PDF scanné ?)');
    const info = parseCV(r.text);
    const id = uid('cv');
    await idb.set('files', id, { blob: f, text: r.text });
    const n = S().cvs.length + 1;
    store.update('cvs', l => [{ id, name: `CV ${n}${info.name ? ' — ' + info.name : ''}`, fileName: f.name, size: f.size, kind: r.kind, pages: r.pages, words: info.wordCount, skills: info.skills, addedAt: nowISO(), active: true }, ...l.map(c => ({ ...c, active: false }))]);
    setTimeout(draw, 400);
    return { label: plural(info.skills.length, 'compétence') + ' détectée(s)' };
  }
  await draw();
};

/* =====================================================================
   PAGE — Candidature express (mode catégories)
   L'utilisateur choisit des catégories de métiers et un lieu. Chaque
   catégorie devient une alerte (vérifiée à l'ouverture puis périodiquement).
   Pour chaque offre correspondante, JobHub prépare la lettre (modèle local
   ou IA après accord), l'e-mail et le CV ; l'utilisateur valide l'envoi.
   Aucun envoi automatique : les plateformes n'offrent pas d'API de
   candidature et leurs CGU interdisent les candidatures par robot.
   ===================================================================== */
const CATEGORY_PRESETS = ['Commerce', 'Vendeur', 'Responsable de magasin', 'Responsable', 'Formateur', 'Commercial', 'Manager', 'Conseiller de vente', 'Chef de rayon', 'Assistant de direction', 'Administratif', 'Logistique', 'Accueil', 'Restauration', 'Ressources humaines', 'Comptable', 'Marketing', 'Développeur'];
const catId = c => 'cat:' + fold(c).replace(/\s+/g, '-');
function syncCategoryAlerts() {
  const x = S().express, keep = new Set(x.categories.map(catId));
  const others = S().savedSearches.filter(a => !a.id.startsWith('cat:'));
  const cats = x.categories.map(c => {
    const old = S().savedSearches.find(a => a.id === catId(c));
    const query = normalizeQuery({ q: c, where: x.where, radius: x.radius, sort: 'date' });
    return old ? { ...old, query, name: 'Catégorie · ' + c } : { id: catId(c), name: 'Catégorie · ' + c, query, criteria: {}, active: true, createdAt: nowISO(), lastRunAt: null, seen: null, newCount: 0, category: true };
  });
  store.set('savedSearches', [...cats, ...others.filter(a => !keep.has(a.id))]);
}
function findEmail(j) {
  const txt = [j.descriptionText, stripHTMLLocal(j.descriptionHtml), j.excerpt].filter(Boolean).join(' ');
  const m = txt.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return m && !/noreply|no-reply|example\./i.test(m[0]) ? m[0] : '';
}
function stripHTMLLocal(h) { if (!h) return ''; const d = document.createElement('div'); d.innerHTML = h; return d.textContent || ''; }
const XP = { jobs: [], cats: {}, running: false, at: null };
async function expressScan() {
  const x = S().express; if (!x.categories.length) return [];
  XP.running = true;
  const all = [];
  const base = normalizeQuery({ q: '', where: x.where, radius: x.radius, sort: 'date' });
  await searchAll(base, { onJobs: jobs => all.push(...jobs) });
  const { jobs } = applyFilters(dedupe(all), base);
  const applied = new Set(S().applications.map(a => a.jobId)), skipped = new Set(x.skipped), done = new Set(x.done);
  const out = [];
  for (const j of jobs) {
    if (applied.has(j.id) || skipped.has(j.id) || done.has(j.id)) continue;
    const cats = x.categories.filter(c => textMatches(j, c));
    if (cats.length) { XP.cats[j.id] = cats; out.push(j); }
  }
  remember(out);
  XP.jobs = out; XP.running = false; XP.at = nowISO();
  store.set('express', { ...S().express, pending: out.length });
  renderNav();
  return out;
}
async function expressPrepare(j, onDone) {
  const txt = letterText(j), email = findEmail(j), p = S().profile;
  const cv = S().cvs.find(c => c.active) || S().cvs[0];
  const name = [p.firstName, p.lastName].filter(Boolean).join(' ');
  const subject = `Candidature – ${j.title}${name ? ' – ' + name : ''}`;
  const mailBody = `Madame, Monsieur,\n\nJe vous adresse ma candidature au poste de ${j.title}${j.company ? ' chez ' + j.company : ''}, vu sur ${j.sourceName}.\n\nVous trouverez ci-joint mon CV et ma lettre de motivation.\n\nJe reste à votre disposition pour un entretien.\n\nCordialement,\n${name || '[Prénom Nom]'}${p.phone ? '\n' + p.phone : ''}`;
  const apply = j.applyUrl || j.url;
  const ai = aiReady(), aiOk = ai.proxy && ai.enabled && ai.consent;
  const panel = openPanel({
    title: 'Candidature express', wide: true,
    body: `<div class="stack">
      <div class="callout">${ic('InformationCircle')}<div><b>${esc(j.title)}</b>${j.company ? ' · ' + esc(j.company) : ''}${j.location.label ? ' · ' + esc(j.location.label) : ''}<br><span class="mu">${sourcesLabel(j)} · catégories : ${esc((XP.cats[j.id] || []).join(', '))}</span></div></div>
      <ol class="xp-steps">
        <li><b>Votre CV</b> ${cv ? `<span class="mu">${esc(cv.fileName)}</span> <button class="btn b-out z-sm" id="xp-cv">${ic('FileDownload', 's35')}Télécharger</button>` : `<a class="btn b-out z-sm" href="#/cv">Importer un CV</a>`}</li>
        <li><b>La lettre</b> <button class="btn b-out z-sm" id="xp-cp">${ic('Copy', 's35')}Copier</button> <button class="btn b-out z-sm" id="xp-dl">${ic('FileDownload', 's35')}.txt</button>${aiOk ? ` <button class="btn b-out z-sm" id="xp-ai">${ic('AiSparkles', 's35')}Rédiger avec l’IA</button>` : ''}</li>
        <li><b>L’envoi</b> ${email ? `e-mail trouvé dans l’annonce : <b>${esc(email)}</b>` : 'pas d’adresse dans l’annonce : candidature sur le site de l’offre'}</li>
      </ol>
      <div class="fld"><label for="xp-l">Lettre (modifiable — complétez les passages entre crochets)</label><textarea class="inp" id="xp-l" rows="14">${esc(txt)}</textarea></div>
      <div id="xp-ai-out"></div>
      ${email ? `<div class="fld"><label for="xp-m">E-mail</label><textarea class="inp" id="xp-m" rows="8">${esc(mailBody)}</textarea><span class="hint">Un lien e-mail ne peut pas joindre de fichier : ajoutez le CV et la lettre téléchargés.</span></div>` : ''}
    </div>`,
    foot: `<button class="btn b-gh z-def" id="xp-skip">Passer cette offre</button><span class="sp"></span>${email ? `<a class="btn b-out z-def" id="xp-mail" href="#">${ic('AiMail', 's4')}Ouvrir l’e-mail prêt</a>` : ''}<a class="btn b-out z-def" href="${esc(apply)}" target="_blank" rel="noopener">${ic('ExternalLink', 's4')}Postuler sur le site</a><button class="btn b-def z-def" id="xp-sent">${ic('CircleCheck', 's4')}J’ai envoyé</button>`
  });
  const letter = () => $('#xp-l', panel).value;
  const cvBtn = $('#xp-cv', panel); cvBtn && cvBtn.addEventListener('click', async () => { const f = await idb.get('files', cv.id).catch(() => null); if (f?.blob) downloadBlob(f.blob, cv.fileName); else toast('err', 'CV introuvable', 'Réimportez-le dans Analyse CV.'); });
  $('#xp-cp', panel).addEventListener('click', async () => { try { await navigator.clipboard.writeText(letter()); toast('ok', 'Lettre copiée', ''); } catch (e) { toast('err', 'Copie impossible', e.message); } });
  $('#xp-dl', panel).addEventListener('click', () => downloadBlob(new Blob([letter()], { type: 'text/plain;charset=utf-8' }), `lettre-${fold(j.company || j.title).replace(/\s+/g, '-').slice(0, 40)}.txt`));
  const mail = $('#xp-mail', panel); mail && mail.addEventListener('click', e => { e.preventDefault(); location.href = `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent($('#xp-m', panel).value)}`; });
  const aiB = $('#xp-ai', panel); aiB && aiB.addEventListener('click', async () => {
    const c = await cvText(); if (!await confirmSend([`Annonce « ${esc(j.title)} » (${esc(j.sourceName)})`, c ? `Texte de votre CV « ${esc(c.cv.name)} »` : 'Aucun CV', 'Vos préférences de profil'])) return;
    const out = $('#xp-ai-out', panel); out.innerHTML = skeletons(1);
    try { const r = await proxy.ai('letter', { job: jobText(j), cv: c ? c.text.slice(0, 15000) : null, profile: profilePayload(), tone: 'Professionnel', length: 'moyen' }); $('#xp-l', panel).value = r.text || letter(); out.innerHTML = `<p class="note">Lettre rédigée par IA à partir de l’annonce et de votre CV : relisez-la avant l’envoi.</p>`; }
    catch (e) { out.innerHTML = `<div class="callout err">${ic('AlertCircle')}<div>${esc(e.message)}</div></div>`; }
    hyd(out);
  });
  $('#xp-skip', panel).addEventListener('click', () => { store.set('express', { ...S().express, skipped: [j.id, ...S().express.skipped].slice(0, 3000) }); closePanel(); onDone('skip'); });
  $('#xp-sent', panel).addEventListener('click', () => {
    const a = actions.addApplication(j, { status: 'sent' });
    actions.updateApplication(a.id, { status: 'sent', cvId: cv?.id || null, contact: email || '', notes: 'Candidature express — lettre envoyée :\n\n' + letter() });
    store.set('express', { ...S().express, done: [j.id, ...S().express.done].slice(0, 3000) });
    closePanel(); toast('ok', 'Candidature enregistrée', 'Statut « Envoyée », relance prévue dans 7 jours.', 'Voir', () => go('candidatures'));
    onDone('sent');
  });
}
PAGES.express = async el => {
  const x = S().express;
  el.innerHTML = `<div class="page">${pageHead('Candidature express', 'Choisissez vos catégories de métiers : JobHub les surveille, vous propose chaque offre correspondante avec la lettre, l’e-mail et votre CV prêts. Vous validez chaque envoi en un clic.')}
    <div class="callout">${ic('ShieldUser')}<div>L’envoi reste validé par vous : aucune plateforme d’emploi n’offre d’API pour postuler, et leurs conditions interdisent les candidatures envoyées par un robot (risque de suspension de compte). Votre CV reste uniquement dans ce navigateur.</div></div>
    <div class="g2" style="align-items:start">
      <div class="cd"><div class="cdh"><h3>Mes catégories</h3><span class="mu">${plural(x.categories.length, 'catégorie')}</span></div><div class="bd stack">
        <div id="xp-tags">${tagsHTML('Catégories surveillées', 'ex. Commerce, Responsable, Formateur — validez avec Entrée')}</div>
        <div class="frow c2"><div class="fld"><label for="xp-w">Lieu</label><input class="inp" id="xp-w" placeholder="Ville, département, France…" value="${esc(x.where?.label || '')}" autocomplete="off"></div>
        <div class="fld"><label for="xp-r">Rayon</label><select class="inp" id="xp-r">${[10, 20, 30, 50, 80, 100].map(v => `<option value="${v}" ${x.radius == v ? 'selected' : ''}>${v} km</option>`).join('')}</select></div></div>
        <div class="hstack"><button class="btn b-def z-def" id="xp-save">${ic('BellRing', 's4')}Enregistrer et surveiller</button><span class="note">Chaque catégorie devient une alerte (notifications à chaque nouvelle offre).</span></div>
      </div></div>
      <div class="cd"><div class="cdh"><h3>Mes envois</h3></div><div class="bd">
        <div class="sts" style="grid-template-columns:repeat(3,minmax(0,1fr))">${[['À traiter', x.pending || 0, 'AiMail'], ['Envoyées', x.done.length, 'CircleCheck'], ['Passées', x.skipped.length, 'EyeOff']].map(c => `<div class="sc"><div class="tp"><span>${c[0]}</span>${ic(c[2], 's4 mu')}</div><div class="bx"><span class="v">${c[1]}</span></div></div>`).join('')}</div>
        <p class="note" style="margin-top:12px">Le profil (nom, e-mail, téléphone) et le CV actif servent à préparer chaque candidature. <a class="lnk" href="#/profil">Profil</a> · <a class="lnk" href="#/cv">CV</a></p>
      </div></div>
    </div>
    <div class="cdh" style="padding:4px 2px"><h3>Offres à traiter</h3><div class="hstack"><span class="mu" id="xp-cnt"></span><button class="btn b-out z-sm" id="xp-scan">${ic('ArrowReloadHorizontal', 's35')}Actualiser</button></div></div>
    <!-- AK Design : AlphaKorner/card-spotlight -->
    <div id="xp-list" class="ak-cspot jobs"></div><div id="xp-more" style="text-align:center"></div></div>`;
  hyd(el);
  let cats = x.categories.slice();
  initTags($('#xp-tags .ak-tg', el), { max: 15, sugg: CATEGORY_PRESETS, values: cats, placeholder: 'Ajouter une catégorie…', onChange: v => { cats = v; } });
  const wIn = $('#xp-w', el); bindWhereAC(wIn); if (x.where) wIn._where = x.where;
  let shown = 20;
  const list = $('#xp-list', el);
  const draw = () => {
    const jobs = XP.jobs;
    $('#xp-cnt', el).textContent = XP.running ? 'Recherche…' : XP.at ? `${plural(jobs.length, 'offre')} · ${relTime(XP.at)}` : '';
    if (XP.running && !jobs.length) { list.innerHTML = skeletons(4); return; }
    if (!S().express.categories.length) { list.innerHTML = `<div class="cd">${empty('AiMail', 'Ajoutez au moins une catégorie puis enregistrez.')}</div>`; $('#xp-more', el).innerHTML = ''; return; }
    if (!jobs.length) { list.innerHTML = `<div class="cd">${empty('JobSearch', 'Aucune nouvelle offre pour vos catégories. Élargissez le rayon ou ajoutez des catégories.', '<a class="btn b-out z-sm" href="#/sources">État des sources</a>')}</div>`; $('#xp-more', el).innerHTML = ''; hyd(list); return; }
    list.innerHTML = jobs.slice(0, shown).map(j => jobCard(j, { match: activeCVSkills(), extra: `<button class="btn b-def z-sm" data-xp="${esc(j.id)}">${ic('AiMail')}Préparer</button><span class="src so-b">${esc((XP.cats[j.id] || []).join(' · '))}</span>` })).join('');
    hyd(list);
    $('#xp-more', el).innerHTML = jobs.length > shown ? `<button class="btn b-out z-def" id="xp-mb">Afficher plus (${jobs.length - shown})</button>` : '';
    const mb = $('#xp-mb', el); mb && mb.addEventListener('click', () => { shown += 20; draw(); });
  };
  const scan = async () => { XP.running = true; draw(); try { await expressScan(); } catch (e) { toast('err', 'Recherche impossible', e.message); } XP.running = false; if (el.isConnected) draw(); };
  bindJobActions(list, () => {});
  list.addEventListener('click', async e => {
    const b = e.target.closest('[data-xp]'); if (!b) return;
    const j = await findJob(b.dataset.xp); if (!j) return;
    expressPrepare(j, () => { XP.jobs = XP.jobs.filter(z => z.id !== j.id); store.set('express', { ...S().express, pending: XP.jobs.length }); renderNav(); draw(); });
  });
  $('#xp-save', el).addEventListener('click', () => {
    const w = whereFromInput(wIn);
    store.set('express', { ...S().express, categories: cats, where: w, radius: +$('#xp-r', el).value });
    syncCategoryAlerts(); renderNav();
    toast('ok', 'Catégories enregistrées', cats.length ? cats.join(', ') : 'Aucune catégorie');
    scan();
  });
  $('#xp-scan', el).addEventListener('click', scan);
  if (XP.at && Date.now() - new Date(XP.at) < 15 * 60e3) draw(); else scan();
};

/* =====================================================================
   PAGE 11 — Alertes (recherches sauvegardées + rappels)
   Moteur : exécuté à l'ouverture puis périodiquement tant que l'app est
   ouverte (une app statique ne peut pas tourner en arrière-plan ; l'envoi
   par e-mail/push est prévu côté serveur, voir README).
   ===================================================================== */
function alertEditor(init = {}) {
  const q = normalizeQuery(init.query || R.query);
  const c = init.criteria || {};
  const p = openPanel({
    title: init.id ? 'Modifier l’alerte' : 'Nouvelle alerte',
    body: `<form id="al" class="stack">
      <div class="fld"><label for="al-n">Nom</label><input class="inp" id="al-n" name="name" required maxlength="80" value="${esc(init.name || describeQuery(q))}"></div>
      <div class="fld"><span class="lb">Recherche surveillée</span><div class="note">${esc(describeQuery(q))} · <a class="lnk" href="#/recherche?s=${encodeQuery(q)}">modifier la recherche</a></div></div>
      <div class="fld"><span class="lb">Critères supplémentaires (facultatifs)</span>
        <div class="frow c2"><div class="fld"><label for="al-c">Entreprise</label><input class="inp" id="al-c" name="company" list="al-cl" value="${esc(c.company || '')}"><datalist id="al-cl">${S().favCompanies.map(x => `<option value="${esc(x.name)}">`).join('')}</datalist></div>
        <div class="fld"><label for="al-s">Secteur / mot du métier</label><input class="inp" id="al-s" name="sector" value="${esc(c.sector || '')}"></div></div>
        <div class="fld"><label for="al-m">Salaire annuel minimum</label><input class="inp" id="al-m" type="number" min="0" step="1000" name="salaryMin" value="${c.salaryMin || ''}"></div></div>
      <div class="swl"><div><b>Alerte active</b><small>Vérifiée à l’ouverture et toutes les ${S().settings.alertsEveryMin} min</small></div>${sw('active', init.active !== false, 'Alerte active')}</div>
    </form>`,
    foot: `${init.id ? `<button class="btn b-gh z-def danger" id="al-del">${ic('DeleteThrow', 's4')}Supprimer</button><span class="sp"></span>` : ''}<button class="btn b-def z-def" form="al">${init.id ? 'Enregistrer' : 'Créer l’alerte'}</button>`
  });
  $('#al', p).addEventListener('submit', e => {
    e.preventDefault(); const f = e.target;
    const a = { id: init.id || uid('al'), name: f.name.value.trim(), query: q, criteria: { company: f.company.value.trim(), sector: f.sector.value.trim(), salaryMin: +f.salaryMin.value || null }, active: f.active.checked, createdAt: init.createdAt || nowISO(), lastRunAt: init.lastRunAt || null, seen: init.seen || null, newCount: init.newCount || 0 };
    store.set('savedSearches', init.id ? S().savedSearches.map(x => x.id === a.id ? a : x) : [a, ...S().savedSearches]);
    closePanel(); renderNav(); toast('ok', init.id ? 'Alerte mise à jour' : 'Alerte créée', a.name);
    if (!init.id) runAlert(a.id).then(() => { if (parseHash().page === 'alertes') route(); });
    else if (parseHash().page === 'alertes') route();
  });
  const d = $('#al-del', p); d && d.addEventListener('click', () => { store.set('savedSearches', S().savedSearches.filter(x => x.id !== init.id)); closePanel(); renderNav(); route(); });
}
const runningAlerts = new Set();
async function runAlert(id) {
  if (runningAlerts.has(id)) return; runningAlerts.add(id);
  try {
    const a = S().savedSearches.find(x => x.id === id); if (!a) return;
    const all = [];
    await searchAll(a.query, { onJobs: jobs => all.push(...jobs) });
    const { jobs } = applyFilters(dedupe(all), a.query);
    const match = jobs.filter(j => alertMatches(a, j));
    remember(match); jobCache.put(match.slice(0, 200));
    const first = !a.seen;
    const seen = new Set(a.seen || []);
    const fresh = first ? [] : match.filter(j => !seen.has(j.id));
    const nextSeen = [...new Set([...match.map(j => j.id), ...(a.seen || [])])].slice(0, 3000);
    store.set('savedSearches', S().savedSearches.map(x => x.id === id ? { ...x, seen: nextSeen, lastRunAt: nowISO(), lastCount: match.length, newCount: (x.newCount || 0) + fresh.length, lastNew: fresh.slice(0, 20).map(j => j.id) } : x));
    if (fresh.length) {
      const n = actions.notify({ kind: 'alert', title: `${plural(fresh.length, 'nouvelle offre', 'nouvelles offres')} · ${a.name}`, body: fresh.slice(0, 3).map(j => j.title).join(' · '), link: '#/' + searchURL(a.query), ref: a.id });
      notifUI && notifUI.ring(n); desktopNotify(n);
    }
  } finally { runningAlerts.delete(id); }
}
async function runAllAlerts() {
  for (const a of S().savedSearches.filter(x => x.active)) {
    if (a.lastRunAt && Date.now() - new Date(a.lastRunAt).getTime() < Math.max(60, S().settings.alertsEveryMin) * 60e3 * 0.95) continue;
    try { await runAlert(a.id); } catch (e) { console.warn('[JobHub] alerte', a.name, e); }
  }
  checkReminders();
}
function checkReminders() {
  for (const r of dueReminders()) { const n = actions.notify(r); notifUI && notifUI.ring(n); desktopNotify(n); }
}
function desktopNotify(n) {
  if (!S().settings.desktopNotifications || !('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
  try { const x = new Notification(n.title, { body: n.body || '', icon: 'icon.svg', tag: n.id }); x.onclick = () => { window.focus(); if (n.link) location.hash = n.link; }; } catch { }
}
PAGES.alertes = async el => {
  const draw = () => {
    const al = S().savedSearches, s = S().settings;
    const upcoming = S().applications.filter(a => a.followUpAt && !['accepted', 'rejected'].includes(a.status)).sort((a, b) => new Date(a.followUpAt) - new Date(b.followUpAt)).slice(0, 8);
    el.innerHTML = `<div class="page">${pageHead('Alertes', 'Soyez prévenu des nouvelles offres pour une recherche, une ville, un secteur, une entreprise favorite ou une fourchette de salaire, et des relances de candidature.', `<button class="btn b-def z-sm" id="al-new">${ic('BellPlus', 's4')}Nouvelle alerte</button>`)}
      <div class="callout">${ic('InformationCircle')}<div>Les alertes sont vérifiées <b>à l’ouverture de l’application puis toutes les ${s.alertsEveryMin} min</b> tant qu’elle reste ouverte, avec notifications dans l’application${s.desktopNotifications ? ' et sur le bureau' : ''}. L’envoi par e-mail ou push hors ligne nécessite un serveur (architecture prête, voir README).</div></div>
      <div class="cd"><div class="cdh"><h3>Recherches surveillées</h3><span class="mu">${al.length}</span></div><div class="list">${al.length ? al.map(a => `<div class="li">${ic(a.active ? 'BellRing' : 'BellOff', 's4', a.active ? 'color:var(--brand)' : '')}<div class="grow"><div class="t">${esc(a.name)}</div><div class="s">${esc(describeQuery(a.query))}${a.criteria?.company ? ' · entreprise : ' + esc(a.criteria.company) : ''}${a.criteria?.salaryMin ? ' · ≥ ' + fmtMoney(a.criteria.salaryMin) : ''} · ${a.lastRunAt ? 'vérifiée ' + relTime(a.lastRunAt) + ' · ' + plural(a.lastCount || 0, 'offre') : 'jamais vérifiée'}</div></div>${a.newCount ? pill(plural(a.newCount, 'nouvelle', 'nouvelles'), 'b') : ''}${sw('t-' + a.id, a.active, 'Activer ' + a.name, `data-tog="${a.id}"`)}<button class="btn b-out z-sm" data-run="${a.id}">Vérifier</button><a class="btn b-out z-sm" href="#/${searchURL(a.query)}" data-seenreset="${a.id}">Voir</a><button class="btn b-gh z-ixs" data-edit="${a.id}" aria-label="Modifier">${ic('Pencil', 's4')}</button></div>`).join('') : empty('BellPlus', 'Aucune alerte. Créez-en une depuis une page de résultats ou ici.')}</div></div>
      <div class="g2" style="align-items:start">
        <div class="cd"><div class="cdh"><h3>Relances programmées</h3></div><div class="list">${upcoming.length ? upcoming.map(a => `<a class="li" href="#/candidatures?open=${a.id}">${ic('AlarmClock', 's4', new Date(a.followUpAt) < new Date() ? 'color:var(--warn)' : '')}<div class="grow"><div class="t">${esc(a.job.title)}</div><div class="s">${esc(a.job.company || '')} · ${fmtDate(a.followUpAt)} (${relTime(a.followUpAt)})</div></div></a>`).join('') : empty('AlarmClock', 'Aucune relance. Elles se créent automatiquement quand une candidature passe à « Envoyée ».')}</div></div>
        <div class="cd"><div class="cdh"><h3>Réglages des alertes</h3></div><div class="bd">
          <div class="swl"><div><b>Notifications du bureau</b><small>${'Notification' in window ? 'Permission du navigateur : ' + ({ granted: 'accordée', denied: 'refusée', default: 'non demandée' }[Notification.permission]) : 'Non prises en charge par ce navigateur'}</small></div>${sw('desk', s.desktopNotifications, 'Notifications du bureau', 'id="al-desk"')}</div>
          <div class="swl"><div><b>Fréquence de vérification</b><small>Minimum 60 min (conditions d’usage des sources)</small></div><select class="inp" id="al-freq" style="width:auto">${[60, 120, 240, 720, 1440].map(v => `<option value="${v}" ${s.alertsEveryMin == v ? 'selected' : ''}>${v < 1440 ? v / 60 + ' h' : '24 h'}</option>`).join('')}</select></div>
          <div class="swl"><div><b>Tout vérifier maintenant</b><small>${plural(al.filter(a => a.active).length, 'alerte active', 'alertes actives')}</small></div><button class="btn b-out z-sm" id="al-all">${ic('ArrowReloadHorizontal', 's35')}Lancer</button></div>
        </div></div>
      </div></div>`;
    hyd(el);
  };
  el.addEventListener('click', async e => {
    const b = e.target.closest('button,a'); if (!b) return;
    if (b.id === 'al-new') alertEditor({ query: R.sig ? R.query : normalizeQuery(lastWhere()) });
    else if (b.dataset.edit) alertEditor(S().savedSearches.find(a => a.id === b.dataset.edit));
    else if (b.dataset.run) { b.disabled = true; b.textContent = '…'; try { await runAlert(b.dataset.run); toast('ok', 'Alerte vérifiée', ''); } catch (err) { toast('err', 'Échec', err.message); } draw(); }
    else if (b.dataset.seenreset) store.set('savedSearches', S().savedSearches.map(a => a.id === b.dataset.seenreset ? { ...a, newCount: 0 } : a));
    else if (b.id === 'al-all') { b.disabled = true; b.textContent = 'Vérification…'; for (const a of S().savedSearches.filter(x => x.active)) { try { await runAlert(a.id); } catch { } } checkReminders(); toast('ok', 'Alertes vérifiées', ''); draw(); }
  });
  el.addEventListener('change', async e => {
    const t = e.target;
    if (t.dataset.tog) store.set('savedSearches', S().savedSearches.map(a => a.id === t.dataset.tog ? { ...a, active: t.checked } : a));
    else if (t.id === 'al-freq') { store.update('settings', s => ({ ...s, alertsEveryMin: +t.value })); scheduleAlerts(); }
    else if (t.id === 'al-desk') {
      if (t.checked) {
        if (!('Notification' in window)) { t.checked = false; toast('err', 'Non pris en charge', 'Ce navigateur ne gère pas les notifications.'); return; }
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') { t.checked = false; toast('err', 'Permission refusée', 'Autorisez les notifications dans les réglages du navigateur.'); return; }
      }
      store.update('settings', s => ({ ...s, desktopNotifications: t.checked })); draw();
    }
    renderNav();
  });
  draw();
};
let alertTimer = 0;
function scheduleAlerts() { clearInterval(alertTimer); alertTimer = setInterval(runAllAlerts, Math.max(60, S().settings.alertsEveryMin) * 60e3); }

/* =====================================================================
   PAGE 12 — Historique (consultées, recherches, masquées)
   ===================================================================== */
PAGES.historique = async (el, ctx) => {
  let tab = ctx.params.get('t') || 'viewed';
  el.innerHTML = `<div class="page">${pageHead('Historique', 'Tout est conservé uniquement sur cet appareil. Vous pouvez l’effacer à tout moment.', `<button class="btn b-out z-sm danger" id="hi-clear">${ic('DeleteThrow', 's4')}Effacer cet historique</button>`)}
    <div class="ak-tab" id="hi-tabs">${tabsHTML('hi', [{ id: 'viewed', label: 'Consultées', icon: 'Eye', n: S().viewed.length }, { id: 'searches', label: 'Recherches', icon: 'JobSearch', n: S().searches.length }, { id: 'hidden', label: 'Masquées', icon: 'EyeOff', n: S().hidden.length }], tab)}</div>
    <div id="hi-body"></div></div>`;
  hyd(el);
  const body = $('#hi-body', el);
  async function drawTab() {
    if (tab === 'viewed') {
      const items = (await Promise.all(S().viewed.slice(0, 100).map(async v => ({ v, j: await findJob(v.id) })))).filter(x => x.j);
      body.innerHTML = `<div class="cd"><div class="list">${items.length ? items.map(({ v, j }) => `<a class="li" href="#/offre/${encodeURIComponent(j.id)}">${logoHTML(j)}<div class="grow"><div class="t">${esc(j.title)}</div><div class="s">${esc(j.company || '')} · ${esc(j.sourceName)} · vue ${relTime(v.at)}</div></div>${validityPill(j)}</a>`).join('') : empty('Eye', 'Aucune annonce consultée.')}</div></div>`;
    } else if (tab === 'searches') {
      body.innerHTML = `<div class="cd"><div class="list">${S().searches.length ? S().searches.map(x => `<div class="li">${ic('search', 's4 mu')}<div class="grow"><div class="t">${esc(describeQuery(x.query))}</div><div class="s">${fmtDate(x.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · ${plural(x.count || 0, 'résultat')}</div></div><a class="btn b-out z-sm" href="#/${searchURL(x.query)}">Relancer</a><button class="btn b-gh z-sm" data-save="${x.id}">${ic('BellPlus', 's35')}<span class="hsm">Alerte</span></button></div>`).join('') : empty('JobSearch', 'Aucune recherche.')}</div></div>`;
    } else {
      body.innerHTML = `<div class="cd"><div class="list">${S().hidden.length ? S().hidden.map(k => `<div class="li">${ic('EyeOff', 's4 mu')}<div class="grow"><div class="t">${esc(k.split('|')[0] || k)}</div><div class="s">${esc(k.split('|').slice(1).join(' · '))}</div></div><button class="btn b-out z-sm" data-unhide="${esc(k)}">Réafficher</button></div>`).join('') : empty('EyeOff', 'Aucune offre masquée.')}</div></div>`;
    }
    hyd(body);
  }
  initTabs($('#hi-tabs', el), id => { tab = id; drawTab(); });
  body.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.save) { const x = S().searches.find(s => s.id === b.dataset.save); alertEditor({ query: x.query }); }
    if (b.dataset.unhide) { actions.unhide(b.dataset.unhide); drawTab(); }
  });
  $('#hi-clear', el).addEventListener('click', () => {
    const key = { viewed: 'viewed', searches: 'searches', hidden: 'hidden' }[tab]; const backup = S()[key];
    store.set(key, []); drawTab(); toast('ok', 'Historique effacé', '', 'Annuler', () => { store.set(key, backup); drawTab(); });
  });
  drawTab();
};

/* =====================================================================
   PAGE 13 — Profil
   ===================================================================== */
PAGES.profil = async el => {
  const p = S().profile;
  el.innerHTML = `<div class="page">${pageHead('Profil', 'Utilisé pour pré-remplir vos recherches, calculer la correspondance des offres et préparer vos candidatures. Stocké uniquement sur cet appareil.')}
    <form id="pf" class="stack">
      <div class="cd"><div class="cdh"><h3>Identité</h3></div><div class="bd stack">
        <div class="frow c2"><div class="fld"><label for="pf-fn">Prénom</label><input class="inp" id="pf-fn" name="firstName" value="${esc(p.firstName || '')}" maxlength="60" autocomplete="given-name"></div><div class="fld"><label for="pf-ln">Nom</label><input class="inp" id="pf-ln" name="lastName" value="${esc(p.lastName || '')}" maxlength="60" autocomplete="family-name"></div></div>
        <div class="frow c2"><div class="fld"><label for="pf-em">E-mail</label><input class="inp" id="pf-em" name="email" type="email" value="${esc(p.email || '')}" autocomplete="email"></div><div class="fld"><label for="pf-ph">Téléphone</label><input class="inp" id="pf-ph" name="phone" type="tel" value="${esc(p.phone || '')}" autocomplete="tel"></div></div>
        <div class="fld ac"><label for="pf-w">Lieu de recherche par défaut</label><input class="inp" id="pf-w" name="where" value="${esc(p.where?.label || '')}" placeholder="Ville, département, région…"></div>
      </div></div>
      <div class="g2" style="align-items:start"><div id="pf-tj">${tagsHTML('Métiers visés', 'Utilisés pour les suggestions de l’accueil et le score de correspondance')}</div><div id="pf-sk">${tagsHTML('Compétences', 'Fusionnées avec celles de votre CV')}</div></div>
      <div class="cd"><div class="cdh"><h3>Préférences</h3></div><div class="bd stack">
        <div class="fld"><span class="lb">Contrats recherchés</span>${CHK('contracts', Object.entries(CONTRACT_LABELS), p.contracts || [])}</div>
        <div class="fld"><span class="lb">Mode de travail</span>${CHK('remote', Object.entries(REMOTE_LABELS), p.remote || [])}</div>
        <div class="frow c2"><div class="fld"><label for="pf-s">Salaire annuel minimum souhaité</label><input class="inp" id="pf-s" type="number" min="0" step="1000" name="salaryMin" value="${p.salaryMin || ''}"></div><div class="fld"><label for="pf-lg">Langues</label><input class="inp" id="pf-lg" name="languages" value="${esc((p.languages || []).join(', '))}" placeholder="Français, Anglais…"></div></div>
        <div class="fld"><label for="pf-su">Présentation courte</label><textarea class="inp" id="pf-su" name="summary" rows="4" maxlength="1500" placeholder="Quelques phrases sur vous, réutilisables dans vos lettres.">${esc(p.summary || '')}</textarea></div>
      </div></div>
      <div class="hstack" style="justify-content:flex-end"><button class="btn b-def z-def">${ic('check', 's4')}Enregistrer le profil</button></div>
    </form></div>`;
  hyd(el);
  let tj = p.targetJobs || [], sk = p.skills || [];
  initTags($('#pf-tj .ak-tg', el), { max: 10, sugg: JOB_TITLES, values: tj, placeholder: 'Ajouter un métier…', onChange: v => { tj = v; } });
  initTags($('#pf-sk .ak-tg', el), { max: 60, sugg: SKILLS.map(s => s.name), values: sk, placeholder: 'Ajouter une compétence…', onChange: v => { sk = v; } });
  const w = $('#pf-w', el); bindWhereAC(w); if (p.where) w._where = p.where;
  $('#pf', el).addEventListener('submit', e => {
    e.preventDefault(); const f = e.target, fd = new FormData(f);
    store.set('profile', { ...p, firstName: f.firstName.value.trim(), lastName: f.lastName.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(), where: w.value.trim() ? whereFromInput(w) : null, targetJobs: tj, skills: sk, contracts: fd.getAll('contracts'), remote: fd.getAll('remote'), salaryMin: +f.salaryMin.value || null, languages: f.languages.value.split(',').map(x => x.trim()).filter(Boolean), summary: f.summary.value.trim() });
    toast('ok', 'Profil enregistré', '');
  });
};

/* =====================================================================
   PAGE 14 — Paramètres (marque, thème, proxy, IA, statuts, données)
   ===================================================================== */
PAGES.parametres = async (el, ctx) => {
  const s = S().settings, b = s.brand;
  el.innerHTML = `<div class="page">${pageHead('Paramètres', 'Tout se règle ici : identité de la plateforme, apparence, proxy des sources à clé, assistant IA, statuts de candidature et vos données.')}
    <div class="g2" style="align-items:start">
      <div class="stack">
        <form class="cd" id="st-brand"><div class="cdh"><h3>Identité de la plateforme</h3><button type="button" class="btn b-gh z-sm" id="st-brand-reset">Par défaut</button></div><div class="bd stack">
          <div class="frow c2"><div class="fld"><label for="sb-n">Nom</label><input class="inp" id="sb-n" name="name" value="${esc(b.name)}" maxlength="40" required></div><div class="fld"><label for="sb-i">Initiales du logo</label><input class="inp" id="sb-i" name="initials" value="${esc(b.initials)}" maxlength="3"></div></div>
          <div class="fld"><label for="sb-t">Slogan</label><input class="inp" id="sb-t" name="tagline" value="${esc(b.tagline)}" maxlength="120"></div>
          <div class="frow c2"><div class="fld"><label for="sb-a">Couleur principale</label><div class="hstack"><input class="inp" type="color" id="sb-a" name="accent" value="${esc(b.accent)}"><code>${esc(b.accent)}</code></div></div><div class="fld"><label for="sb-b">Couleur secondaire</label><div class="hstack"><input class="inp" type="color" id="sb-b" name="accent2" value="${esc(b.accent2)}"><code>${esc(b.accent2)}</code></div></div></div>
          <div class="hstack"><button class="btn b-def z-def">Appliquer</button><span class="note">Pour changer aussi le fichier du logo, remplacez icon.svg (voir README).</span></div></div></form>
        <div class="cd"><div class="cdh"><h3>Apparence et recherche</h3></div><div class="bd">
          <div class="swl"><div><b>Thème sombre</b><small>Sinon thème clair</small></div>${sw('dark', isDark(), 'Thème sombre', 'id="st-dark"')}</div>
          <div class="swl"><div><b>Pays par défaut</b><small>Pour les sources internationales (Adzuna)</small></div><select class="inp" id="st-country" style="width:auto">${COUNTRIES.map(c => `<option value="${c[0]}" ${s.defaultCountry === c[0] ? 'selected' : ''}>${c[1]}</option>`).join('')}</select></div>
          <div class="swl"><div><b>Offres par page</b></div><select class="inp" id="st-ps" style="width:auto">${[12, 20, 30, 50].map(v => `<option ${s.pageSize == v ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        </div></div>
        <div class="cd" id="ai"><div class="cdh"><h3>Assistant IA</h3>${pill(aiReady().proxy && s.aiEnabled && s.consent?.ai ? 'Actif' : 'Inactif', aiReady().proxy && s.aiEnabled && s.consent?.ai ? 'ok' : 'n')}</div><div class="bd">
          <div class="swl"><div><b>Activer l’assistant IA</b><small>Nécessite le proxy avec la variable ANTHROPIC_API_KEY</small></div>${sw('ai', s.aiEnabled, 'Activer l’assistant IA', 'id="st-ai"')}</div>
          <div class="swl"><div><b>Consentement au traitement IA</b><small>Autorise l’envoi des éléments que vous confirmez, à chaque demande</small></div>${sw('aic', !!s.consent?.ai, 'Consentement IA', 'id="st-aic"')}</div>
        </div></div>
      </div>
      <div class="stack">
        <form class="cd" id="proxy"><div class="cdh"><h3>Proxy JobHub (sources à clé)</h3>${pill(proxy.enabled ? 'Configuré' : 'Non configuré', proxy.enabled ? 'ok' : 'warn')}</div><div class="bd stack">
          <p class="note">Le proxy est un petit Cloudflare Worker gratuit (fichier <b>worker.js</b>) qui garde vos clés <b>France Travail, Adzuna, Jooble, Reed, USAJOBS et Anthropic côté serveur</b>. Aucune clé n’est jamais saisie ni stockée dans le navigateur.</p>
          <div class="fld"><label for="px-u">URL du proxy</label><input class="inp" id="px-u" name="url" type="url" placeholder="https://jobhub-proxy.votre-compte.workers.dev" value="${esc(s.proxyUrl || '')}"></div>
          <div class="fld"><label for="px-t">Jeton d’accès (facultatif)</label><input class="inp" id="px-t" name="token" type="password" autocomplete="off" value="${esc(s.proxyToken || '')}" placeholder="Valeur de ACCESS_TOKEN si vous l’avez définie"><span class="hint">Ce jeton protège votre proxy contre l’usage par des tiers ; ce n’est pas une clé d’API. Il n’est jamais exporté.</span></div>
          <div class="hstack"><button class="btn b-def z-def">Enregistrer</button><button type="button" class="btn b-out z-def" id="px-test">${ic('ArrowReloadHorizontal', 's4')}Tester</button></div>
          <div id="px-out"></div></div></form>
        <div class="cd"><div class="cdh"><h3>Statuts de candidature</h3><button class="btn b-gh z-sm" id="ss-reset">Par défaut</button></div><div class="bd stack" id="ss">${s.statuses.map((st, i) => `<div class="hstack" style="flex-wrap:nowrap"><input class="inp" type="color" value="${st.color}" data-sc="${i}" aria-label="Couleur"><input class="inp" value="${esc(st.label)}" data-sl="${i}" maxlength="30" aria-label="Libellé"><button class="btn b-gh z-ixs" data-sd="${i}" aria-label="Supprimer" ${S().applications.some(a => a.status === st.id) || s.statuses.length <= 2 ? 'disabled title="Statut utilisé"' : ''}>${ic('x', 's4')}</button></div>`).join('')}<button class="btn b-out z-sm" id="ss-add" style="align-self:flex-start">${ic('plus', 's35')}Ajouter un statut</button></div></div>
        <div class="cd"><div class="cdh"><h3>Vos données (RGPD)</h3></div><div class="bd">
          <div class="swl"><div><b>Préférences de confidentialité</b><small>Géolocalisation, IA, notifications</small></div><button class="btn b-out z-sm" id="dt-consent">Gérer</button></div>
          <div class="swl"><div><b>Exporter mes données</b><small>Fichier JSON (portabilité). Les jetons ne sont pas exportés.</small></div><button class="btn b-out z-sm" id="dt-exp">${ic('FileDownload', 's35')}Exporter</button></div>
          <div class="swl"><div><b>Importer une sauvegarde</b><small>Fichier JSON exporté depuis JobHub</small></div><label class="btn b-out z-sm">${ic('FileUpload', 's35')}Importer<input type="file" accept="application/json,.json" id="dt-imp" hidden></label></div>
          <div class="swl"><div><b>Tout effacer</b><small>Supprime définitivement profil, CV, favoris, candidatures et historique de cet appareil</small></div><button class="btn b-out z-sm danger" id="dt-wipe">${ic('DeleteThrow', 's35')}Effacer</button></div>
        </div></div>
      </div>
    </div></div>`;
  hyd(el);
  const sec = ctx.params.get('s'); if (sec) setTimeout(() => { const t = $('#' + sec, el); t && t.scrollIntoView({ behavior: 'smooth', block: 'start' }); t && t.querySelector('input')?.focus({ preventScroll: true }); }, 80);
  const setS = patch => store.update('settings', st => ({ ...st, ...patch }));
  $('#st-brand', el).addEventListener('submit', e => { e.preventDefault(); const f = e.target; setS({ brand: { name: f.name.value.trim() || 'JobHub', initials: f.initials.value.trim(), tagline: f.tagline.value.trim(), accent: f.accent.value, accent2: f.accent2.value } }); applyBrand(); toast('ok', 'Identité appliquée', ''); route(); });
  $('#st-brand-reset', el).addEventListener('click', () => { setS({ brand: { ...DEFAULT_SETTINGS.brand } }); applyBrand(); route(); });
  $('#st-dark', el).addEventListener('change', e => { const t = e.target.checked ? 'dark' : 'light'; setTheme(t); setS({ theme: t }); });
  $('#st-country', el).addEventListener('change', e => setS({ defaultCountry: e.target.value }));
  $('#st-ps', el).addEventListener('change', e => setS({ pageSize: +e.target.value }));
  $('#st-ai', el).addEventListener('change', e => { setS({ aiEnabled: e.target.checked }); route(); });
  $('#st-aic', el).addEventListener('change', e => { setS({ consent: { ...(S().settings.consent || {}), ai: e.target.checked } }); route(); });
  $('#proxy', el).addEventListener('submit', e => { e.preventDefault(); const f = e.target; const u = f.url.value.trim(); if (u && !/^https:\/\//.test(u) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(u)) { toast('err', 'URL invalide', 'Utilisez une adresse https://'); return; } setS({ proxyUrl: u, proxyToken: f.token.value.trim() }); toast('ok', 'Proxy enregistré', u || 'désactivé'); renderNav(); R.sig = null; route(); });
  $('#px-test', el).addEventListener('click', async () => {
    const out = $('#px-out', el);
    const f = $('#proxy', el); const prev = { u: S().settings.proxyUrl, t: S().settings.proxyToken };
    store.s.settings.proxyUrl = f.url.value.trim(); store.s.settings.proxyToken = f.token.value.trim();
    out.innerHTML = '<p class="note">Test en cours…</p>';
    try {
      const h = await proxy.health();
      out.innerHTML = `<div class="callout ok">${ic('CircleCheck')}<div><b>Proxy joignable.</b> Fournisseurs configurés côté serveur :<div class="skill-list" style="margin-top:6px">${Object.entries(h.providers || {}).map(([k, v]) => pill(k, v ? 'ok' : 'n')).join('')}</div>${h.ai ? '<div style="margin-top:6px">IA : ' + pill(h.ai, 'ok') + '</div>' : ''}</div></div>`;
    } catch (err) { out.innerHTML = `<div class="callout err">${ic('AlertCircle')}<div><b>Échec :</b> ${esc(err.message)}. Vérifiez l’URL, le jeton et la variable ALLOWED_ORIGINS du Worker.</div></div>`; }
    finally { store.s.settings.proxyUrl = prev.u; store.s.settings.proxyToken = prev.t; hyd(out); }
  });
  const ss = $('#ss', el);
  ss.addEventListener('change', e => { const t = e.target; const i = +(t.dataset.sc ?? t.dataset.sl); if (Number.isNaN(i)) return; store.update('settings', st => { if (t.dataset.sc != null) st.statuses[i].color = t.value; else st.statuses[i].label = t.value.trim() || st.statuses[i].label; return st; }); });
  ss.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.sd) { store.update('settings', st => { st.statuses.splice(+b.dataset.sd, 1); return st; }); route(); } else if (b.id === 'ss-add') { store.update('settings', st => { st.statuses.push({ id: uid('st'), label: 'Nouveau statut', color: '#8b93a7' }); return st; }); route(); } });
  $('#ss-reset', el).addEventListener('click', () => { const used = new Set(S().applications.map(a => a.status)); if ([...used].some(u => !DEFAULT_STATUSES.some(d => d.id === u))) { toast('err', 'Impossible', 'Des candidatures utilisent un statut personnalisé.'); return; } setS({ statuses: DEFAULT_STATUSES }); route(); });
  $('#dt-consent', el).addEventListener('click', () => consentUI && consentUI.open());
  $('#dt-exp', el).addEventListener('click', async () => { const d = await exportAll(); downloadBlob(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), `jobhub-export-${new Date().toISOString().slice(0, 10)}.json`); toast('ok', 'Export prêt', 'Les fichiers CV d’origine ne sont pas inclus.'); });
  $('#dt-imp', el).addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; try { await importAll(JSON.parse(await f.text())); applyBrand(); setTheme(S().settings.theme); toast('ok', 'Import terminé', ''); route(); } catch (err) { toast('err', 'Import impossible', err.message); } });
  $('#dt-wipe', el).addEventListener('click', () => {
    const p = openPanel({ title: 'Effacer toutes les données ?', body: `<div class="callout err">${ic('AlertCircle')}<div>Cette action supprime définitivement de cet appareil : profil, CV, favoris, candidatures, alertes, historique et réglages. Pensez à exporter vos données avant.</div></div><div class="fld"><label for="wp">Tapez EFFACER pour confirmer</label><input class="inp" id="wp" autocomplete="off"></div>`, foot: `<button class="btn b-out z-def" data-close>Annuler</button><button class="btn b-def z-def" id="wp-go" disabled>Tout effacer</button>` });
    p.querySelector('.shf [data-close]').addEventListener('click', closePanel);
    $('#wp', p).addEventListener('input', e => { $('#wp-go', p).disabled = e.target.value.trim() !== 'EFFACER'; });
    $('#wp-go', p).addEventListener('click', async () => { await wipeAll(); location.hash = '#/'; location.reload(); });
  });
};

/* =====================================================================
   PAGE 15 — Gestion des sources API
   ===================================================================== */
/** État de la collecte serveur (jobs.json produit par GitHub Actions) */
function collectCard() {
  const snap = snapshotInfo();
  if (!snap || snap.missing) return `<div class="callout warn">${ic('AlertCircle')}<div><b>Collecte automatique non trouvée.</b> Le fichier <code>jobs.json</code> n’existe pas encore sur ce site. Il est produit toutes les 6 h par GitHub Actions (workflow « Collecte des offres ») : vérifiez que Pages utilise la source « GitHub Actions » et que le workflow a tourné (onglet Actions du dépôt). En attendant, seules les sources qui acceptent les appels depuis le navigateur répondent.</div></div>`;
  const rows = Object.entries(snap.sources).map(([id, x]) => `<div class="li">${ic(x.ok ? 'CircleCheck' : x.skipped ? 'KeyRound' : 'CancelCircle', 's4', x.ok ? 'color:var(--ok)' : x.skipped ? '' : 'color:var(--err)')}<div class="grow"><div class="t">${esc(CONNECTORS[id]?.name || id)}</div><div class="s">${x.ok ? plural(x.count, 'offre') + ' · ' + (x.ms / 1000).toFixed(1) + ' s' : esc(x.error || '')}</div></div></div>`).join('');
  return `<div class="cd"><div class="cdh"><h3>Collecte automatique (GitHub Actions)</h3>${pill('Dernière : ' + relTime(snap.generatedAt), Date.now() - new Date(snap.generatedAt) < 864e5 ? 'ok' : 'warn')}</div><div class="bd"><p class="note">Toutes les 6 h, les serveurs de GitHub interrogent les sources (sans blocage CORS, clés gardées dans les Secrets du dépôt) et publient les réponses réelles à côté du site. ${frenchReady() ? '' : '<b>Pour les offres locales en France, ajoutez les secrets <code>ADZUNA_APP_ID</code> et <code>ADZUNA_APP_KEY</code> (inscription gratuite sur developer.adzuna.com) dans Settings → Secrets and variables → Actions du dépôt.</b>'}</p></div><div class="list">${rows}</div></div>`;
}
PAGES.sources = async el => {
  const draw = () => {
    const s = S(), en = enabledConnectors().map(c => c.id), stats = s.sourceStats || {};
    const conns = Object.values(CONNECTORS);
    el.innerHTML = `<div class="page">${pageHead('Sources API', 'Chaque source est réellement interrogée depuis votre navigateur ou via votre proxy. Une source qui échoue est affichée avec la raison exacte ; aucune plateforme n’est présentée comme connectée si elle ne l’est pas.', `<button class="btn b-out z-sm" id="so-all">${ic('ArrowReloadHorizontal', 's4')}Tester toutes les sources</button>`)}
      <div class="sts">${[['Connecteurs intégrés', conns.length, 'Database'], ['Actifs', en.length, 'CircleCheck'], ['Opérationnels (dernier test)', conns.filter(c => stats[c.id]?.lastOk && !stats[c.id]?.lastError).length, 'DatabaseZap'], ['Documentées non intégrées', SOURCE_CATALOG.length, 'BookMarked']].map(c => `<div class="sc"><div class="tp"><span>${c[0]}</span>${ic(c[2], 's4 mu')}</div><div class="bx"><span class="v">${c[1]}</span></div></div>`).join('')}</div>
      ${collectCard()}
      <div class="tbl"><div class="th"><div class="l"><h3>Connecteurs</h3></div></div><div class="tw"><table><thead><tr><th>Source</th><th>Accès</th><th>Couverture</th><th>Dernier état</th><th>Active</th><th></th></tr></thead><tbody>${conns.map(c => { const st = stats[c.id] || {}; const needProxy = c.mode === 'proxy' && !proxy.enabled && !snapshotHas(c.id); const sv = snapshotInfo()?.sources?.[c.id]; const state = needProxy ? pill('Clé requise', 'warn') : st.via === 'collecte' && st.lastOk && !(st.lastError && st.lastError.at > st.lastOk) ? pill(`OK · ${st.lastCount} · collecte ${relTime(st.snapAt)}`, 'ok') : sv && !sv.ok && !sv.skipped && !st.lastOk ? `<span title="${esc(sv.error)}">${pill('Échec collecte', 'err')}</span>` : st.lastError && (!st.lastOk || st.lastError.at > st.lastOk) ? `<span title="${esc(st.lastError.message)}">${pill({ cors: 'Bloqué (CORS)', quota: 'Quota atteint', auth: 'Clé refusée', timeout: 'Délai dépassé', network: 'Hors ligne', config: 'À configurer' }[st.lastError.kind] || 'Erreur', 'err')}</span>` : st.lastOk ? pill(`OK · ${st.lastCount} · ${relTime(st.lastOk)}`, 'ok') : pill('Jamais testée', 'n'); return `<tr><td class="wrap"><div class="nmc" style="flex-direction:column;align-items:flex-start;gap:2px"><a class="lnk" href="${esc(c.home)}" target="${c.home.startsWith('#') ? '_self' : '_blank'}" rel="noopener">${esc(c.name)}</a><span class="mu" style="font-size:12px;font-weight:400">${esc(c.types)}</span></div></td><td>${pill(c.mode === 'proxy' ? 'Clé · proxy' : c.mode === 'ats' ? 'Pages carrières' : 'Public · direct', c.mode === 'proxy' ? 'warn' : 'b')}</td><td class="wrap" style="font-size:12.5px;max-width:240px">${esc(c.coverage)}</td><td>${state}</td><td>${sw('src-' + c.id, en.includes(c.id), 'Activer ' + c.name, `data-src="${c.id}"`)}</td><td><button class="btn b-out z-sm" data-test="${c.id}" ${needProxy ? 'disabled' : ''}>Tester</button> <button class="btn b-gh z-ixs" data-info="${c.id}" aria-label="Fiche technique">${ic('InformationCircle', 's4')}</button></td></tr>`; }).join('')}</tbody></table></div></div>
      <div class="cd"><div class="cdh"><h3>Catalogue complet des sources étudiées</h3><a class="btn b-gh z-sm" href="SOURCES.md" target="_blank" rel="noopener">Fiches techniques (SOURCES.md)</a></div><div class="bd stack">
        ${[1, 2, 3, 4, 5, 6].map(cat => { const integ = conns.filter(c => c.category === cat); const docs = SOURCE_CATALOG.filter(x => x.cat === cat); if (!integ.length && !docs.length) return ''; return `<div><div class="cat-h"><span class="n">${cat}</span><b>${CATEGORY_LABELS[cat]}</b></div><div class="list" style="margin:0 -16px">${integ.map(c => `<div class="li">${ic('CircleCheck', 's4', 'color:var(--ok)')}<div class="grow"><div class="t">${esc(c.name)}</div><div class="s">Intégrée · ${esc(c.coverage)}</div></div></div>`).join('')}${docs.map(x => `<div class="li">${ic(cat === 6 ? 'CancelCircle' : 'InformationCircle', 's4', cat === 6 ? 'color:var(--err)' : '')}<div class="grow"><div class="t" style="white-space:normal">${esc(x.name)} <span class="mu" style="font-weight:400">· ${esc(x.status)}</span></div><div class="s" style="white-space:normal">${esc(x.why)}</div></div>${x.url && x.url !== '#' ? `<a class="btn b-gh z-ixs" href="${esc(x.url)}" target="_blank" rel="noopener" aria-label="Site">${ic('ExternalLink', 's4')}</a>` : ''}</div>`).join('')}</div></div>`; }).join('')}
        <div class="callout warn">${ic('ShieldUser')}<div><b>Indeed, LinkedIn, Glassdoor, Welcome to the Jungle, HelloWork…</b> ne proposent pas d’API publique de recherche et interdisent l’extraction automatisée dans leurs conditions d’utilisation. Les intégrer par scraping serait contraire à leurs CGU (et, pour les données personnelles, au RGPD) : ils ne sont donc pas intégrés. Une partie de leurs offres est multidiffusée et remonte légalement via France Travail, Adzuna ou Jooble.</div></div>
      </div></div></div>`;
    hyd(el);
  };
  el.addEventListener('change', e => {
    const t = e.target; if (!t.dataset.src) return;
    const cur = new Set(enabledConnectors().map(c => c.id)); t.checked ? cur.add(t.dataset.src) : cur.delete(t.dataset.src);
    store.update('settings', s => ({ ...s, enabledSources: [...cur] })); R.sig = null; renderNav();
  });
  el.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.test) await testOne(b.dataset.test, b);
    else if (b.dataset.info) { const c = CONNECTORS[b.dataset.info]; openPanel({ title: 'Fiche technique · ' + esc(c.name), body: `<dl class="kv"><dt>Catégorie</dt><dd>${c.category} — ${CATEGORY_LABELS[c.category]}</dd><dt>Accès</dt><dd>${c.mode === 'proxy' ? 'Clé d’API stockée dans le proxy (jamais dans le navigateur)' : c.mode === 'ats' ? 'API publiques des plateformes ATS, par entreprise' : 'API publique sans clé, appel direct depuis le navigateur (relais par le proxy en cas de blocage CORS)'}</dd><dt>Couverture</dt><dd>${esc(c.coverage)}</dd><dt>Types d’offres</dt><dd>${esc(c.types)}</dd><dt>Conditions</dt><dd>${esc(c.terms)}</dd><dt>Documentation</dt><dd><a class="lnk" href="${esc(c.docs)}" target="_blank" rel="noopener">${esc(c.docs)}</a></dd></dl>` }); }
    else if (b.id === 'so-all') { b.disabled = true; for (const c of enabledConnectors()) { if (c.mode === 'proxy' && !proxy.enabled && !snapshotHas(c.id)) continue; await testOne(c.id, null); } draw(); }
  });
  async function testOne(id, btn) {
    if (btn) { btn.disabled = true; btn.textContent = '…'; }
    const stats = { ...S().sourceStats };
    try { const r = await testSource(id); stats[id] = { ...(stats[id] || {}), lastOk: nowISO(), lastCount: r.count, lastMs: r.ms, lastError: null }; if (btn) toast('ok', CONNECTORS[id].name, `${plural(r.count, 'offre')} reçue(s) en ${r.ms} ms.`); }
    catch (err) { stats[id] = { ...(stats[id] || {}), lastError: { at: nowISO(), kind: err.kind || 'unknown', message: err.message } }; if (btn) toast('err', CONNECTORS[id].name, err.message); }
    store.set('sourceStats', stats); if (btn) draw();
  }
  draw();
};

/* =====================================================================
   Démarrage : coque, notifications, tab bar, consentement, alertes, PWA
   ===================================================================== */
let consentUI = null;
export function initEngine() {
  hyd(document.body);
  setTheme(S().settings.theme || 'dark');
  applyBrand();
  // AK Design : AlphaKorner/sq-dashboard-4 — interrupteur de thème de l'en-tête
  $('#tgl').addEventListener('click', () => { const t = isDark() ? 'light' : 'dark'; setTheme(t); store.update('settings', s => ({ ...s, theme: t })); });
  $('#qk').addEventListener('click', () => go('recherche'));
  MENUS.ws = { w: '15rem', r: () => mLab(esc(S().settings.brand.name)) + mItem(ic('LayoutDashboard', 's4') + '<span>Tableau de bord</span>', 'nav', 'tableau') + mItem(ic('Office', 's4') + '<span>Entreprises</span>', 'nav', 'entreprises') + mItem(ic('AiFile', 's4') + '<span>Analyse CV</span>', 'nav', 'cv') + mSep + mItem(ic('UserCircle', 's4') + '<span>Profil</span>', 'nav', 'profil') + mItem(ic('settings', 's4') + '<span>Paramètres</span>', 'nav', 'parametres') + mItem(ic('DatabaseZap', 's4') + '<span>Sources API</span>', 'nav', 'sources') + mSep + mItem(ic('FileDownload', 's4') + '<span>Exporter mes données</span>', 'export') + mItem(ic('ShieldUser', 's4') + '<span>Confidentialité</span>', 'consent') };
  ACT.nav = v => go(v);
  ACT.export = async () => { const d = await exportAll(); downloadBlob(new Blob([JSON.stringify(d, null, 2)], { type: 'application/json' }), 'jobhub-export.json'); };
  ACT.consent = () => consentUI && consentUI.open();

  // AK Design : AlphaKorner/ovl-notif-center
  notifUI = initNotifCenter($('#nc'), {
    list: () => S().notifications.slice(0, 60),
    rel: relTime,
    read: id => store.set('notifications', S().notifications.map(n => n.id === id ? { ...n, read: true } : n)),
    readAll: () => store.set('notifications', S().notifications.map(n => ({ ...n, read: true })))
  });
  // AK Design : AlphaKorner/nav-tabbar-bubble
  tabbar = initTabbar($('#mtb .ak-tb'), go_ => { if (go_ === 'menu') { $('[data-sbt]').click(); return; } go(go_); });

  // AK Design : AlphaKorner/ovl-cookie-consent (traitements optionnels réels)
  const c = S().settings.consent || {};
  consentUI = initConsent($('#ak-ck'), $('#ak-ck-fab'), c, choice => {
    store.update('settings', s => ({ ...s, consent: choice, consentDone: true, aiEnabled: choice.ai ? s.aiEnabled : false, desktopNotifications: choice.notif ? s.desktopNotifications : false }));
    toast('ok', 'Préférences enregistrées', 'Modifiables à tout moment dans Paramètres.');
    if (parseHash().page === 'parametres' || parseHash().page === 'assistant') route();
  });
  if (S().settings.consentDone) { const n = Object.values(c).filter(Boolean).length; consentUI.hideNow(n ? n + '/3 acceptés' : 'refusés'); } else $('#ak-ck').classList.remove('hide');

  // Raccourci clavier « / » : recherche
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && !e.metaKey && !e.ctrlKey) { e.preventDefault(); go('recherche'); setTimeout(() => $('#sf-q')?.focus(), 80); }
  });
  onMenuAction(() => {});
  store.subscribe(k => { if (k === 'notifications') { notifUI.refresh(); tabbar.badge('', S().notifications.some(n => !n.read)); } });
  window.addEventListener('online', () => toast('ok', 'Connexion rétablie', ''));
  window.addEventListener('offline', () => toast('err', 'Hors ligne', 'Vos données locales restent accessibles ; les recherches reprendront au retour du réseau.'));
  loadSnapshot().then(() => renderNav());

  // Nettoyage du cache d'annonces (garde favoris, candidatures, consultées récentes)
  setTimeout(() => {
    const keep = new Set([...S().favorites, ...S().applications.map(a => a.jobId).filter(Boolean), ...S().viewed.slice(0, 200).map(v => v.id)]);
    jobCache.prune(keep, 45);
  }, 8000);
  // Moteur d'alertes et rappels
  setTimeout(() => { runAllAlerts().catch(() => {}); }, 4000);
  scheduleAlerts();
  // PWA (hors ligne pour l'interface ; les données restent locales)
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(e => console.warn('[JobHub] service worker', e));
}
export { bindQuickSearch, lastWhere, bindWhereAC, whereFromInput, jobCard, bindJobActions, remember, findJob, searchURL, encodeQuery, decodeQuery, expressScan, expressPrepare, syncCategoryAlerts, CATEGORY_PRESETS, XP, alertEditor, runAllAlerts, isNewJob, sourcesLabel, logoHTML, jobChips, plural };
