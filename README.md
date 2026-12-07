# JobHub

Plateforme personnelle de recherche d’emploi. Elle interroge en parallèle des API d’offres officielles et publiques, fusionne et dédoublonne les résultats, et vous aide à suivre vos candidatures. Elle comprend un tableau Kanban, des notes, des relances, un calendrier d’entretiens et des alertes, ainsi qu’une analyse de CV locale et un assistant IA facultatif.

Application statique (HTML, CSS et JavaScript en modules ES, sans étape de build), prête pour GitHub Pages. Un proxy Cloudflare Worker gratuit et **facultatif** garde les clés secrètes hors du navigateur. L’interface est entièrement construite avec la bibliothèque **AK Design** : la base est le tableau de bord `sq-dashboard-4`, et la liste des composants utilisés figure plus bas.

---

## Version 2 — application Next.js (dossier `web/`)

Le site publié est désormais l'application de `web/` : **Next.js 16 (export statique) + React 19 + three.js**.
Le workflow « Collecte des offres » la construit puis la publie avec `jobs.json` (Settings → Pages → Source : **GitHub Actions**).
Les fichiers à la racine (`index.html`, `app.js`…) sont la v1, gardée comme moteur de référence.

- **Accueil** : globe 3D WebGL (AK `global-presence`), chiffres réels de la collecte, recherche, métiers, mur d'offres en défilement (AK `gal-defilement-vertical`), dernières offres, accès express.
- **Navigation** : barre pilule en verre (AK `nav-pill-glass`), sous-onglets (AK `ui-tabs-slide`), barre mobile à bulle (AK `nav-tabbar-bubble`).
- **Candidature express** : pile de cartes à glisser (AK `uselayouts-accessible-action`), métiers (AK `form-tags-input`), lettre/e-mail/CV prêts, envoi validé par toi.
- **Pages outils** (recherche, détail, suivi, IA, CV, alertes, paramètres…) : moteur v1 (`web/lib/legacy.js`) affiché dans la nouvelle coque.
- Globe : terres Natural Earth (domaine public) servies par le site (`web/public/geo/land.json`).

Développement local :

```bash
cd web && npm install
npx next dev            # http://localhost:3000
NEXT_PUBLIC_BASE_PATH=/AURA-PROD npx next build   # export dans web/out
```

## Ce qui fonctionne réellement

| Fonction | État |
|---|---|
| Recherche multi-sources sans clé (Remotive, Remote OK, Arbeitnow, Jobicy, Himalayas, The Muse, pages carrières Greenhouse, Lever, Ashby, SmartRecruiters et Recruitee) | ✅ Directement depuis le navigateur. Si une source refuse le CORS, elle est signalée « Bloqué (CORS) » ou passe par le relais du proxy s’il est configuré. |
| France Travail, Adzuna, Jooble | ✅ Avec vos clés, dans les Secrets GitHub (collecte automatique) ou dans le proxy. Sans clé, l’interface l’indique clairement. |
| Reed, USAJOBS | ✅ Uniquement avec le proxy. |
| Couverture France locale (CDI, CDD, intérim près de chez vous) | ⚠️ Elle dépend de France Travail, Adzuna et Jooble, donc du proxy. Sans proxy, les résultats sont surtout des offres en télétravail ou internationales. |
| Fusion, dédoublonnage (en gardant toutes les sources d’origine), tri, filtres avancés, suggestions de lieux (geo.api.gouv.fr) | ✅ |
| Détection des offres expirées | ✅ Selon la date de clôture fournie par la source, l’âge de l’offre, ou une re-vérification réelle (« Vérifier maintenant ») quand la source le permet. |
| Favoris, offres masquées, historique, entreprises suivies | ✅ Stockés localement. |
| Candidatures : Kanban glisser-déposer, statuts personnalisables, notes, relances, entretiens, export `.ics` | ✅ |
| Alertes : recherches surveillées, notifications dans l’application et notifications du navigateur (si autorisées) | ✅ Tant qu’un onglet JobHub est ouvert. Le premier passage sert de référence et ne déclenche donc pas d’alerte sur les offres déjà présentes. |
| Alertes par e-mail ou push quand l’application est fermée | 🏗️ Architecture prête (table `alerts` dans `supabase-schema.sql`, point d’extension dans `data.js`) mais **non active** : il faut un serveur planifié. |
| Import de CV PDF, DOCX ou TXT, plusieurs versions, analyse locale (compétences, contact, score de correspondance, compétences manquantes) | ✅ 100 % local. pdf.js et mammoth sont chargés depuis jsDelivr à la première importation. |
| Assistant IA (lettre de motivation, préparation d’entretien, comparaison d’offres, revue de CV) | ✅ Avec le proxy et la clé `ANTHROPIC_API_KEY`. Chaque envoi est précédé d’un écran qui montre exactement ce qui part et demande votre accord. Sans proxy, des modèles locaux sont générés à partir des seules données réelles, avec des champs « [à compléter] ». |
| Thème sombre ou clair, couleurs, nom et logo personnalisables | ✅ |
| Installation (PWA), navigation mobile en barre du bas | ✅ Le service worker ne met en cache que l’interface, jamais les offres. |
| Synchronisation entre appareils | 🏗️ Schéma Supabase fourni ; non branché. Utilisez Export/Import JSON dans Paramètres. |

**Non intégrés, et volontairement :** Indeed, LinkedIn, Welcome to the Jungle, HelloWork, Monster, Glassdoor et les sites des agences d’intérim n’ont pas d’API publique de recherche, et leurs CGU interdisent l’extraction automatisée. JobHub ne les simule pas. Le détail figure dans [SOURCES.md](SOURCES.md).

---

## Démarrage local

Les modules ES exigent un serveur HTTP (pas d’ouverture en `file://`) :

```bash
cd jobhub
python3 -m http.server 8080
# puis http://localhost:8080
```

## Publication sur GitHub Pages

1. Créez un dépôt (par exemple `jobhub`) et poussez tous les fichiers **à la racine**.
2. Dans le dépôt, ouvrez **Settings → Pages → Build and deployment**, choisissez **Deploy from a branch**, branche `main`, dossier `/ (root)`.
3. L’application est servie à `https://<votre-login>.github.io/jobhub/`.
4. Mettez à jour l’URL dans `index.html` (`canonical`, `og:url`), `sitemap.xml` et `robots.txt`.

Les fichiers du Worker (`worker.js`, `wrangler.toml`, `package.json`, `.dev.vars.example`) peuvent rester dans le dépôt : ils ne contiennent aucun secret et ne sont pas utilisés par la page.

## Collecte automatique avec GitHub Actions (recommandé, sans Worker)

Les navigateurs bloquent les appels directs vers plusieurs API d'offres (CORS ; Himalayas le documente explicitement), et les clés ne doivent jamais être dans la page. JobHub fait donc collecter les offres **par les serveurs de GitHub** :

- `collect.mjs` interroge les sources toutes les 6 h (workflow `.github/workflows/collect.yml`) et écrit `jobs.json`, qui contient les réponses réelles des API et leur date ;
- le site lit `jobs.json` sur son propre domaine (aucun blocage), puis filtre et trie dans le navigateur ;
- le même workflow publie le site sur GitHub Pages.

**À faire une seule fois :**
1. Rendre le dépôt public (GitHub Pages gratuit) : Settings → General → Danger Zone → Change visibility.
2. Settings → Pages → Build and deployment → Source : **GitHub Actions**.
3. Onglet Actions → « Collecte des offres » → **Run workflow** (ou attendez le prochain passage).
4. Pour les offres locales en France : créez une clé gratuite sur https://developer.adzuna.com/signup, puis ajoutez `ADZUNA_APP_ID` et `ADZUNA_APP_KEY` dans Settings → Secrets and variables → Actions. `JOOBLE_KEY`, `FT_CLIENT_ID` et `FT_CLIENT_SECRET` sont aussi pris en charge.
5. Lieux et mots-clés collectés : `collect.config.json`.

Sans clé, la collecte récupère Remotive, Remote OK, Arbeitnow, Jobicy et Himalayas (télétravail et international). Les quotas des sources sont respectés : une collecte toutes les 6 h.

## Candidature express (mode catégories)

Page **Candidature express** : choisissez des catégories (commerce, responsable, formateur…) et un lieu. Chaque catégorie devient une alerte. Pour chaque offre correspondante, JobHub prépare la lettre (modèle local ou IA après votre accord), l'e-mail si l'annonce contient une adresse, et votre CV à joindre. Vous validez l'envoi en un clic, puis la candidature passe en « Envoyée » avec une relance à 7 jours. L'envoi n'est jamais automatique : aucune plateforme n'offre d'API de candidature et leurs CGU interdisent les candidatures envoyées par un robot. Le CV ne quitte pas votre navigateur.

## Proxy Cloudflare Worker (facultatif)

Il sert à trois choses : garder les clés secrètes côté serveur, relayer les sources qui bloquent le CORS (liste blanche d’hôtes) et appeler l’IA.

```bash
npm install
npx wrangler login
# Domaines autorisés à appeler le proxy (séparés par des virgules)
#   → modifier ALLOWED_ORIGINS dans wrangler.toml, ex. https://alphakorner.github.io
npx wrangler secret put ACCESS_TOKEN          # recommandé : jeton aléatoire long
npx wrangler secret put FT_CLIENT_ID          # puis chaque clé dont vous disposez
npx wrangler secret put FT_CLIENT_SECRET
npx wrangler secret put ADZUNA_APP_ID
npx wrangler secret put ADZUNA_APP_KEY
npx wrangler secret put JOOBLE_KEY
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler deploy
```

Dans JobHub, ouvrez **Paramètres → Proxy** et collez l’URL `https://jobhub-proxy.<compte>.workers.dev` ainsi que la valeur d’`ACCESS_TOKEN`, puis cliquez sur **Tester**. Le plan gratuit de Cloudflare Workers autorise 100 000 requêtes par jour.

Pour développer en local : copiez `.dev.vars.example` en `.dev.vars` (ce fichier est ignoré par git), remplissez-le, puis lancez `npx wrangler dev`.

> Sécurité : aucune clé n’est présente dans le JavaScript public. Le jeton `ACCESS_TOKEN` est stocké dans votre navigateur ; il protège seulement votre proxy contre l’usage par des tiers, ce n’est pas une clé d’API. Il n’est jamais exporté.

## Clés à obtenir

| Variable | Service | Où l’obtenir | Coût |
|---|---|---|---|
| `FT_CLIENT_ID`, `FT_CLIENT_SECRET` | France Travail — Offres d’emploi v2 | https://francetravail.io (créer une application et s’abonner à l’API). ⚠️ En décembre 2026, data.gouv.fr indique que l’API n’est plus ouverte aux nouvelles inscriptions pendant une revue des conditions ; les comptes déjà habilités fonctionnent. | Gratuit |
| `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` | Adzuna | https://developer.adzuna.com/signup | Gratuit (non commercial) |
| `JOOBLE_KEY` | Jooble | https://jooble.org/api/about | Gratuit |
| `REED_KEY` | Reed (Royaume-Uni) | https://www.reed.co.uk/developers/jobseeker | Gratuit |
| `USAJOBS_KEY`, `USAJOBS_EMAIL` | USAJOBS (États-Unis) | https://developer.usajobs.gov/apirequest/ | Gratuit |
| `ANTHROPIC_API_KEY` | Assistant IA (modèle `claude-opus-5-5`) | https://console.anthropic.com → API Keys | Facturé à l’usage |
| `ACCESS_TOKEN` | Protection du proxy | À générer vous-même, par exemple `openssl rand -hex 32` | — |

Les sources sans clé ne demandent rien.

## Personnaliser la marque

- **Paramètres → Identité** : nom, initiales du logo, slogan, couleur principale et secondaire, appliqués immédiatement et mémorisés.
- **Logo de l’application installée** : remplacez `icon.svg` (carré, fond plein conseillé) et adaptez `name` / `theme_color` dans `manifest.webmanifest`.
- **Couleur avant chargement** : `theme.js` applique le thème et les couleurs enregistrés avant le premier affichage, ce qui évite un flash de couleur.

## Confidentialité et RGPD

- Toutes vos données (recherches, favoris, candidatures, notes, CV) restent **dans votre navigateur** (IndexedDB et localStorage). Aucun compte n’est requis et aucun traceur ni outil de statistiques n’est utilisé.
- Les recherches sont envoyées directement aux sources que vous activez, ou à votre propre proxy.
- **Le CV n’est jamais transmis** sans action explicite : chaque envoi à l’IA ouvre un écran qui affiche le contenu exact à envoyer et exige votre confirmation. Le consentement « IA » peut être retiré à tout moment.
- La géolocalisation n’est utilisée que sur demande (« Autour de moi ») et après consentement.
- **Paramètres → Données** : export JSON complet, import et suppression totale.
- Si vous ouvrez JobHub à d’autres personnes, vous devenez responsable de traitement : ajoutez des mentions légales et une politique de confidentialité, et signez un DPA avec Anthropic si l’IA est utilisée.

## Architecture

```
index.html            Coquille : barre latérale, en-tête, centre de notifications, barre mobile, consentements
theme.js              Thème et couleurs avant le premier affichage (respect de la CSP, aucun script inline)
styles.css            Code AK Design repris à l’identique + couche d’assemblage JobHub
icons.js              Icônes AK Design
ui.js                 Composants AK Design (menus, panneaux, toasts, onglets, curseur, tags, zone de dépôt, Kanban, calendrier…)
data.js               Modèle, stockage, filtres, dédoublonnage, correspondance CV, alertes, export/import
api.js                Connecteurs de sources, catalogue, recherche parallèle, vérification, lecture de CV
app.js                Routeur et les 15 pages
sw.js, manifest.webmanifest, icon.svg   PWA
worker.js, wrangler.toml, package.json, .dev.vars.example   Proxy Cloudflare (facultatif)
supabase-schema.sql   Schéma prêt pour une synchronisation future (RLS par utilisateur)
robots.txt, sitemap.xml, llms.txt       Référencement
SOURCES.md            Fiche technique de chaque source et classement en 6 catégories
```

Les 15 pages sont : Accueil, Recherche, Résultats, Détail, Entreprises, Favoris, Candidatures, Calendrier, Assistant IA, Analyse CV, Alertes, Historique, Profil, Paramètres et Sources API.

Le routeur fonctionne par hash (`#/resultats?s=…`), ce qui le rend compatible avec GitHub Pages sans configuration. La requête de recherche est encodée dans l’URL, une recherche est donc partageable et rejouable.

## Composants AK Design utilisés

| Zone | Élément | Composant | Réserves |
|---|---|---|---|
| Coquille | Barre latérale, en-tête, cartes, tableaux, boutons, champs, menus, panneaux | `AlphaKorner/sq-dashboard-4` | Base de tout le site |
| Fond | Halo animé | `AlphaKorner/bg-aurora` | Animation désactivée si `prefers-reduced-motion` |
| Cartes d’offre | Effet de lumière au survol | `AlphaKorner/card-spotlight` | — |
| Mobile | Barre de navigation du bas | `AlphaKorner/nav-tabbar-bubble` | 5 entrées |
| Chargement | Squelettes de cartes | `AlphaKorner/load-skeleton-card` | — |
| Retours | Toasts | `AlphaKorner/ui-toast-stack` | — |
| Notifications | Centre de notifications | `AlphaKorner/ovl-notif-center` | Onglets : toutes, non lues, alertes, relances |
| Consentements | Bandeau | `AlphaKorner/ovl-cookie-consent` | Adapté aux choix géolocalisation, IA et notifications (aucun cookie) |
| Onglets | Onglets glissants | `AlphaKorner/ui-tabs-slide` | — |
| Filtres | Rayon et salaire | `AlphaKorner/ui-range-slider` | — |
| Filtres et profil | Mots-clés, compétences | `AlphaKorner/form-tags-input` | — |
| CV | Zone de dépôt | `AlphaKorner/form-dropzone` | La progression affichée est celle de la vraie lecture locale |
| Réglages | Interrupteurs | `AlphaKorner/ui-switch-trio` | Variante pilule |
| Candidatures | Kanban | `AlphaKorner/sq-task-management` | Glisser-déposer, statuts personnalisés |
| Calendrier | Calendrier mensuel | `reui-calendar` | — |

## Limites connues

- Les sources sans clé couvrent surtout le **télétravail et l’international**. Pour une couverture France complète, il faut le proxy avec France Travail, Adzuna et Jooble.
- Adzuna et Jooble ne renvoient qu’un **extrait** de l’annonce. La page Détail le signale et renvoie vers l’offre complète.
- Les quotas gratuits sont limités (par exemple Adzuna environ 250 requêtes par jour et Jooble environ 100). JobHub respecte les réponses 429 (pause de la source jusqu’au délai indiqué) ; évitez des alertes trop fréquentes.
- Les alertes ne tournent que lorsqu’un onglet est ouvert, sans serveur planifié.
- L’analyse de CV locale repose sur des règles (dictionnaire de compétences) et n’est pas un modèle de langue. Les PDF scannés (images) ne sont pas lus, faute d’OCR.
- Le comportement CORS d’une source peut changer : la page **Sources API** permet de tester chaque source en conditions réelles.

## Journal des modifications

**2.0.0 — 7 décembre 2026** : refonte complète en Next.js + three.js (globe 3D, navigation pilule, mur d'offres animé, express en cartes), nouvelle mise en page et nouveau parcours.

**1.1.0 — 7 décembre 2026**
- Collecte automatique des offres par GitHub Actions (`collect.mjs`, `jobs.json`) : plus besoin du Worker.
- Mode catégories et candidature express.
- Recherche en français élargie aux termes équivalents (vendeur ↔ sales, formateur ↔ trainer…) ; le télétravail ouvert depuis la France est inclus dans les recherches locales.

**1.0.0 — 7 décembre 2026**
- Première version : 15 pages, 6 sources directes sans clé, 5 ATS de pages carrières, 5 sources via le proxy.
- Dédoublonnage multi-sources, détection d’expiration, alertes, Kanban, calendrier et export `.ics`.
- Analyse de CV locale (PDF, DOCX, TXT), assistant IA avec consentement explicite.
- Interface 100 % AK Design, thèmes sombre et clair, PWA.
