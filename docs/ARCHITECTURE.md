# Architecture et guide détaillé — Mon Volley

Ce document regroupe la documentation technique, les règles métier, le fonctionnement de l'administration locale, la gestion des données et la publication publique. Pour la vue d'ensemble, voir le [README](../README.md). Pour la terminologie (surnom, suffixe, section, semage), voir le [glossaire](../GLOSSARY.md).

---

## 1. Fonctionnalités et règles métier

### Suivi d'équipe et première visite
- **Choix explicite** : la sélection d'équipe se fait via le menu à deux niveaux (niveau/division → équipe) ou sur l'écran d'accueil (*« Bienvenue sur Mon Volley »*) et est mémorisée dans `localStorage`. Parcourir une autre catégorie ou ouvrir un lien `?equipe=` ne remplace jamais l'équipe suivie.
- **Accueil de première visite** : recherche tolérante aux accents et majuscules (école, ville, nom/surnom d'équipe, catégorie dans la langue affichée ou en français) et navigation *Par catégorie* (défaut) ou *Par école* (nom complet d'établissement).
- **Tableau de bord (`Mon équipe`)** : bannière vert forêt avec écusson et pastille de division aux couleurs de l'équipe, rang actuel, fiche de sets et statut face à la finale régionale (*« Dans le Top N »* / *« Hors Top N »* en cours de saison, puis *« Qualifiée »* / *« Non qualifiée »* une fois le dernier tournoi comptant au classement importé).
- **Cartes Dernier / Prochain tournoi** : reliées par un fil chronologique sur grand écran. Affichent date, délai, école hôte (itinéraire Google Maps), section (confirmée dès qu'un horaire est publié, sinon projetée) et liste des matchs (résultats set par set ou heures/terrains/adversaires).

### Classement général et calcul des sections
- **Colonnes triables** : Rang, Équipe, Section, PJ, SG, SP, SG/SJ, PP, PC, PP/PC, Éthique, Pts classement.
- **Historique par tournoi** : le classement de chaque tournoi est conservé ; un sélecteur permet de revoir le classement après un tournoi antérieur.
- **Zone Finale régionale (Top N)** : `N` est extrait de la règle *« Finale régionale »* du calendrier maître (ex. *8 premières équipes au classement* → Top 8 ; `8` par défaut).
- **Section actuelle → projetée** (`computeTeamSections` dans `src/utils.ts`) :
  - Avant le premier tournoi : sections initiales du calendrier maître.
  - Après un tournoi joué : ordre préliminaire corrigé par les finales de section (1re–2e, 3e–4e), puis application de la règle *« Semage saison »* du calendrier (ex. *Progression-régression une/deux équipe(s) par section*).
  - Les sections ne sont affichées qu'à côté du classement le plus récent.

### Tournois et horaires publiés
- **Sélection par défaut** (sans `?tournoi=`) : tournoi du jour → sinon prochain tournoi à venir s'il a lieu dans **7 jours ou moins** → sinon dernier tournoi ayant des résultats → sinon prochain tournoi à venir → sinon premier tournoi de la saison.
- **Tournoi joué** : onglets par section (auto-centrés sur la section de l'équipe suivie), finales de section, classement préliminaire, matchs en cartes (filtre *« Mon équipe seulement »*) ou en grille matricielle RSEQ, lien Google Maps de l'école hôte de la section, et lien vers le PDF officiel du RSEQ.
- **Tournoi à venir sans horaire** : écoles hôtes du calendrier maître avec adresses et liens Google Maps ; lorsque les sections hôtes sont précisées, la carte de l'école de la section projetée est mise en évidence en or et marquée *« Mon équipe »*.
- **Horaire publié** : remplace la liste des écoles hôtes dès son import. Si l'équipe suivie y figure, *« Mon équipe seulement »* est coché par défaut (école, itinéraire, section confirmée ex. *Section B · B2*, matchs avec heure/terrain/adversaire et finales possibles). Décocher affiche le tournoi complet par école hôte et par plage horaire (une colonne par terrain, matchs 2 de 3 signalés). L'horaire laisse sa place aux résultats dès leur import.
- **Format de la saison** : bloc repliable en bas de page (formule, finale régionale, semage, sections initiales).

### Préférences, thèmes et langues
- **Thèmes** (`src/index.css`, `src/preferences.ts`) :
  - **Clair** : palette vert forêt (`#143e37`), sable chaud (`#f3ead6`), ivoire (`#fbf8f1`), or (`#d5a74a`), vert sauge et terre cuite.
  - **Sombre** : déclinaison nocturne construite sur les mêmes teintes (fond `#0b1916`, surfaces `#132924`, texte parchemin à contraste WCAG AA vérifié).
  - **Mise en évidence « Mon équipe »** : l'accent or (`--color-gold`) est utilisé de façon uniforme pour les lignes, cartes et pastilles de l'équipe suivie afin de garantir la lisibilité quelle que soit la couleur de l'école (noir, bourgogne, jaune, blanc) ; les couleurs d'école restent sur `TeamBadge` et la pastille de division.
- **Ordre des noms** (`École` / `Équipe` vs `Équipe` / `École`) : le suffixe reste entre parenthèses sur la première ligne (*Jeanne-Mance (1)* / *Les Panthères* ou *Les Panthères (1)* / *École secondaire Jeanne-Mance*). Les noms identiques ne sont pas répétés ; si deux équipes d'une même division partagent le même nom sportif, l'école est précisée.
- **Langues** (`Français`, `English`, `Español`) : changement immédiat stocké dans `localStorage`, sans changer les URLs. Les catégories d'âge officielles (Atome, Benjamin, Cadet, Juvénile), noms d'écoles, noms d'équipes et PDF source restent dans leur forme d'origine.

### URLs partageables et aperçu d'équipe
- `/{division}/equipe|classement|tournois?equipe={équipe}` — ex. `/benjamin-feminin-d3/tournois?equipe=c-mont-notre-dame`
- `/{division}/tournois?tournoi=AAAA-MM-JJ` — tournoi précis (joué ou à venir)
- `/admin/importer|equipes|ecoles|saisons|parametres` — onglets d'administration (serveur local uniquement)
- `/a-propos` — page À propos
- Les anciennes routes `/resultats` et `/horaire` redirigent vers `/tournois` en conservant `?tournoi=`.
- Un lien avec `?equipe=` affiche la fiche de cette équipe sans modifier l'équipe suivie (les mentions « Mon équipe » deviennent « Cette équipe »).
- Cliquer sur le nom d'une équipe n'importe où ouvre une boîte d'aperçu (école, classement général, dernier tournoi et matchs) sans quitter la page.

### Pied de page : historique des mises à jour et formulaire de contact
- **Dernières mises à jour** (`src/components/UpdatesDialog.tsx`, `src/updates.ts`) : cliquer sur la date de mise à jour dans le pied de page ouvre une modale regroupant les ajouts récents par session (horaires, résultats, classements et calendrier maître via `calendarUpdatedAt`). Par défaut filtrée sur la division suivie/courante (avec bascule vers *Toutes les catégories*), chaque entrée renvoie directement vers la page concernée.
- **Formulaire « Nous écrire »** (`src/components/FeedbackDialog.tsx`) : accessible depuis le pied de page (*Signaler une erreur / envoyer une idée*) et depuis la page `/a-propos`. Joint automatiquement le contexte courant (page, catégorie, équipe) avec un bouton `×` pour le retirer au besoin, et envoie le message vers le Cloudflare Worker `workers/feedback/` (`feedback.monvolley.ca`) qui le transmet via Cloudflare Email Sending avec le courriel optionnel du visiteur en `Reply-To`. Un lien direct `mailto:contact@monvolley.ca` reste disponible en repli.

---

## 2. Administration locale et importation PDF

L'interface `/admin` n'existe que sur le serveur local (`IS_STATIC_SITE === false`) et est protégée par un NIP (défaut `1234`, modifiable dans *Admin → Paramètres* ou via `ADMIN_PIN`).

### Extraction PDF par coordonnées
Les fichiers PDF du RSEQ (exports Excel/LibreOffice) ont souvent un flux de texte dans un ordre arbitraire. `server/pdfExtract.ts` extrait chaque segment de texte avec ses coordonnées `(x, y)` via `pdfjs-dist`, puis `server/pdfParsers.ts` reconstruit :
- **Calendrier maître** : catégories, listes d'équipes, format de saison, sections initiales et tableau des dates/lieux (partitionnement optimal par programmation dynamique pour associer les cellules de dates fusionnées aux bonnes lignes d'écoles hôtes).
- **Horaire de tournoi** : écoles hôtes, sections, têtes de série, matchs par heure/terrain et finales de classement.
- **Classement général** : rang, parties jouées, sets, ratios, points pour/contre, éthique et points de classement.
- **Feuille de résultats** : matrices de ronde préliminaire par section (2 sets par match) et finales de section (2 ou 3 sets).

### Importation depuis le site RSEQ (`server/rseqSource.ts`)
- Le bouton **« Vérifier les nouveaux fichiers »** interroge la médiathèque WordPress du site RSEQ (`/wp-json/wp/v2/media`) pour lister le calendrier maître, les horaires de tournois, les feuilles de résultats et les classements de la saison active (y compris ceux retirés de la page volleyball).
- **Reconnaissance des fichiers** :
  - Calendrier maître : ex. `Master-Calendrier-Saison-26-27.pdf` (y compris V2/V3 ou mise à jour à la même URL ; une autre saison est refusée).
  - Horaires : `Horaire-{CODE}-{jour}-{mois}.pdf` (variantes acceptées : `Horaires`, `V2-…`, `_V3`, `N1`, `AT`). Seuls les tournois à venir sans résultats sont proposés ; les tournois des 14 prochains jours sans horaire publié sont signalés. L'import associe les équipes existantes sans en créer.
  - Résultats : `Resultats-{CODE}-{jour}-{mois}.pdf`.
  - Classements : `{CODE}-Classement-apres-{N}e-tournoi.pdf` (le nom du fichier prime sur le titre interne du PDF).
- **Repli** : si la médiathèque est inaccessible, les URLs de résultats/classements sont déduites du calendrier, les horaires sont cherchés sur la page volleyball et le calendrier est vérifié à son adresse courante (`RSEQ_BASE_URL` permet de cibler un autre site régional).
- **Import manuel** : section repliable *« Importer un PDF manuellement »* avec écran de révision/édition avant sauvegarde.

### Écoles, équipes et suffixes
- Les équipes héritent par défaut du nom et des couleurs de leur école ; seules les distinctions (suffixes ex. `1`, `3A`, `Maely`, ou couleurs surchargées) sont stockées sur l'équipe.
- **Équipes** et **Écoles** disposent d'une barre de recherche + filtres avec compteur et bouton *« Réinitialiser les filtres »*. La fusion de deux équipes (*« Fusionner deux équipes »*) réconcilie deux variantes d'une même division en transférant résultats, classements et alias.
- Au démarrage et lors d'une restauration, les anciens noms personnalisés d'équipes liées à une école sont automatiquement normalisés en suffixes + alias PDF.

---

## 3. Architecture des fichiers

```text
src/                     # Frontend React 19 + Vite + Tailwind CSS 4
├── App.tsx              # Coquille, en-tête, onglets, résolution des routes
├── router.ts            # URL ↔ onglet, division, équipe, tournoi
├── api.ts               # /api/* (local) ou data.json (site publié)
├── site.ts              # IS_STATIC_SITE, BASE_PATH, CONTACT_EMAIL, FEEDBACK_ENDPOINT
├── seo.ts               # Mise à jour dynamique des balises <head>
├── updates.ts           # Collecte et regroupement des mises à jour récentes
├── utils.ts             # Seuil finale régionale, sections projetées, helpers
├── preferences.ts       # Langue, thème, ordre des noms (localStorage)
├── i18n.ts              # Contexte React + formats locaux (dates, heures, ratios)
├── messages.ts          # Libellés FR/EN/ES du site public
├── adminMessages.ts     # Libellés FR/EN/ES de l'administration
├── rseqLabels.ts        # Traduction des règles reconnues du calendrier RSEQ
├── scrollers.ts         # Défilement horizontal avec fondu latéral
└── components/          # DashboardView, StandingsView, TournamentsView, ResultsView,
                         # TournamentScheduleView, AboutView, AdminView, RseqImportPanel,
                         # DataManagementPanel, TeamChooser, TeamPicker, TeamPreviewDialog,
                         # UpdatesDialog, FeedbackDialog…

server/                  # API Express 5 et outils CLI (tsx)
├── index.ts             # Routes /api/data et /api/admin/*, sert dist/ en prod
├── store.ts             # Saisons, imports, équipes, écoles, migrations
├── fsStore.ts           # Chemins de données et écritures atomiques
├── history.ts           # Snapshots compressés et dédupliqués
├── pdfExtract.ts        # Extraction texte + coordonnées (pdfjs-dist)
├── pdfParsers.ts        # Parseurs calendrier, horaire, classement, résultats
├── rseqSource.ts        # Découverte des PDF publiés sur le site RSEQ
├── rseqCheck.ts         # Vérification CLI / GitHub Actions (rapport & issue)
├── exportPublic.ts      # Génération de dist-public/ (data.json, HTML SEO, sitemap, CNAME)
├── defaultSchools.ts    # Catalogue initial d'écoles
└── seed.ts, dataCli.ts  # Scripts npm run seed et npm run data

shared/                  # Code partagé client + serveur
├── types.ts             # Modèle de données complet
├── normalize.ts         # Normalisation, dates FR, appariement écoles/équipes
├── routes.ts            # Slugs et constantes d'URL
├── language.ts          # Langues supportées
└── seo.ts               # Métadonnées SEO par page (SITE_NAME, descriptions)

tests/                   # Tests unitaires (node:test via tsx)
docs/                    # ARCHITECTURE.md + audit-volleyball-2026-2027.html
public/                  # Favicons et og-image.jpg (1200 × 630)
samples/                 # 3 PDF d'exemple pour npm run seed
workers/feedback/        # Cloudflare Worker d'envoi de rétroaction (feedback.monvolley.ca)
.github/workflows/       # rseq-check.yml (vérification planifiée)
```

---

## 4. Données locales, saisons et historique

Toutes les données sont enregistrées en JSON dans `data/` :

```text
data/
├── config.json                  # Région, NIP admin (ignoré par Git)
├── schools.json                 # Écoles partagées entre toutes les saisons
├── seasons/
│   ├── index.json               # Liste des saisons et saison active
│   └── 2026-2027/
│       ├── divisions.json       # Calendrier maître (catégories, dates, sections, PDF source)
│       ├── teams.json
│       ├── standings.json       # Un classement par catégorie et par tournoi
│       ├── schedules/           # Horaires publiés (un fichier par tournoi)
│       ├── tournaments/         # Résultats (un fichier par tournoi)
│       └── imports.json         # Journal des imports (exclu du site public)
└── history/                     # Versions compressées et dédupliquées (ignoré par Git)
```

- **Saisons** (*Admin → Saisons & versions*) : une seule saison est active à la fois ; les précédentes restent consultables/réactivables.
- **Historique automatique** : chaque écriture (import, édition, changement de saison, restauration, ou modification manuelle détectée sur disque) enregistre un snapshot complet (500 versions conservées par défaut, réglable via `VOLLEYSCORE_HISTORY_LIMIT`). Les écritures sont atomiques (fichier temporaire + renommage) avec annulation automatique en cas d'échec.
- **Audit des équipes** : voir [docs/audit-volleyball-2026-2027.html](audit-volleyball-2026-2027.html) (à ouvrir dans un navigateur) pour les 38 fiches d'écoles, sources et propositions de couleurs/noms.

### Commandes CLI utiles

```bash
# Historique et snapshots (arrêter le serveur local avant une restauration)
npm run data -- list              # 30 dernières versions (list 100 pour plus)
npm run data -- restore 12        # Restaure la version #12
npm run data -- snapshot "Avant nettoyage"

# Vérifier les nouveaux PDF sur le site RSEQ sans rien modifier
npm run data -- check

# Réinitialiser un dossier vide avec les 3 PDF d'exemple de samples/
npm run seed
```

### Variables d'environnement

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `PORT` | `3001` | Port du serveur Express local / production |
| `ADMIN_PIN` | `1234` *(ou `data/config.json`)* | NIP d'accès à `/admin` |
| `VOLLEYSCORE_DATA_DIR` | `./data` | Dossier des fichiers JSON locaux |
| `VOLLEYSCORE_HISTORY_LIMIT` | `500` | Nombre maximal de snapshots conservés |
| `VOLLEYSCORE_SITE_URL` | `https://monvolley.ca/` | URL publique (liens canoniques, sitemap, `CNAME`, base path) |
| `VITE_FEEDBACK_URL` | `https://feedback.monvolley.ca` | Endpoint du Worker de rétroaction (surcharge utile en dev local) |
| `RSEQ_BASE_URL` | `https://ce.rseq.ca` | Site régional RSEQ interrogé pour les nouveaux PDF |

---

## 5. Publication publique, SEO et automatisation

### Déploiement GitHub Pages (`npm run deploy`)
`npm run build:public` compile le frontend en mode statique (`vite build --mode static`) puis exécute `server/exportPublic.ts` pour générer `dist-public/` :
- `data.json` : export de la saison active sans le journal d'imports ni la configuration admin.
- Une page HTML dédiée par catégorie, onglet et `/a-propos` (pour répondre `200` avec les bonnes balises Open Graph / titre / description sur les hébergeurs statiques), plus `404.html` en repli.
- `sitemap.xml`, `robots.txt` et `CNAME`.

`npm run deploy` pousse `dist-public/` sur la branche `gh-pages` de `origin`. Pour tester localement avant de publier : `npm run build:public && npm run preview:public` (`http://localhost:4173/`).

Pour un déploiement sans domaine personnalisé (PowerShell) :
```powershell
$env:VOLLEYSCORE_SITE_URL = "https://<utilisateur>.github.io/volleyscore/"
npm run deploy
```

### Vérification automatique RSEQ (GitHub Actions)
Le workflow `.github/workflows/rseq-check.yml` tourne toutes les 3 heures (`cron: '17 */3 * * *'`) et après chaque push dans `data/` sur `main`. Il exécute `npm run data -- check --issue` :
- Il n'importe rien automatiquement : s'il détecte de nouveaux PDF ou des mises à jour, il ouvre ou met à jour l'issue GitHub *« Nouveaux PDF du RSEQ à importer »*.
- Après import dans l'admin local, commit + push de `data/` et `npm run deploy`, la vérification suivante referme l'issue automatiquement. Si le site RSEQ est temporairement inaccessible (scan incomplet), l'issue ouverte n'est ni fermée ni réduite.
- Note : GitHub désactive les crons après 60 jours sans activité sur le dépôt (réactivable dans l'onglet **Actions**).

### Worker de rétroaction Cloudflare (`workers/feedback/`)
Le formulaire *« Nous écrire »* poste en JSON sur `https://feedback.monvolley.ca`, servi par un Cloudflare Worker utilisant le binding `send_email` (forfait gratuit Cloudflare Email Sending vers une adresse de destination vérifiée). Voir [workers/feedback/README.md](../workers/feedback/README.md) pour le déploiement (`npx wrangler deploy` et secret `TO_EMAIL`).

### Référencement (SEO)
- Les métadonnées et le nom du site (`SITE_NAME`) se trouvent dans `shared/seo.ts`. L'image d'aperçu social est `public/og-image.jpg` (1200 × 630) ; le [Sharing Debugger Facebook](https://developers.facebook.com/tools/debug/) permet de rafraîchir son cache.
- Pour l'indexation initiale : valider le domaine dans Google Search Console (soumettre `https://monvolley.ca/sitemap.xml`) et importer le site dans Bing Webmaster Tools.
