# Mon Volley

Application web permettant aux parents, athlètes et entraîneurs de suivre une équipe de volleyball scolaire secondaire du **RSEQ Cantons-de-l'Est** tout au long de la saison (classement général, résultats par section, horaires des matchs et écoles hôtes). Le site public en lecture seule est publié à [monvolley.ca](https://monvolley.ca/).

## Fonctionnement interne

Mon Volley fonctionne en **deux modes** autour des mêmes fichiers JSON versionnés dans `data/` :

```text
PDF officiels du RSEQ (calendrier, horaires, résultats, classements)
        │
        ▼  Extraction locale par coordonnées (pdfjs-dist) + révision dans /admin
   data/ (JSON versionnés par saison + historique local)
        │
        ├── Mode local (dev / admin) : API Express 5 (/api/*) + frontend React
        └── Mode public (monvolley.ca) : build statique (dist-public/) avec data.json
            et pages HTML pré-générées pour le SEO, publié sur GitHub Pages
```

- **Frontend** : React 19, TypeScript, Vite et Tailwind CSS 4. Interface multilingue (FR / EN / ES), thèmes clair et sombre, URLs partageables par catégorie/équipe/tournoi et choix d'équipe mémorisé dans le navigateur.
- **Backend & import PDF** : serveur Express 5 (exécuté avec `tsx`) qui sert l'administration protégée par NIP, interroge le site RSEQ pour détecter les nouveaux PDF, extrait les tableaux par position `(x, y)` sans API externe et écrit les fichiers JSON de façon atomique avec snapshots d'historique.
- **Publication & veille** : un script d'export génère le site statique sans administration ni serveur (`dist-public/`), un Cloudflare Worker (`workers/feedback/`) achemine les messages du formulaire de rétroaction vers `contact@monvolley.ca`, et une action GitHub vérifie régulièrement si de nouveaux PDF RSEQ sont à importer.

## Structure du projet

- `src/` — Application frontend React (`App.tsx`, routeur, i18n, préférences, thèmes et vues dans `components/`).
- `server/` — Serveur Express, parseurs PDF (`pdfExtract.ts`, `pdfParsers.ts`), veille RSEQ, stockage JSON/historique et export statique (`exportPublic.ts`).
- `shared/` — Types, normalisation/appariement des écoles et équipes, routes et métadonnées SEO partagés entre client et serveur.
- `data/` — Données locales de la saison active et des écoles en JSON (prêtes à l'emploi dès le clonage).
- `public/` — Favicons et image d'aperçu social (`og-image.jpg`).
- `tests/` — Tests unitaires (`node:test`).
- `docs/` — Documentation détaillée ([ARCHITECTURE.md](docs/ARCHITECTURE.md)) et audit des équipes.
- `samples/` — Exemples de PDF RSEQ pour tester l'import (`npm run seed`).
- `workers/feedback/` — Cloudflare Worker recevant les messages du formulaire « Nous écrire » (`feedback.monvolley.ca`).
- `.github/workflows/` — Veille automatisée des nouveaux PDF sur le site du RSEQ.

## Démarrage rapide

```bash
npm install
npm run dev          # Lance l'API (port 3001) et Vite (port 5173) → http://localhost:5173
```

Les données de la saison sont déjà dans `data/`. Pour accéder à l'administration locale (`/admin`), le NIP par défaut est `1234` (modifiable dans *Admin → Paramètres* ou via `ADMIN_PIN`).

### Commandes courantes

```bash
npm run typecheck    # Vérifie les types (client + serveur)
npx tsx --test "tests/*.test.ts"  # Exécute les tests unitaires
npm run build        # Compile le frontend (dist/) et le serveur (dist-server/)
npm start            # Lance le serveur compilé sur http://localhost:3001
npm run build:public # Génère le site statique public dans dist-public/
npm run deploy       # Génère et publie dist-public/ sur GitHub Pages
```

## Pour aller plus loin

- **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** — Règles métier détaillées (sections projetées, tournois, thèmes), fonctionnement des parseurs PDF et de la veille RSEQ, format complet de `data/`, commandes CLI (`npm run data`), variables d'environnement, déploiement GitHub Pages et SEO.
- **[GLOSSARY.md](GLOSSARY.md)** — Vocabulaire du volleyball scolaire (surnom, suffixe, section, semage, bris d'égalité).
