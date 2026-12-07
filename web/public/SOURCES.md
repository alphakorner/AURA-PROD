# JobHub — Fiches techniques des sources d’offres d’emploi

Recherches effectuées en décembre 2026 sur la documentation officielle de chaque service. Les conditions changent : vérifiez-les avant un usage commercial.

**Légende des catégories**

1. API officielles gratuites et accessibles
2. API officielles nécessitant une inscription
3. Flux RSS et flux publics autorisés
4. Flux partenaires et agrégateurs
5. Connecteurs accessibles sous conditions
6. Sources non accessibles ou interdites

« Direct » signifie un appel depuis le navigateur. Si le service n’autorise pas le CORS, JobHub passe automatiquement par le relais du proxy, sinon la source est marquée « Bloqué (CORS) » ; un test réel se lance depuis la page **Sources API**. « Proxy » signifie que la clé reste dans le Worker (`worker.js`).

---

## Sources intégrées

### France Travail — API Offres d’emploi v2 · catégorie 2 · proxy

| Champ | Valeur |
|---|---|
| Documentation | https://francetravail.io/data/api/offres-emploi |
| Disponibilité | data.gouv.fr indique (déc. 2026) que l’API n’est plus exposée sur francetravail.io pendant une revue des conditions de réutilisation. Les comptes déjà habilités peuvent continuer à l’utiliser ; les nouveaux inscrits doivent attendre. |
| Accès | Inscription sur francetravail.io, création d’une application, abonnement à « Offres d’emploi v2 » |
| Authentification | OAuth2 client credentials, realm `/partenaire`, scope `api_offresdemploiv2 o2dsoffre` |
| Clés | `FT_CLIENT_ID`, `FT_CLIENT_SECRET` |
| Prix | Gratuit |
| Limites | 10 appels par seconde ; 150 résultats par page (`range`) |
| Pays | France (métropole et DOM) |
| Types d’offres | Toutes : CDI, CDD, intérim (MIS), saisonnier, libéral, alternance (`natureContrat` E2/FS) |
| Recherche géographique | Commune (code INSEE) + `distance` en km, département, région |
| Détail | Description complète, salaire, expérience, formations, compétences, coordonnées GPS |
| Redirection | `origineOffre.urlOrigine`, sinon la fiche candidat.francetravail.fr |

### Adzuna — catégorie 2 · proxy

| Champ | Valeur |
|---|---|
| Documentation | https://developer.adzuna.com/docs/search |
| Accès | Inscription gratuite → `app_id` + `app_key` |
| Clés | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` |
| Prix | Gratuit (usage non commercial) ; contacter Adzuna pour un usage commercial |
| Limites | Quota par défaut de l’ordre de 250 requêtes/jour (affiché dans le tableau de bord développeur) ; 50 résultats par page |
| Pays | gb, us, at, au, be, br, ca, ch, de, es, fr, in, it, mx, nl, nz, pl, sg, za |
| Types d’offres | Agrégateur tous secteurs (dont agences d’intérim), `permanent`, `contract`, `full_time`, `part_time` |
| Géographie | `where` + `distance` (km), coordonnées GPS des offres |
| Détail | Extrait de description seulement → JobHub l’indique et renvoie vers l’annonce |
| Redirection | `redirect_url` (obligatoire), mention « Jobs by Adzuna » |
| Particularité | `salary_is_predicted` : JobHub affiche alors « estimation de la source » |

### Jooble — catégorie 2 · proxy

| Champ | Valeur |
|---|---|
| Documentation | https://jooble.org/api/about |
| Accès | Clé gratuite sur demande (formulaire) |
| Clé | `JOOBLE_KEY` |
| Limites | Environ 100 requêtes/jour par clé par défaut ; HTTP 429 au-delà |
| Pays | Environ 70 pays (domaines régionaux), dont la France |
| Paramètres | `keywords`, `location`, `radius` (0/4/8/16/26/40/80 km), `salary`, `page`, `companysearch` |
| Détail | Extrait (`snippet`) seulement |
| Redirection | `link` (lien de suivi Jooble) |

### Reed — catégorie 2 · proxy · désactivée par défaut

Documentation : https://www.reed.co.uk/developers/jobseeker. Clé gratuite (`REED_KEY`), authentification Basic. Couverture : Royaume-Uni. Filtres permanent / contract / temp / temps plein / temps partiel, salaire, distance.

### USAJOBS — catégorie 2 · proxy · désactivée par défaut

Documentation : https://developer.usajobs.gov. Clé gratuite + e-mail déclaré (`USAJOBS_KEY`, `USAJOBS_EMAIL`). Couverture : emplois publics fédéraux des États-Unis, avec dates de clôture fiables.

### Remotive — catégorie 1 · direct

Documentation : https://github.com/remotive-com/remote-jobs-api. Sans clé.

- **Couverture :** offres 100 % télétravail, dans le monde.
- **Conditions :** lien vers l’annonce Remotive, mention de la source, offres publiées avec 24 h de décalage, pas de redistribution vers d’autres sites d’emploi.

### Remote OK — catégorie 1 · direct

Documentation : https://remoteok.com/api. Sans clé.

- **Couverture :** télétravail, surtout la tech.
- **Format :** le premier élément de la réponse est la mention légale, que JobHub ignore.
- **Conditions :** mention « Remote OK » et lien direct vers l’annonce obligatoires.

### Arbeitnow — catégorie 1 · direct

Documentation : https://www.arbeitnow.com/blog/job-board-api. Sans clé, pagination.

- **Couverture :** Europe, surtout l’Allemagne, et télétravail.
- **Conditions :** gratuit ; pour un usage commercial, contacter l’éditeur.

### Jobicy — catégorie 1 · direct

Documentation : https://github.com/Jobicy/remote-jobs-api. Sans clé.

- **Paramètres :** `count` (jusqu’à 100), `geo`, `industry`, `tag`.
- **Couverture :** télétravail, offres des 7 derniers jours.
- **Conditions :** au plus une synchronisation automatique par heure (c’est pourquoi les alertes JobHub sont au minimum horaires), Jobicy cité comme source, URL canonique conservée.

### Himalayas — catégorie 1 · direct

Documentation : https://himalayas.app/docs/remote-jobs-api. Sans clé (une clé gratuite donne 60 requêtes/min et 10 000/jour).

- **Endpoints :** `/jobs/api/search?q&country&page`, plus un endpoint de vérification `/jobs/api/companies/:co/jobs/:slug` (200 = active, 410/404 = expirée) utilisé par « Vérifier maintenant ».
- **Conditions :** crédit visible, candidature via `applicationLink`, pas de redistribution vers d’autres agrégateurs ni de balisage JobPosting.

### The Muse — catégorie 1 · direct · désactivée par défaut

Documentation : https://www.themuse.com/developers/api/v2. Sans clé (une clé facultative augmente le quota). Couverture : surtout les États-Unis.

### Pages carrières (ATS) — catégorie 1 · direct, par entreprise

API publiques prévues pour afficher les offres d’une entreprise sur des sites tiers. Vous ajoutez les entreprises dans **Entreprises**.

| ATS | Endpoint | Doc |
|---|---|---|
| Greenhouse | `boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true` | https://developers.greenhouse.io/job-board.html |
| Lever | `api.lever.co/v0/postings/{entreprise}?mode=json` | https://github.com/lever/postings-api |
| Ashby | `api.ashbyhq.com/posting-api/job-board/{org}` | https://developers.ashbyhq.com/docs/public-job-posting-api |
| SmartRecruiters | `api.smartrecruiters.com/v1/companies/{id}/postings` | https://developers.smartrecruiters.com/docs/posting-api |
| Recruitee | `{entreprise}.recruitee.com/api/offers/` | https://docs.recruitee.com/reference/offers |

Le meilleur indicateur de validité est qu’une offre soit toujours publiée par l’ATS : « Vérifier maintenant » relit la page carrières.

### Géographie — geo.api.gouv.fr (Etalab)

API publique sans clé, avec CORS ouvert : communes (nom, code postal, centre GPS), départements, régions et recherche inverse par coordonnées. Elle sert à l’autocomplétion du lieu, au calcul des distances et à « Autour de moi ».

---

## Sources documentées, non intégrées

| Source | Cat. | Raison |
|---|---|---|
| Careerjet / Optioncarriere | 4 | API d’affiliation : identifiant partenaire, et adresse IP + user-agent de l’utilisateur final exigés. Intégrable dans le proxy après inscription. |
| La bonne alternance (api.apprentissage.beta.gouv.fr) | 2 | API publique de l’État pour l’alternance, jeton sur demande. Prochaine intégration conseillée. |
| data.gouv.fr — « Offres d’emploi diffusées à France Travail » | 3 | Jeu de données trimestriel sous Licence Ouverte : utile pour des statistiques, pas pour une recherche en direct (offres périmées). |
| Talent.com, Jobijoba | 4 | Flux réservés aux partenaires commerciaux. |
| EURES | 5 | Échanges réservés aux membres et partenaires du réseau. |
| EURAXESS, Choisir le service public, APEC | 5 | Pas d’API publique documentée. |
| Workable, Personio | 5 | Flux publics par entreprise (widget JSON, XML) : à ajouter après test, Personio nécessite le relais. |
| Workday, SuccessFactors | 5 | Endpoints internes non documentés : non utilisés. |
| StepStone, Totaljobs, Xing | 5 | API clients/partenaires. |
| Agences d’intérim (Adecco, Manpower, Randstad, Crit, Synergie, Start People, Proman, Supplay, Actual, Partnaire, Samsic, Expectra, Robert Half, Hays, Michael Page…) | 4 | Aucune API publique. Leurs offres sont largement multidiffusées et remontent via France Travail, Adzuna et Jooble. Pas de scraping. |
| Indeed | 6 | API de recherche publique fermée ; CGU interdisant l’extraction automatisée. |
| LinkedIn Jobs | 6 | Pas d’API de recherche publique ; scraping interdit par les CGU (et poursuivi en justice). |
| Glassdoor | 6 | API publique fermée. |
| Welcome to the Jungle, HelloWork, Meteojob, Monster, Cadremploi, Keljob, JobTeaser, StudentJob, Leboncoin Emploi, SimplyHired | 6 | Pas d’API publique de recherche ; extraction non autorisée par leurs CGU. |

**Pourquoi pas de scraping ?** En France et dans l’UE, extraire un site contre ses conditions d’utilisation expose à des poursuites. Les motifs possibles sont la violation contractuelle des CGU, l’atteinte au droit sui generis des bases de données (art. L342-1 du CPI) et, dès que des données personnelles sont collectées (noms de recruteurs, par exemple), un manquement au RGPD. JobHub n’utilise donc que des API et des flux autorisés.

---

## Ajouter une source

1. Écrire un connecteur dans `api.js` avec `def({...})` : identifiant, catégorie, mode, `search(query, ctx)` qui renvoie des `makeJob(...)`.
2. Si une clé est nécessaire, l’ajouter dans `PROVIDERS` de `worker.js`, puis la déclarer avec `wrangler secret put`.
3. Si la source bloque le CORS, ajouter son hôte à `RELAY_HOSTS` dans `worker.js`.
4. Ajouter sa fiche dans ce document.
- geo/land.json : Natural Earth 50m land (domaine public), coordonnées arrondies.
