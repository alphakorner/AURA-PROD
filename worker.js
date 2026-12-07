/* =====================================================================
   JobHub — worker.js : proxy optionnel (Cloudflare Workers, offre gratuite)
   Rôle : garder TOUTES les clés côté serveur, contourner le CORS pour une
   liste blanche d'hôtes, et appeler l'API Claude pour l'assistant IA.
   Aucune donnée n'est stockée par ce Worker (ni CV, ni annonce, ni log métier).

   Routes :
     GET  /health                       état + fournisseurs configurés
     GET  /search/:provider?…           francetravail | adzuna | jooble | reed | usajobs
     GET  /relay?url=…                  relais CORS (hôtes autorisés uniquement)
     POST /ai                           assistant IA (Claude)

   Variables (wrangler secret put NOM) — voir .dev.vars.example :
     ALLOWED_ORIGINS   ex. https://alphakorner.github.io,http://localhost:8080
     ACCESS_TOKEN      facultatif : jeton exigé dans l'en-tête X-JobHub-Token
     FT_CLIENT_ID, FT_CLIENT_SECRET          France Travail (francetravail.io)
     ADZUNA_APP_ID, ADZUNA_APP_KEY           developer.adzuna.com
     JOOBLE_KEY                              jooble.org/api/about
     REED_KEY                                reed.co.uk/developers
     USAJOBS_KEY, USAJOBS_EMAIL              developer.usajobs.gov
     ANTHROPIC_API_KEY                       console.anthropic.com
   ===================================================================== */
import Anthropic from '@anthropic-ai/sdk';

const RELAY_HOSTS = [
  'remotive.com', 'remoteok.com', 'www.arbeitnow.com', 'jobicy.com', 'himalayas.app', 'www.themuse.com',
  'boards-api.greenhouse.io', 'api.lever.co', 'api.ashbyhq.com', 'api.smartrecruiters.com'
];
const RELAY_SUFFIXES = ['.recruitee.com'];
const AI_MODEL = 'claude-opus-5-5';

export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
    const okOrigin = allowed.includes(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : (allowed[0] || 'null'),
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-JobHub-Token',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors, ...extra } });

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (!okOrigin) return json({ error: 'Origine non autorisée. Ajoutez-la à ALLOWED_ORIGINS.' }, 403);
    if (env.ACCESS_TOKEN && req.headers.get('X-JobHub-Token') !== env.ACCESS_TOKEN) return json({ error: 'Jeton d’accès invalide.' }, 401);

    const url = new URL(req.url);
    const path = url.pathname.replace(/\/+$/, '');
    try {
      if (path === '/health') {
        return json({
          ok: true,
          providers: {
            francetravail: !!(env.FT_CLIENT_ID && env.FT_CLIENT_SECRET), adzuna: !!(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY),
            jooble: !!env.JOOBLE_KEY, reed: !!env.REED_KEY, usajobs: !!(env.USAJOBS_KEY && env.USAJOBS_EMAIL)
          },
          ai: env.ANTHROPIC_API_KEY ? AI_MODEL : null
        });
      }
      if (path.startsWith('/search/')) {
        const provider = path.split('/')[2];
        const fn = PROVIDERS[provider];
        if (!fn) return json({ error: 'Fournisseur inconnu' }, 404);
        const p = Object.fromEntries(url.searchParams);
        const r = await fn(p, env);
        return new Response(r.body, { status: r.status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cors, ...(r.headers.get('Retry-After') ? { 'Retry-After': r.headers.get('Retry-After') } : {}) } });
      }
      if (path === '/relay') {
        const target = new URL(url.searchParams.get('url') || '');
        if (target.protocol !== 'https:' || !(RELAY_HOSTS.includes(target.hostname) || RELAY_SUFFIXES.some(s => target.hostname.endsWith(s)))) return json({ error: 'Hôte non autorisé par le relais' }, 403);
        const r = await fetch(target.toString(), { headers: { 'Accept': 'application/json, text/xml;q=0.9', 'User-Agent': 'JobHub-Proxy/1.0' }, cf: { cacheTtl: 300 } });
        return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/json', 'Cache-Control': 'no-store', ...cors } });
      }
      if (path === '/ai' && req.method === 'POST') return json(await ai(await req.json(), env));
      return json({ error: 'Route inconnue' }, 404);
    } catch (e) {
      const status = e.status || 500;
      return json({ error: e.publicMessage || 'Erreur du proxy', detail: status >= 500 ? undefined : e.message }, status);
    }
  }
};

class PublicError extends Error { constructor(status, msg) { super(msg); this.status = status; this.publicMessage = msg; } }
const need = (cond, name) => { if (!cond) throw new PublicError(503, `${name} n’est pas configuré sur ce proxy (variables manquantes).`); };
const qs = o => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== '')).toString();

/* ---------------- Fournisseurs à clé ---------------- */
let ftToken = null; // { value, exp } — cache mémoire de l'isolat
async function franceTravailToken(env) {
  if (ftToken && ftToken.exp > Date.now() + 30e3) return ftToken.value;
  const r = await fetch('https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: qs({ grant_type: 'client_credentials', client_id: env.FT_CLIENT_ID, client_secret: env.FT_CLIENT_SECRET, scope: 'api_offresdemploiv2 o2dsoffre' })
  });
  if (!r.ok) throw new PublicError(502, `France Travail : authentification refusée (HTTP ${r.status}).`);
  const d = await r.json();
  ftToken = { value: d.access_token, exp: Date.now() + (d.expires_in || 1400) * 1000 };
  return ftToken.value;
}
const PROVIDERS = {
  async francetravail(p, env) {
    need(env.FT_CLIENT_ID && env.FT_CLIENT_SECRET, 'France Travail');
    const token = await franceTravailToken(env);
    const params = { motsCles: p.q, commune: p.commune, distance: p.distance, departement: p.departement, region: p.region, typeContrat: p.typeContrat, natureContrat: p.natureContrat, dureeHebdo: p.dureeHebdo, publieeDepuis: p.publieeDepuis, experience: p.experience, range: p.range || '0-149', sort: p.sort };
    const r = await fetch('https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?' + qs(params), { headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
    if (r.status === 204) return new Response(JSON.stringify({ resultats: [] }), { status: 200 });
    return r;
  },
  async adzuna(p, env) {
    need(env.ADZUNA_APP_ID && env.ADZUNA_APP_KEY, 'Adzuna');
    const country = /^[a-z]{2}$/.test(p.country || '') ? p.country : 'fr';
    const page = Math.max(1, Math.min(20, +p.page || 1));
    const params = { app_id: env.ADZUNA_APP_ID, app_key: env.ADZUNA_APP_KEY, what: p.what, where: p.where, distance: p.distance, results_per_page: Math.min(50, +p.results_per_page || 50), max_days_old: p.max_days_old, salary_min: p.salary_min, salary_max: p.salary_max, full_time: p.full_time, part_time: p.part_time, permanent: p.permanent, contract: p.contract, company: p.company, sort_by: p.sort_by, 'content-type': 'application/json' };
    return fetch(`https://api.adzuna.com/v1/api/jobs/${country}/search/${page}?` + qs(params), { headers: { Accept: 'application/json' } });
  },
  async jooble(p, env) {
    need(env.JOOBLE_KEY, 'Jooble');
    const body = { keywords: p.keywords || '', location: p.location || '', radius: p.radius, salary: p.salary, page: p.page || 1, companysearch: p.companysearch };
    return fetch('https://jooble.org/api/' + encodeURIComponent(env.JOOBLE_KEY), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  },
  async reed(p, env) {
    need(env.REED_KEY, 'Reed');
    return fetch('https://www.reed.co.uk/api/1.0/search?' + qs(p), { headers: { Authorization: 'Basic ' + btoa(env.REED_KEY + ':'), Accept: 'application/json' } });
  },
  async usajobs(p, env) {
    need(env.USAJOBS_KEY && env.USAJOBS_EMAIL, 'USAJOBS');
    return fetch('https://data.usajobs.gov/api/search?' + qs(p), { headers: { Host: 'data.usajobs.gov', 'User-Agent': env.USAJOBS_EMAIL, 'Authorization-Key': env.USAJOBS_KEY, Accept: 'application/json' } });
  }
};

/* ---------------- Assistant IA (Claude) ---------------- */
const RULES = `Tu es l'assistant de candidature de JobHub. Règles impératives :
- Réponds en français, de façon claire et structurée, sans Markdown lourd (titres courts, listes simples).
- N'utilise QUE les informations fournies (annonce, CV, profil, question). N'invente jamais de fait sur l'entreprise (taille, chiffres, valeurs, actualité, produits), ni d'expérience, diplôme, chiffre ou compétence que le CV ne mentionne pas.
- Si une information utile manque, écris-le explicitement et laisse un repère entre crochets à compléter, par exemple [à compléter : réalisation chiffrée].
- Ne promets rien sur l'issue d'une candidature. Pas de données personnelles supplémentaires.`;
const TASKS = {
  letter: d => `Rédige une lettre de motivation (${d.length === 'court' ? 'environ 180' : d.length === 'long' ? 'environ 400' : 'environ 280'} mots, ton ${d.tone || 'professionnel'}) pour l'annonce ci-dessous, en t'appuyant uniquement sur le CV et le profil.`,
  interview: () => `Prépare l'entretien pour cette annonce : 1) les attentes du poste telles qu'écrites dans l'annonce ; 2) 8 à 10 questions probables, chacune avec des pistes de réponse tirées UNIQUEMENT du CV (ou un repère [à préparer] si le CV ne couvre pas le point) ; 3) les points faibles à anticiper ; 4) 5 questions pertinentes à poser au recruteur ; 5) ce qu'il faut vérifier soi-même sur l'entreprise (sans rien affirmer à son sujet).`,
  compare: () => `Compare ces offres pour le candidat : tableau textuel des différences factuelles (contrat, lieu, mode, salaire s'il est indiqué, niveau), adéquation avec le CV et le profil, informations manquantes à demander, puis une recommandation argumentée et prudente.`,
  cv_review: () => `Analyse ce CV : structure et lisibilité, points forts, manques, formulations à renforcer (avec exemples réécrits sans inventer de faits), mots-clés pertinents pour les métiers visés, et une liste priorisée de 5 améliorations.`,
  help: d => `Réponds à la question du candidat : « ${String(d.question || '').slice(0, 2000)} ». Appuie-toi sur l'annonce, le CV et le profil s'ils sont fournis.`
};
async function ai(d, env) {
  need(env.ANTHROPIC_API_KEY, 'L’assistant IA (ANTHROPIC_API_KEY)');
  const task = TASKS[d.task]; if (!task) throw new PublicError(400, 'Tâche IA inconnue.');
  const parts = [];
  if (d.job) parts.push(`<annonce>\n${String(d.job).slice(0, 12000)}\n</annonce>`);
  if (Array.isArray(d.jobs)) d.jobs.slice(0, 4).forEach((j, i) => parts.push(`<annonce numero="${i + 1}">\n${String(j).slice(0, 8000)}\n</annonce>`));
  if (d.cv) parts.push(`<cv>\n${String(d.cv).slice(0, 20000)}\n</cv>`);
  if (d.profile) parts.push(`<profil>\n${JSON.stringify(d.profile).slice(0, 3000)}\n</profil>`);
  parts.push(task(d));
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
  let msg;
  try {
    msg = await client.messages.stream({
      model: AI_MODEL,
      max_tokens: 16000,
      thinking: { type: 'adaptive' },
      system: RULES,
      messages: [{ role: 'user', content: parts.join('\n\n') }]
    }).finalMessage();
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) throw new PublicError(429, 'Limite de l’API IA atteinte, réessayez dans un instant.');
    if (e instanceof Anthropic.AuthenticationError) throw new PublicError(502, 'Clé Anthropic refusée : vérifiez ANTHROPIC_API_KEY.');
    if (e instanceof Anthropic.APIError) throw new PublicError(502, `Erreur de l’API IA (HTTP ${e.status ?? '?'}).`);
    throw e;
  }
  if (msg.stop_reason === 'refusal') throw new PublicError(422, 'L’IA a refusé de traiter cette demande.');
  const text = msg.content.filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
  return { text, model: msg.model, truncated: msg.stop_reason === 'max_tokens' };
}
