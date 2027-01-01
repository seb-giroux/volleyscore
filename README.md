# Mon Volley — Suivi Volleyball Scolaire (RSEQ)

Application web complète pour suivre son équipe de volleyball scolaire (secondaire, Québec / RSEQ Cantons-de-l'Est) tout au long de la saison et des tournois.

## Fonctionnalités

- **Suivi de mon équipe** : Sélection de l'équipe suivie dans un menu à deux niveaux (niveau/division, ex. *Benjamin Féminin D3*, puis équipe), mémorisée localement. Seul un choix explicite dans ce menu (ou sur l'accueil lors d'une première visite) change l'équipe suivie. La bannière de l'équipe (avec son écusson et sa pastille de division aux couleurs de l'équipe) affiche son école, son rang, sa fiche de sets et sa position face à la zone de qualification pour la finale régionale : « Dans le Top N » ou « Hors Top N » jusqu'au dernier tournoi de la saison, puis « Qualifiée » ou « Non qualifiée » une fois le classement de ce tournoi importé. Deux cartes de même présentation résument le dernier tournoi et le prochain (reliées par un fil chronologique sur grand écran) : la date et le délai, l'école hôte, la section, puis les matchs, une rangée chacun. La carte du dernier tournoi donne la position finale dans la section (selon la finale jouée, sinon le rang des préliminaires). « Mes résultats » donne pour chaque match son résultat (sets gagnés-perdus), l'adversaire et le pointage de chaque set, finale comprise. La carte du prochain tournoi indique la section projetée et les écoles hôtes prévues avec leur adresse et l'itinéraire. Dès que l'équipe figure dans l'horaire publié, elle indique sa section confirmée et son école hôte, et « Mon horaire » liste les heures, les terrains et les adversaires.
- **Première visite** : aucune équipe n'est choisie d'office. L'accueil (« Bienvenue sur Mon Volley ») propose une recherche (école, ville, nom ou surnom d'équipe, catégorie; sans accents ni majuscules) et deux façons de parcourir : *Par catégorie* par défaut (niveau → division → équipes) ou *Par école* (école → ses équipes). Les écoles y portent leur nom complet (ex. *Collège Mont Notre-Dame* plutôt que *Le Mont*) pour être reconnues du premier coup d'œil. Un message confirme l'équipe suivie. Sur le classement et les tournois, un bandeau invite à choisir son équipe, ou à revenir à la sienne si elle ne joue pas dans la catégorie affichée : parcourir une autre catégorie ne remplace plus l'équipe suivie.
- **Classement général** : Tableau complet (Rang, Équipe, Section, PJ, SG, SP, SG/SJ, PP, PC, PP/PC, Éthique, Pts classement), triable par colonne, avec démarcation visuelle de la zone de qualification et légende sous le tableau. Le classement de chaque tournoi est conservé : un sélecteur permet de revoir le classement après un tournoi précédent. Le bouton « PDF du RSEQ » ouvre le classement officiel affiché.
  - **Zone Finale régionale (Top N)** : N est le premier nombre de la règle « Finale régionale » du calendrier maître (ex. *8 premières équipes au classement* → Top 8; 8 par défaut).
  - **Section** (catégories à plusieurs sections) : section au dernier tournoi → section projetée au prochain. Le nombre d'équipes qui montent ou descendent vient de la règle « Semage saison » du calendrier (ex. *Progression-régression deux équipes* → 2); l'ordre dans la section est le rang préliminaire, corrigé par les finales de section. Avant le premier tournoi, ce sont les sections initiales du calendrier.
- **Tournois** : une bande chronologique de tous les tournois de la saison et du CRS (Championnat régional scolaire), avec leur date et leur état (résultats disponibles, prochain, terminé, à venir). Par défaut : le tournoi du jour, sinon le prochain tournoi s'il a lieu dans 7 jours ou moins, sinon le dernier avec résultats, sinon le prochain.
  - Tournoi joué : feuilles par section (A, B, C…), finales de section (1re–2e et 3e–4e) avec le pointage de chaque set, matchs préliminaires en cartes (option « Mon équipe seulement ») ou en grille matricielle RSEQ. Le lien Google Maps indique uniquement le lieu de la section sélectionnée. Le bouton « PDF du RSEQ » ouvre la feuille de résultats officielle du tournoi. Sur mobile, ces deux liens se trouvent sous les boutons de section.
  - Tournoi à venir : délai, section projetée de l'équipe suivie (prochain tournoi), écoles hôtes avec adresses vérifiées et liens directs **Google Maps**. Dès que le calendrier maître précise les sections de chaque école hôte (« Section A et B » plutôt que « Section x et x »), l'école de la section projetée est mise en évidence en or et marquée « Mon équipe » (comme la ligne et les matchs de l'équipe suivie dans le classement, les résultats et l'horaire).
  - **Horaire publié** : dès que l'horaire du tournoi est importé, il remplace la liste des écoles hôtes. Si l'équipe suivie y figure, « Mon équipe seulement » est coché par défaut : **Horaire des matchs** affiche son école (itinéraire), sa section confirmée (ex. *Section B · B2*), ses matchs (heure, terrain, adversaire) et ses finales de section possibles (1re–2e ou 3e–4e place). Décochez le filtre pour voir tout le tournoi : un onglet par école hôte (celle de l'équipe suivie présélectionnée), les sections et leurs équipes, et les matchs par heure, une colonne par terrain, avec les matchs 2 de 3 indiqués. Le bouton « PDF du RSEQ » ouvre l'horaire officiel. L'horaire laisse sa place aux résultats dès qu'ils sont importés.
  - **Format de la saison** (bloc repliable en bas de page) : formule de classement, finale régionale, semage et sections initiales.
- **Préférences** (bouton en haut à droite, mémorisées dans le navigateur) : thème Clair (palette vert forêt, sable chaud, ivoire et or), Sombre (déclinaison nocturne vert forêt et parchemin à contraste vérifié WCAG AA) ou Système (par défaut), et ordre d'affichage des équipes — nom d'école en premier par défaut (nom court s'il existe, ex. *Le Salésien*, puis *Les Spartiates*) ou nom d'équipe en premier (ex. *Les Spartiates*, puis *École secondaire Le Salésien*). Le [suffixe](GLOSSARY.md) reste entre parenthèses sur la première ligne : *Jeanne-Mance (1)* puis *Les Panthères* avec le nom d'école en premier, ou *Les Panthères (1)* puis *École secondaire Jeanne-Mance* avec le nom d'équipe en premier. Sans nom sportif, la forme *Jeanne-Mance (1)* est gardée. Les noms identiques ne sont pas répétés. Si deux équipes d'une même division affichent le même nom sportif, l'horaire et le récapitulatif des matchs précisent leur école.
- **Langue** : dans **Préférences → Langue**, choisissez **Français** (par défaut), **English** ou **Español**. Le changement est immédiat, sans quitter la page ni changer d’équipe ou de tournoi. Le choix est enregistré dans ce navigateur, indépendamment de la langue du système. La recherche accepte la catégorie en français ou dans la langue affichée.
 - Les dates, les heures, les statistiques, les règles reconnues du calendrier et les libellés de l’administration locale suivent la langue choisie. Les noms officiels des catégories d’âge (Atome, Benjamin, Cadet, Juvénile), les écoles, les équipes, les PDF et les données saisies restent dans leur forme d’origine. Les textes libres, les journaux et certains diagnostics techniques peuvent rester en français.
 - Les liens ne changent pas. Les pages HTML publiées et les aperçus de liens restent en français par défaut ; le titre et la description s’adaptent à la langue du visiteur dans le navigateur.
- **À propos** (onglet après « Tournois ») : auteurs, source des données (RSEQ), mention de site indépendant (aucune affiliation au RSEQ, informations sans garantie, noms appartenant à leurs propriétaires), avertissement sur les risques d’erreur dans les traductions réalisées avec l’IA et lien vers ce dépôt pour toute demande ou rétroaction (issues GitHub).
- **Date de mise à jour** (pied de page, sur toutes les pages) : moment du dernier import de la saison active — résultats, classement, horaire ou calendrier (`dataUpdatedAt`, calculé par le serveur). Le site publié se rabat sur sa date de publication si aucun import n'a d'horodatage.
- **Administration protégée par NIP** (onglet « Admin » après « À propos », ou directement via `/admin`; absente du site publié) :
  - Importation locale de fichiers PDF, repliée sous « Importer un PDF manuellement » pour les fichiers absents du site RSEQ (**Calendrier maître**, **Horaire de tournoi**, **Classement général**, **Résultats de tournoi**) via extraction par coordonnées (`pdfjs-dist`) avec **écran de révision et correction manuelle** avant sauvegarde (l'horaire se révise sans modification : écoles et équipes reconnues, matchs, notes du PDF).
  - **Fichiers publiés sur le site RSEQ** : le bouton « Vérifier les nouveaux fichiers » liste le calendrier maître, les horaires des tournois, toutes les feuilles de résultats et tous les classements de la saison à partir de la médiathèque WordPress du site RSEQ (/wp-json/wp/v2/media), y compris ceux retirés de la page volleyball. Le calendrier maître (ex. Master-Calendrier-Saison-26-27.pdf) est reconnu à son nom, même publié à une nouvelle adresse (V2, V3…) ou remplacé à la même adresse (date de modification plus récente que l'import); un calendrier d'une autre saison est refusé. Son import met à jour l'horaire, les sections et les écoles hôtes de chaque tournoi, et résume les changements (ex. « 2 tournois modifiés »); il est présenté comme une mise à jour jusqu'à ce qu'il ait été importé une première fois par ce bouton. Chaque horaire de tournoi (Horaire-{CODE}-{jour}-{mois}.pdf, ex. Horaire-BFD4-17-janvier.pdf; variantes acceptées : Horaires, V2-…, _V3, N1, AT pour atome) est associé à sa catégorie et à la date du tournoi au calendrier; seuls les tournois à venir sans résultats sont proposés (les autres sont marqués « Tournoi passé »), et les tournois des 14 prochains jours dont l'horaire n'est pas encore publié sont listés. Son import associe les équipes de l'horaire aux équipes existantes, sans en créer. Chaque feuille de résultats (Resultats-{CODE}-{jour}-{mois}.pdf, ex. Resultats-AFD3-12-decembre.pdf) est associée à sa catégorie et à son tournoi du calendrier; chaque classement ({CODE}-Classement-apres-{N}e-tournoi.pdf, ex. BFD4-N1-Classement-apres-3e-tournoi.pdf) à sa catégorie et au numéro du tournoi — le nom du fichier l'emporte sur le titre du PDF, que le RSEQ oublie parfois de mettre à jour. Les nouveaux fichiers et les corrections (-1, -V2, publication plus récente) sont présélectionnés et s'importent en un clic, ou un par un avec révision. Si la médiathèque est inaccessible, les adresses des résultats et des classements sont déduites du calendrier, les horaires sont cherchés sur la page volleyball, et le calendrier maître n'est vérifié qu'à son adresse actuelle (RSEQ_BASE_URL permet de changer de site régional). La même recherche tourne aussi toutes les 3 heures sur GitHub et vous avertit des fichiers à importer (voir [Vérification automatique](#vérification-automatique-des-nouveaux-pdf-du-rseq)).
  - Gestion des écoles (surnom, nom d'équipe, adresses, villes, couleurs, alias) et des équipes (suffixes, couleurs, écoles, fusion de variantes de noms RSEQ). Dans **Équipes**, saisir uniquement le suffixe (ex. `1`, `3A`, `Maely`) pour voir un aperçu. Modifier le surnom de l'école met à jour toutes ses équipes avec suffixe. Une équipe sans école conserve un nom autonome.
  - **Équipes** et **Écoles** partagent une barre de recherche et de filtres avec le nombre de résultats. **Équipes** affiche par défaut toutes les équipes de la saison, sans filtre de catégorie ni d’école. Les cartes sont triées par ordre alphabétique du nom affiché puis, à nom égal, selon l’ordre du menu des catégories. « Réinitialiser les filtres » efface la recherche et les sélections de la page. « Fusionner deux équipes » reste réservé à une même catégorie, indépendamment de l’école et de la recherche. Les deux éditeurs gardent les actions et les erreurs visibles ; Échap ferme la fenêtre hors sauvegarde.
  - Pour importer un PDF au clavier, ouvrir « Importer un PDF manuellement » avec Entrée, puis utiliser Tab après le type de PDF. Pour les fichiers RSEQ, chaque groupe indique le nombre de fichiers sélectionnés ; une case partiellement cochée signale une sélection incomplète.
  - Au démarrage et à la restauration d'une version, les anciens noms personnalisés des équipes associées à une école sont convertis en suffixes et conservés comme alias PDF. Les identifiants ne changent pas. Les nouveaux imports extraient aussi le suffixe à partir des noms et alias de l'école.
  - Sauvegarde locale en fichiers JSON dans le dossier `data/` (facile à lire et versionner avec Git).
  - **Saisons & versions** : plusieurs saisons conservées (une seule active), classements gardés pour chaque tournoi, et historique complet des versions avec restauration en un clic (voir [Données](#données-saisons-et-historique)).
- **Liens partageables** : chaque onglet a sa propre URL (boutons Précédent/Suivant, rechargement et partage de lien) :
  - `/{division}/equipe|classement|tournois?equipe={équipe}` — ex. `/benjamin-feminin-d3/tournois?equipe=c-mont-notre-dame`
  - `/{division}/tournois?tournoi=AAAA-MM-JJ` — un tournoi précis de la saison (joué ou à venir)
  - `/admin/importer|equipes|ecoles|saisons|parametres` — onglets de l'administration (`/admin` ouvre « Importations RSEQ »)
  - `/a-propos` — page « À propos »
  - `/` mène à l'équipe suivie, ou à l'accueil de choix d'équipe lors d'une première visite; une adresse incomplète (ex. `/tournois` ou `/benjamin-feminin-d3`) est complétée automatiquement. Un lien avec `?equipe=` affiche la page de cette équipe sans changer l'équipe suivie : « Mon équipe » mène toujours à l'équipe suivie et les mentions « Mon équipe » de la page deviennent « Cette équipe ». Les anciennes adresses `/resultats` et `/horaire` mènent à `/tournois` (en gardant `?tournoi=`).
  - Un clic sur le nom d'une équipe (classement, résultats, horaires, sections, page d'équipe ou aperçu) ouvre un aperçu de son école, de son classement général actuel et de son dernier tournoi disputé (date, section, position et matchs joués), sans quitter la page ni modifier l'équipe suivie. « Voir la fiche complète » mène à la page de l'équipe. Le lien reste partageable et peut s'ouvrir dans un nouvel onglet.

## Démarrage rapide

```bash
npm install
npm run dev    # Démarre l'API (port 3001) + le frontend Vite (port 5173)
```

Ouvrez ensuite `http://localhost:5173`. Les données de la saison sont versionnées dans `data/` : rien à importer pour démarrer. Pour les mettre à jour : **Admin → Importations RSEQ → Vérifier les nouveaux fichiers**.

- **NIP administrateur par défaut** : `1234` (modifiable dans **Admin → Paramètres** ou via la variable d'environnement `ADMIN_PIN`).
- `npm run seed` importe les 3 PDF d'exemple de `samples/` (calendrier, un classement, une feuille de résultats). À réserver à un dossier de données vide (ex. avec `VOLLEYSCORE_DATA_DIR`) : sur les données existantes, il remplace ce classement et ces résultats par des versions sans lien vers le PDF du RSEQ.
- `npm run typecheck` vérifie les types du frontend et du serveur.

## Structure du code

```text
src/                     # Frontend React 19 + Vite + Tailwind CSS 4
├── App.tsx              # En-tête, onglets, choix de la vue selon l'URL
├── router.ts            # URL ↔ onglet, division, équipe, tournoi
├── api.ts               # /api/* (serveur local) ou data.json (site publié)
├── site.ts              # IS_STATIC_SITE, BASE_PATH
├── seo.ts               # Titre, description et adresse canonique de la page affichée (<head>)
├── utils.ts             # Seuil de la finale régionale, sections projetées, contraste des couleurs
├── preferences.ts       # Langue, thème et ordre des noms (localStorage)
├── i18n.ts              # Contexte React et formats locaux (dates, heures, rangs, ratios)
├── messages.ts          # Libellés FR/EN/ES du site ; adminMessages.ts pour l’administration
├── rseqLabels.ts        # Affichage multilingue des règles reconnues du calendrier
├── scrollers.ts         # Défilement horizontal (onglets, bande des tournois)
└── components/          # Une vue par onglet (DashboardView, StandingsView, TournamentsView,
                         # AboutView, AdminView) + ResultsView, TournamentScheduleView, RseqImportPanel…
server/                  # API Express 5 et scripts (exécutés avec tsx)
├── index.ts             # Routes /api/data et /api/admin/*, sert dist/ en production
├── store.ts             # Saisons, imports, équipes, écoles, migration de l'ancien format
├── fsStore.ts           # Dossier de données et écritures atomiques
├── history.ts           # Historique des versions
├── pdfExtract.ts        # Extraction du texte des PDF par coordonnées (pdfjs-dist)
├── pdfParsers.ts        # Calendrier maître, horaire, classement, feuille de résultats
├── rseqSource.ts        # Recherche des PDF publiés sur le site du RSEQ
├── rseqCheck.ts         # Vérification automatique : rapport et issue GitHub (npm run data -- check)
├── exportPublic.ts      # Site public (data.json, pages HTML, sitemap.xml, robots.txt, CNAME)
├── defaultSchools.ts    # Écoles par défaut
└── seed.ts, dataCli.ts  # npm run seed, npm run data
shared/                  # Commun au client et au serveur : types, slugs d'URL, normalisation
                         # (noms, dates françaises, association des noms RSEQ aux écoles et équipes),
                         # textes pour les moteurs de recherche (seo.ts)
public/                  # Icônes et image d'aperçu des liens, copiées telles quelles dans le build
samples/                 # PDF d'exemple pour npm run seed
.github/workflows/       # rseq-check.yml : vérification planifiée du site RSEQ
```

## Données, saisons et historique

**[Audit des noms et couleurs des équipes 2026-2027](docs/audit-volleyball-2026-2027.html)** — Ouvrez ce rapport HTML dans un navigateur pour consulter les 38 fiches, les sources et les propositions. Les valeurs « Actuel » précèdent les corrections du 29 décembre 2026 (groupes A, B et C).

Toutes les données sont des fichiers JSON dans `data/` :

```text
data/
├── config.json                  # Région, NIP (non versionné dans Git)
├── schools.json                 # Écoles (partagées par toutes les saisons)
├── seasons/
│   ├── index.json               # Liste des saisons + saison active
│   └── 2026-2027/
│       ├── divisions.json       # Calendrier maître (catégories, dates, sections, PDF source)
│       ├── teams.json
│       ├── standings.json       # Un classement par catégorie ET par tournoi
│       ├── schedules/           # Horaires publiés : un fichier par tournoi
│       │   └── benjamin-feminin-d4__2027-01-17.json
│       ├── tournaments/         # Résultats : un fichier par tournoi
│       │   └── benjamin-feminin-d3__2026-12-12.json
│       └── imports.json         # Journal des PDF importés
└── history/                     # Versions sauvegardées (non versionné dans Git)
```

- **Saisons** (*Admin → Saisons & versions*) : une seule saison est active (affichée sur le site, cible des imports). « Créer et activer » démarre une saison vide; les saisons précédentes restent intactes et peuvent être réactivées, renommées, ou supprimées si elles sont vides.
- **Historique des versions** : chaque import, modification, changement de saison ou restauration enregistre automatiquement une version complète des données (fichiers compressés et dédupliqués dans `data/history/`). Une modification faite directement dans les fichiers est aussi détectée et enregistrée (« Modifications externes ») avant la prochaine écriture.
  - **Restaurer** une version remet *toutes* les données dans cet état. L'état actuel reste dans l'historique : une restauration s'annule en restaurant la version précédente.
  - **Point de sauvegarde** : crée une version nommée manuellement (ex. avant un gros import).
  - Les écritures sont atomiques (fichier temporaire puis renommage) et une opération qui échoue à mi-chemin est annulée automatiquement.
  - Les 500 dernières versions sont conservées (`VOLLEYSCORE_HISTORY_LIMIT`).
- **En ligne de commande** (utile si l'application ne démarre plus, ex. fichier JSON corrompu) — arrêtez d'abord le serveur :

  ```bash
  npm run data -- list            # 30 dernières versions (list 100 pour plus)
  npm run data -- restore 12      # Restaure la version #12
  npm run data -- snapshot "Avant nettoyage"
  ```

- L'ancien format (fichiers directement dans `data/`, ou un seul `tournaments.json` par saison) est migré automatiquement au démarrage vers `data/seasons/<saison>/` et un fichier par tournoi.
- `VOLLEYSCORE_DATA_DIR` permet d'utiliser un autre dossier de données.
- L'historique est sur le même disque que les données : copiez régulièrement le dossier `data/` ailleurs (clé USB, nuage) pour vous protéger d'une panne de disque.

## Production

```bash
npm run build
npm start      # Sert l'API et le site compilé sur http://localhost:3001 (variable PORT pour changer)
```

## Publication publique (GitHub Pages)

L'administration reste sur votre ordinateur. `npm run deploy` génère un site public en lecture seule dans `dist-public/` et le pousse sur la branche `gh-pages` du remote `origin`. Ce site n'a ni serveur, ni administration, ni journal des imports : seulement un `data.json` avec la saison active.

Mise en place, une seule fois (le plan gratuit de GitHub exige un dépôt public ; `data/config.json` (NIP) et `data/history/` ne sont pas versionnés) :

```bash
gh repo create volleyscore --public --source . --remote origin --push
npm run deploy
gh api -X POST "repos/{owner}/{repo}/pages" -f "source[branch]=gh-pages" -f "source[path]=/"
```

Le site est ensuite accessible à https://monvolley.ca/ (la première mise en ligne peut prendre quelques minutes). Ce domaine personnalisé pointe vers GitHub Pages depuis le DNS du registraire, et `npm run deploy` publie le fichier `CNAME` correspondant. Une fois le certificat émis par GitHub, cochez **Enforce HTTPS** dans **Settings → Pages**.

Mise à jour après un tournoi : importez les PDF dans l'administration locale, puis lancez `npm run deploy`. Le pied de page du site indique la date du dernier import. Si une publication contient des erreurs, restaurez une version antérieure des données (voir plus haut), puis republiez.

- Aperçu local avant de publier : `npm run build:public`, puis `npm run preview:public` (http://localhost:4173/).
- L'adresse publique vient de `VOLLEYSCORE_SITE_URL` (par défaut `https://monvolley.ca/`). Elle sert aux liens canoniques, au sitemap, aux aperçus de liens, au fichier `CNAME` et au chemin de base du site. Sans domaine personnalisé (PowerShell) : `$env:VOLLEYSCORE_SITE_URL = "https://<utilisateur>.github.io/volleyscore/"`. Changez le domaine avec cette variable plutôt que seulement dans les paramètres GitHub : `npm run deploy` remplace toute la branche `gh-pages`, y compris le `CNAME`.
- Une page HTML est générée pour chaque catégorie, chaque onglet et la page « À propos », avec son propre titre et sa propre description : les liens partagés répondent normalement et affichent un aperçu. `404.html` sert de repli pour les autres adresses.
- Le même dossier `dist-public/` peut être publié ailleurs (Cloudflare Pages, Netlify) en définissant `VOLLEYSCORE_SITE_URL` sur la bonne adresse.

### Vérification automatique des nouveaux PDF du RSEQ

Le workflow GitHub Actions `.github/workflows/rseq-check.yml` fait la même recherche que « Vérifier les nouveaux fichiers » toutes les 3 heures et après chaque push de `data/` sur `main`, en comparant le site du RSEQ à ces données. Il n'importe rien. Pour le lancer tout de suite : onglet **Actions → Vérification RSEQ → Run workflow**.

- Quand des fichiers sont à importer (nouveaux ou mises à jour), il ouvre l'issue « Nouveaux PDF du RSEQ à importer », assignée au propriétaire du dépôt : GitHub vous avertit par courriel et dans l'application mobile (selon vos [paramètres de notification](https://github.com/settings/notifications)). Une seule issue reste ouverte : elle est tenue à jour, et un commentaire signale chaque fichier publié depuis.
- Pour importer : `git pull`, **Admin → Importations RSEQ → Vérifier les nouveaux fichiers**, révision et import, puis commit et push de `data/` et `npm run deploy`. Le push relance la vérification, qui ferme l'issue.
- La même vérification sur votre ordinateur, sans rien modifier : `npm run data -- check`.
- Si une vérification échoue (ex. site du RSEQ inaccessible), GitHub envoie un courriel d'échec à la dernière personne qui a modifié la ligne `cron` du workflow.
- GitHub peut retarder une vérification planifiée et désactive les vérifications après 60 jours sans activité dans le dépôt (un courriel prévient avant) : réactivez-les dans l'onglet **Actions**. Changez la fréquence avec la ligne `cron` (heure UTC).

### Référencement (Google, Bing)

Chaque page publiée a un titre, une description, des mots-clés, une adresse canonique et un aperçu pour les réseaux sociaux (Facebook, Messenger, Teams). En navigation, l'application met ces informations à jour (le nom de l'équipe sur la page d'une équipe). Les textes et le nom du site (`SITE_NAME`, « Mon Volley ») sont dans `shared/seo.ts`. Le nom est aussi écrit dans l'image d'aperçu `public/og-image.jpg` (1200 × 630) : refaites-la s'il change. Facebook garde les aperçus en cache ; son [Sharing Debugger](https://developers.facebook.com/tools/debug/) les rafraîchit. `sitemap.xml` liste l'accueil, « À propos », les pages de chaque catégorie et chaque équipe, avec la date du dernier import ; `robots.txt` l'indique aux moteurs de recherche.

À faire une seule fois, après la mise en ligne :

1. [Google Search Console](https://search.google.com/search-console) : ajoutez une propriété de type « Domaine » `monvolley.ca` et validez-la avec l'enregistrement DNS TXT proposé (chez le registraire du domaine). Dans « Sitemaps », envoyez `https://monvolley.ca/sitemap.xml`. L'outil « Inspection de l'URL » permet ensuite de demander l'indexation de l'accueil.
2. [Bing Webmaster Tools](https://www.bing.com/webmasters) : importez le site depuis Search Console. L'index de Bing sert aussi à DuckDuckGo et Yahoo.

Après un changement de domaine (ex. de volleydescantons.com à monvolley.ca), GitHub Pages ne sert plus l'ancien domaine : redirigez-le (301) vers la nouvelle adresse chez son registraire, puis utilisez l'outil « Changement d'adresse » de Search Console depuis la propriété de l'ancien domaine.

L'indexation prend de quelques jours à quelques semaines. Les liens vers le site depuis d'autres sites (écoles, pages Facebook d'équipes ou de parents) aident le plus à le faire apparaître dans les résultats.
