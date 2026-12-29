# VolleyScore — Suivi Volleyball Scolaire (RSEQ)

Application web complète pour suivre son équipe de volleyball scolaire (secondaire, Québec / RSEQ Cantons-de-l'Est) tout au long de la saison et des tournois.

## Fonctionnalités

- **Classement général** : Tableau complet (PJ, SG, SP, SG/SJ, PP, PC, PP/PC, Éthique, Pts classement, Total) avec démarcation visuelle de la zone de qualification (Top 8 / Top 4).
- **Suivi de mon équipe** : Sélection de l'équipe suivie dans un menu à deux niveaux (niveau/division, ex. *Benjamin Féminin D3*, puis équipe), mémorisée localement. Interface colorée aux couleurs de l'équipe avec nom de l'école, rang actuel, statut de qualification pour la finale régionale, prochain tournoi et récapitulatif du dernier tournoi.
- **Résultats des tournois** : Feuilles par section (A, B, C…), finales de section (1re–2e et 3e–4e), matchs préliminaires en cartes (filtrables par équipe) ou en grille matricielle RSEQ.
- **Horaire des prochains tournois** : Calendrier complet de la saison et du CRS (Championnat régional scolaire), écoles hôtes avec adresses vérifiées et liens directs **Google Maps**.
- **Administration protégée par NIP** :
  - Importation locale de fichiers PDF (**Calendrier maître**, **Classement général**, **Résultats de tournoi**) via extraction par coordonnées (`pdfjs-dist`) avec **écran de révision et correction manuelle** avant sauvegarde.
  - Gestion des écoles (adresses, villes, couleurs, alias) et des équipes (noms, couleurs, écoles, fusion de variantes de noms RSEQ).
  - Sauvegarde locale en fichiers JSON dans le dossier `data/` (facile à lire et versionner avec Git).
- **Liens partageables** : chaque onglet a sa propre URL (boutons Précédent/Suivant, rechargement et partage de lien) :
  - `/{division}/equipe|classement|resultats|horaire?equipe={équipe}` — ex. `/benjamin-feminin-d3/resultats?equipe=c-mont-notre-dame`
  - `/ecoles`, `/admin`
  - `/` redirige vers la dernière division/équipe suivie.

## Démarrage rapide

```bash
npm install
npm run seed   # Importe les 3 PDF d'exemple dans data/*.json
npm run dev    # Démarre l'API (port 3001) + le frontend Vite (port 5173)
```

Ouvrez ensuite `http://localhost:5173`.

- **NIP administrateur par défaut** : `1234` (modifiable dans **Admin → Paramètres** ou via la variable d'environnement `ADMIN_PIN`).

## Production

```bash
npm run build
npm start      # Sert l'API et le site compilé sur http://localhost:3001
```
