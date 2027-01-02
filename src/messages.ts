import type { Translate } from '../shared/language.js';
import { SITE_NAME } from '../shared/seo.js';

export function messages(tr: Translate) {
  const teams = tr('Équipes', 'Teams', 'Equipos');
  return {
    // Navigation and preferences
    myTeam: tr('Mon équipe', 'My team', 'Mi equipo'),
    teams,
    standings: tr('Classement', 'Standings', 'Clasificación'),
    tournaments: tr('Tournois', 'Tournaments', 'Torneos'),
    about: tr('À propos', 'About', 'Acerca de'),
    navigation: tr('Navigation principale', 'Main navigation', 'Navegación principal'),
    loading: tr(`Chargement de ${SITE_NAME}...`, `Loading ${SITE_NAME}...`, `Cargando ${SITE_NAME}...`),
    unavailable: tr('Données indisponibles', 'Data unavailable', 'Datos no disponibles'),
    serverUnavailable: tr('Serveur local indisponible', 'Local server unavailable', 'Servidor local no disponible'),
    loadError: tr('Impossible de charger les données.', 'Could not load the data.', 'No se pudieron cargar los datos.'),
    serverError: tr('Impossible de joindre /api/data.', 'Could not reach /api/data.', 'No se pudo acceder a /api/data.'),
    retry: tr('Réessayer', 'Try again', 'Volver a intentar'),
    noData: tr('Aucune donnée importée', 'No data imported', 'No se han importado datos'),
    checkBack: tr("Revenez bientôt : les données n'ont pas encore été publiées.", 'Check back soon. The data has not been published yet.', 'Vuelve pronto. Los datos aún no se han publicado.'),
    goToAdmin: tr("Rendez-vous dans l'", 'Go to ', 'Ve a '),
    adminLink: tr('administration', 'administration', 'administración'),
    importCalendar: tr('pour importer votre calendrier maître.', 'to import your master calendar.', 'para importar el calendario general.'),
    updated: tr('Données mises à jour le', 'Last updated:', 'Última actualización:'),
    recentUpdates: tr('Dernières mises à jour', 'Latest updates', 'Últimas actualizaciones'),
    recentUpdatesHint: tr('Voir l’historique des dernières mises à jour', 'View recent updates', 'Ver las últimas actualizaciones'),
    noUpdatesYet: tr('Aucune mise à jour enregistrée.', 'No updates recorded yet.', 'Aún no hay actualizaciones registradas.'),
    noUpdatesInCategory: tr('Aucune mise à jour récente pour cette catégorie.', 'No recent updates for this category.', 'No hay actualizaciones recientes para esta categoría.'),
    showingRecentUpdates: (n: number) => tr(
      `${n} mises à jour les plus récentes affichées`,
      `Showing the ${n} most recent updates`,
      `Mostrando las ${n} actualizaciones más recientes`
    ),
    updateKinds: {
      calendar: tr('Calendrier', 'Calendar', 'Calendario'),
      schedule: tr('Horaire', 'Schedule', 'Horario'),
      results: tr('Résultats', 'Results', 'Resultados'),
      standings: tr('Classement', 'Standings', 'Clasificación'),
    },
    masterCalendar: tr('Calendrier maître', 'Master calendar', 'Calendario general'),
    reportOrIdea: tr('Signaler une erreur / envoyer une idée', 'Report an issue / share an idea', 'Reportar un error / enviar una idea'),
    feedbackDialogTitle: tr('Nous écrire', 'Send feedback', 'Escríbenos'),
    feedbackMessageLabel: tr('Message', 'Message', 'Mensaje'),
    feedbackMessagePlaceholder: tr(
      "Signalez une erreur (score, école, horaire…) ou partagez une idée d'amélioration…",
      'Report an issue (score, school, schedule…) or share an idea…',
      'Reporta un error (marcador, escuela, horario…) o comparte una idea de mejora…'
    ),
    feedbackEmailLabel: tr('Votre courriel (optionnel)', 'Your email (optional)', 'Tu correo electrónico (opcional)'),
    feedbackEmailPlaceholder: tr('nom@exemple.com', 'name@example.com', 'nombre@ejemplo.com'),
    feedbackEmailHint: tr('Seulement si vous souhaitez recevoir une réponse.', 'Only if you’d like a reply.', 'Solo si deseas recibir una respuesta.'),
    feedbackContextAttached: tr('Contexte joint :', 'Context included:', 'Contexto incluido:'),
    feedbackRemoveContext: tr('Retirer le contexte', 'Remove context', 'Quitar el contexto'),
    feedbackSend: tr('Envoyer', 'Send', 'Enviar'),
    feedbackSending: tr('Envoi en cours…', 'Sending…', 'Enviando…'),
    feedbackSentTitle: tr('Merci pour votre message!', 'Thanks for your message!', '¡Gracias por tu mensaje!'),
    feedbackSentText: tr(
      'Votre message a bien été transmis.',
      'Your message has been sent.',
      'Tu mensaje se ha enviado correctamente.'
    ),
    feedbackError: tr(
      "Impossible d'envoyer le message pour le moment. Vous pouvez écrire directement à",
      'Could not send the message right now. You can email us directly at',
      'No se pudo enviar el mensaje en este momento. Puedes escribir directamente a'
    ),
    feedbackDirectEmail: tr('Ou écrivez directement à', 'Or email directly at', 'O escribe directamente a'),
    feedbackTooShort: tr('Veuillez entrer un message (au moins 5 caractères).', 'Please enter a message (at least 5 characters).', 'Por favor, escribe un mensaje (al menos 5 caracteres).'),
    feedbackInvalidEmail: tr('Adresse courriel invalide.', 'Invalid email address.', 'Dirección de correo no válida.'),
    preferences: tr('Préférences', 'Preferences', 'Preferencias'),
    languageLabel: tr('Langue', 'Language', 'Idioma'),
    theme: tr('Thème', 'Theme', 'Tema'),
    light: tr('Clair', 'Light', 'Claro'),
    dark: tr('Sombre', 'Dark', 'Oscuro'),
    system: tr('Système', 'System', 'Sistema'),
    nameOrder: tr('Affichage des équipes', 'Team names', 'Nombres de los equipos'),
    schoolWord: tr('École', 'School', 'Escuela'),
    teamWord: tr('Équipe', 'Team', 'Equipo'),
    adminTabs: {
      import: tr('Importations RSEQ', 'RSEQ imports', 'Importaciones RSEQ'),
      teams,
      schools: tr('Écoles', 'Schools', 'Escuelas'),
      data: tr('Saisons & versions', 'Seasons & versions', 'Temporadas y versiones'),
      settings: tr('Paramètres', 'Settings', 'Configuración'),
    },

    // Team selection and search
    chooseTeam: tr('Choisir une équipe', 'Choose a team', 'Elegir un equipo'),
    chooseToFollow: tr('Choisir une équipe à suivre', 'Choose a team to follow', 'Elegir un equipo para seguir'),
    chooseLevel: tr("Choisir le niveau et l'équipe", 'Choose a level and a team', 'Elegir nivel y equipo'),
    followedLevel: tr("Niveau de l'équipe suivie", 'Your team’s level', 'Nivel de tu equipo'),
    level: tr('Niveau', 'Level', 'Nivel'),
    levels: tr('Niveaux', 'Levels', 'Niveles'),
    allSchools: tr('Toutes les écoles', 'All schools', 'Todas las escuelas'),
    allCategories: tr('Toutes les catégories', 'All categories', 'Todas las categorías'),
    following: tr('Vous suivez', 'You’re following', 'Sigues a'),
    inDivision: tr('en', 'in', 'en'),
    chooseAnother: tr('. Choisissez ci-dessous une autre équipe à suivre, ou revenez à la vôtre.', '. Choose another team below or go back to yours.', '. Elige otro equipo a continuación o vuelve al tuyo.'),
    backToTeam: tr('Retour à mon équipe', 'Back to my team', 'Volver a mi equipo'),
    welcome: tr(`Bienvenue sur ${SITE_NAME}`, `Welcome to ${SITE_NAME}`, `Te damos la bienvenida a ${SITE_NAME}`),
    introduction: (region: string) => tr(
      `Suivez une équipe de volleyball scolaire du ${region} : son classement, ses résultats de tournoi et son prochain tournoi, au même endroit. Pour commencer, choisissez l'équipe que vous voulez suivre.`,
      `Follow a school volleyball team in ${region}. See its standings, tournament results and next tournament in one place. Choose a team to get started.`,
      `Sigue a un equipo de voleibol escolar de ${region}. Consulta su clasificación, sus resultados y su próximo torneo en un solo lugar. Para empezar, elige un equipo.`
    ),
    whichTeam: tr('Quelle équipe voulez-vous suivre?', 'Which team would you like to follow?', '¿A qué equipo quieres seguir?'),
    searchHint: tr("Cherchez une école, une ville ou un nom d'équipe, ou parcourez la liste.", 'Search by school, city or team name, or browse the list.', 'Busca por escuela, ciudad o nombre del equipo, o explora la lista.'),
    searchExample: tr('Ex. Le Mont, Sherbrooke, Spartiates…', 'E.g. Le Mont, Sherbrooke, Spartiates…', 'Ej.: Le Mont, Sherbrooke, Spartiates…'),
    search: tr('Rechercher une école, une ville ou une équipe', 'Search for a school, city or team', 'Buscar una escuela, ciudad o equipo'),
    clearSearch: tr('Effacer la recherche', 'Clear search', 'Borrar búsqueda'),
    noMatches: (query: string) => tr(
      `Aucune équipe ne correspond à « ${query} ». Essayez le nom de l'école ou de la ville.`,
      `No teams match “${query}”. Try the school or city name.`,
      `No hay equipos que coincidan con «${query}». Prueba con el nombre de la escuela o la ciudad.`
    ),
    browse: tr('Parcourir', 'Browse', 'Explorar'),
    bySchool: tr('Par école', 'By school', 'Por escuela'),
    byCategory: tr('Par catégorie', 'By category', 'Por categoría'),
    savedChoice: tr(
      "Votre choix est mémorisé sur cet appareil. Vous pourrez changer d'équipe en tout temps avec le sélecteur en haut de la page.",
      'Your choice is saved on this device. You can switch teams at any time using the selector at the top of the page.',
      'Tu elección se guarda en este dispositivo. Puedes cambiar de equipo en cualquier momento con el selector de la parte superior de la página.'
    ),
    noPreference: tr("Pas d'équipe en particulier?", 'No team in mind?', '¿Ningún equipo en particular?'),
    browseStandings: tr('Parcourir les classements', 'Browse standings', 'Ver clasificaciones'),
    follow: tr('Suivre', 'Follow', 'Seguir'),
    nowFollowing: tr('Vous suivez maintenant', 'You’re now following', 'Ahora sigues a'),
    close: tr('Fermer', 'Close', 'Cerrar'),
    viewTeamPage: tr('Voir la fiche complète', 'View full team page', 'Ver la ficha completa'),
    teamUnranked: tr('Cette équipe n’est pas encore classée.', 'This team is not ranked yet.', 'Este equipo aún no está clasificado.'),
    noTeamResults: tr('Aucun résultat pour cette équipe pour le moment.', 'No results for this team yet.', 'Todavía no hay resultados para este equipo.'),
    yourTeam: tr('Votre équipe,', 'Your team,', 'Tu equipo,'),
    differentCategory: tr(', ne joue pas dans cette catégorie.', ', doesn’t play in this category.', ', no juega en esta categoría.'),
    followYourTeam: tr('Suivez votre équipe', 'Follow your team', 'Sigue a tu equipo'),
    highlightTeam: tr('pour la retrouver en évidence au classement et dans les tournois.', 'to highlight it in the standings and tournaments.', 'para destacarlo en la clasificación y en los torneos.'),
    chooseMyTeam: tr('Choisir mon équipe', 'Choose my team', 'Elegir mi equipo'),
    hide: tr('Masquer', 'Dismiss', 'Ocultar'),
    // Replace these first-person labels on the page of a team the visitor doesn't follow
    viewedTeamWording: {
      myTeam: tr('Cette équipe', 'This team', 'Este equipo'),
      mySchedule: tr('Horaire de l’équipe', 'Team schedule', 'Horario del equipo'),
      yourSchool: tr('L’équipe joue à cette école', 'The team plays at this school', 'El equipo juega en esta escuela'),
      yourSection: tr('L’équipe joue dans cette section', 'The team plays in this pool', 'El equipo juega en este grupo'),
      onlyMine: tr('Cette équipe seulement', 'This team only', 'Solo este equipo'),
    },

    // Dashboard
    noSchool: tr('École non associée', 'No school linked', 'Sin escuela vinculada'),
    noStandings: tr('Pas encore importé', 'Not imported yet', 'Aún no importada'),
    setRecord: tr('Fiche sets', 'Set record', 'Balance de sets'),
    noSets: tr('Aucune manche compilée', 'No sets recorded', 'Sin sets registrados'),
    regionalFinal: tr('Finale régionale', 'Regional final', 'Final regional'),
    qualified: (n: number) => tr(`Qualifiée (Top ${n})`, `Qualified (top ${n})`, `Clasificado (entre los ${n} primeros)`),
    notQualified: tr('Non qualifiée', 'Not qualified', 'No clasificado'),
    inTop: (n: number) => tr(`Dans le Top ${n}`, `In the top ${n}`, `Entre los ${n} primeros`),
    outside: (n: number) => tr(`Hors Top ${n}`, `Outside the top ${n}`, `Fuera de los ${n} primeros`),
    decidedAfter: (rank: string, date?: string) => {
      const when = date ? ` (${date})` : '';
      return tr(
        `Confirmé après le ${rank} tournoi${when}`,
        `Decided after the ${rank} tournament${when}`,
        `Se decide tras el ${rank} torneo${when}`
      );
    },
    topTeams: (n: number) => tr(`${n} premières équipes`, `Top ${n} teams`, `Los ${n} primeros equipos`),
    lastTournament: tr('Dernier tournoi disputé', 'Last tournament played', 'Último torneo disputado'),
    noResults: tr('Aucun résultat importé', 'No results imported', 'Sin resultados importados'),
    afterPrelims: (rank: string) => tr(`${rank} après les préliminaires`, `${rank} after the preliminary round`, `${rank} tras la ronda preliminar`),
    finalPlace: (rank: string) => tr(`${rank} place`, `${rank} place`, `${rank} lugar`),
    finalPlaceTitle: (section: string) => tr(`Position finale dans la section ${section}`, `Final position in pool ${section}`, `Posición final en el grupo ${section}`),
    myResults: tr('Mes résultats', 'My results', 'Mis resultados'),
    win: tr('Victoire', 'Win', 'Victoria'),
    loss: tr('Défaite', 'Loss', 'Derrota'),
    tie: tr('Match nul', 'Tie', 'Empate'),
    missingTeam: tr(
      "Votre équipe n'apparaît pas dans la feuille du dernier tournoi importé. Vérifiez les alias dans la section Admin.",
      'Your team is missing from the latest imported results sheet. Check its aliases in Admin.',
      'Tu equipo no aparece en la última hoja de resultados importada. Revisa los alias en Admin.'
    ),
    noResultsPdf: tr('Aucun fichier PDF de résultats importé pour cette catégorie.', 'No results PDF has been imported for this category.', 'No se ha importado ningún PDF de resultados para esta categoría.'),
    fullResults: tr('Feuille complète du tournoi', 'Full tournament results', 'Resultados completos del torneo'),
    nextTournament: tr("Prochain tournoi à l'horaire", 'Next scheduled tournament', 'Próximo torneo programado'),
    today: tr("Aujourd'hui", 'Today', 'Hoy'),
    todayEmphasis: tr("Aujourd'hui !", 'Today!', '¡Hoy!'),
    tomorrow: tr('Demain', 'Tomorrow', 'Mañana'),
    yesterday: tr('Hier', 'Yesterday', 'Ayer'),
    inDays: (n: number) => tr(`Dans ${n} jours`, `In ${n} days`, `En ${n} días`),
    daysAgo: (n: number) => tr(`Il y a ${n} jours`, `${n} days ago`, `Hace ${n} días`),
    regionalCRS: tr('Finale régionale (CRS)', 'Regional final (CRS)', 'Final regional (CRS)'),
    confirmed: tr('Confirmée', 'Confirmed', 'Confirmado'),
    projected: tr('Projetée', 'Projected', 'Previsto'),
    from: tr('de', 'from', 'desde'),
    expectedHosts: tr('Écoles hôtes prévues', 'Expected host schools', 'Escuelas anfitrionas previstas'),
    basedOnProjection: (section: string, name?: string) => tr(
      `Selon la section projetée de ${name ?? "l'équipe"} (Section ${section})`,
      `Based on the projected pool for ${name ?? 'your team'} (Pool ${section})`,
      `Según el grupo previsto para ${name ?? 'tu equipo'} (Grupo ${section})`
    ),
    mySchedule: tr('Mon horaire', 'My schedule', 'Mi horario'),
    noNext: tr('Aucun tournoi à venir dans le calendrier pour cette catégorie.', 'No upcoming tournaments for this category.', 'No hay próximos torneos para esta categoría.'),
    tournamentSchedule: tr('Horaire du tournoi', 'Tournament schedule', 'Horario del torneo'),
    allTournaments: tr('Voir tous les tournois de la saison', 'View all tournaments this season', 'Ver todos los torneos de la temporada'),

    // Standings and statistics
    unavailableFor: tr('Aucun classement disponible pour', 'No standings available for', 'No hay clasificación disponible para'),
    importStandings: tr("Importez un fichier PDF de classement dans l'onglet", 'Import a standings PDF in', 'Importa un PDF de clasificación en'),
    displayStandings: tr('pour afficher le classement général de cette division.', 'to show the overall standings for this division.', 'para ver la clasificación general de esta división.'),
    overall: tr('Classement général', 'Overall standings', 'Clasificación general'),
    chooseStandings: tr('Classement à afficher', 'Select standings', 'Elegir clasificación'),
    historical: tr("Classement historique — ce n'est pas le plus récent.", 'You’re viewing past standings, not the latest ones.', 'Estás viendo una clasificación anterior, no la más reciente.'),
    viewLatest: tr('Voir le classement après le tournoi #', 'View standings after tournament #', 'Ver la clasificación tras el torneo n.º '),
    officialOrder: tr('Tri officiel (Rang)', 'Official order (rank)', 'Orden oficial (posición)'),
    pdf: tr('PDF du RSEQ', 'RSEQ PDF', 'PDF del RSEQ'),
    openPdf: tr('Ouvrir le PDF officiel du RSEQ :', 'Open the official RSEQ PDF:', 'Abrir el PDF oficial del RSEQ:'),
    rank: tr('Rang', 'Rank', 'Posición'),
    team: tr('Équipe', 'Team', 'Equipo'),
    section: tr('Section', 'Pool', 'Grupo'),
    sectionHint: tr('Section actuelle → Section projetée au prochain tournoi', 'Current pool → Projected pool at the next tournament', 'Grupo actual → Grupo previsto para el próximo torneo'),
    gamesAbbr: tr('PJ', 'MP', 'PJ'),
    gamesPlayed: tr('Parties jouées', 'Matches played', 'Partidos jugados'),
    wonAbbr: tr('SG', 'SW', 'SG'),
    setsWon: tr('Sets gagnés', 'Sets won', 'Sets ganados'),
    lostAbbr: tr('SP', 'SL', 'SP'),
    setsLost: tr('Sets perdus', 'Sets lost', 'Sets perdidos'),
    setsRatioAbbr: tr('SG/SJ', 'SW/SP', 'SG/SJ'),
    setsRatio: tr('Quotient sets gagnés / joués', 'Ratio of sets won to sets played', 'Cociente de sets ganados y jugados'),
    forAbbr: tr('PP', 'PF', 'PF'),
    pointsFor: tr('Points pour', 'Points for', 'Puntos a favor'),
    againstAbbr: tr('PC', 'PA', 'PC'),
    pointsAgainst: tr('Points contre', 'Points against', 'Puntos en contra'),
    pointsRatioAbbr: tr('PP/PC', 'PF/PA', 'PF/PC'),
    pointsRatio: tr('Quotient points pour / contre', 'Ratio of points for to points against', 'Cociente de puntos a favor y en contra'),
    ethics: tr('Éthique', 'Sportsmanship', 'Juego limpio'),
    rankingAbbr: tr('Pts clas.', 'Pts', 'Pts. clas.'),
    rankingPoints: tr('Points classement', 'Standings points', 'Puntos de clasificación'),
    stays: tr('(maintien au prochain tournoi)', '(unchanged next tournament)', '(sin cambios en el próximo torneo)'),
    first: tr('(1er tournoi)', '(first tournament)', '(primer torneo)'),
    movement: (current: string, next: string, up: boolean) => tr(
      `Section ${current} au dernier tournoi → ${up ? 'monte' : 'descend'} en Section ${next} au prochain tournoi`,
      `Pool ${current} last tournament → moves ${up ? 'up' : 'down'} to Pool ${next} next tournament`,
      `Grupo ${current} en el último torneo → ${up ? 'sube' : 'baja'} al grupo ${next} en el próximo torneo`
    ),
    qualifyingZone: (n: number) => tr(`Zone Finale régionale (Top ${n})`, `Regional final qualifying places (top ${n})`, `Clasificación para la final regional (${n} primeros)`),
    up: tr('↑ Montée', '↑ Moving up', '↑ Ascenso'),
    down: tr('↓ Descente', '↓ Moving down', '↓ Descenso'),
    next: tr('(prochain tournoi)', '(next tournament)', '(próximo torneo)'),

    // Tournaments, venues and season format
    tournament: tr('Tournoi', 'Tournament', 'Torneo'),
    crs: tr('Finale CRS', 'CRS final', 'Final del CRS'),
    seasonEvents: tr('Tournois de la saison', 'Season tournaments', 'Torneos de la temporada'),
    seasonSummary: tr('Résultats, horaires et écoles hôtes de la saison', 'Results, schedules and host schools for the season', 'Resultados, horarios y escuelas anfitrionas de la temporada'),
    eventStatus: {
      results: tr('résultats disponibles', 'results available', 'resultados disponibles'),
      next: tr('prochain tournoi', 'next tournament', 'próximo torneo'),
      past: tr('terminé, résultats à venir', 'finished, results pending', 'finalizado, resultados pendientes'),
      upcoming: tr('à venir', 'upcoming', 'próximamente'),
    },
    noneScheduled: tr('Aucun tournoi programmé pour cette catégorie pour le moment.', 'No tournaments are scheduled for this category yet.', 'Aún no hay torneos programados para esta categoría.'),
    nextTomorrow: tr('Prochain · demain', 'Next · tomorrow', 'Próximo · mañana'),
    nextIn: (n: number) => tr(`Prochain · dans ${n} jours`, `Next · in ${n} days`, `Próximo · en ${n} días`),
    finished: tr('Terminé', 'Finished', 'Finalizado'),
    upcoming: tr('À venir', 'Upcoming', 'Próximamente'),
    openSchedule: tr('Ouvrir l’horaire officiel du RSEQ :', 'Open the official RSEQ schedule:', 'Abrir el horario oficial del RSEQ:'),
    resultsPending: tr('Les résultats de ce tournoi ne sont pas encore disponibles.', 'Results for this tournament are not available yet.', 'Los resultados de este torneo aún no están disponibles.'),
    sectionFor: (confirmed: boolean) => tr(
      `Section ${confirmed ? '' : 'projetée '}de`,
      `${confirmed ? 'Pool' : 'Projected pool'} for`,
      `Grupo ${confirmed ? '' : 'previsto '}de`
    ),
    notScheduled: tr('n’a pas été repérée dans l’horaire publié : consultez l’horaire complet ci-dessous.', 'was not found in the published schedule. Check the full schedule below.', 'no figura en el horario publicado. Consulta el horario completo a continuación.'),
    hosts: tr('Écoles hôtes', 'Host schools', 'Escuelas anfitrionas'),
    openMap: tr('Ouvrir dans Google Maps', 'Open in Google Maps', 'Abrir en Google Maps'),
    numberOfTeams: tr('Nombre d’équipes', 'Number of teams', 'Número de equipos'),
    rankingFormula: tr('Formule de classement', 'Ranking method', 'Método de clasificación'),
    firstTournament: tr('1er tournoi', 'First tournament', 'Primer torneo'),
    firstSeeding: tr('Semage 1er tournoi', 'First tournament seeding', 'Distribución del primer torneo'),
    secondSeeding: tr('Semage 2e tournoi', 'Second tournament seeding', 'Distribución del segundo torneo'),
    seasonSeeding: tr('Semage saison', 'Season seeding', 'Distribución durante la temporada'),
    seasonFormat: tr('Format de la saison', 'Season format', 'Formato de la temporada'),
    formatSummary: tr('Classement, finale régionale, semage et sections initiales', 'Standings, regional final, seeding and initial pools', 'Clasificación, final regional, distribución y grupos iniciales'),
    initialSections: tr('Sections initiales (1er tournoi)', 'Initial pools (first tournament)', 'Grupos iniciales (primer torneo)'),

    // Match schedules and results
    bestOfThreeHint: tr('Match en 2 de 3 sets (les autres se jouent en 2 sets)', 'Best of three sets (other matches have two sets)', 'Partido al mejor de tres sets (los demás se juegan a dos sets)'),
    bestOfThree: tr('2 de 3', 'Best of 3', 'Al mejor de 3'),
    directions: tr('Itinéraire', 'Directions', 'Cómo llegar'),
    noGames: tr('Aucun match de l’équipe dans l’horaire.', 'No matches scheduled for this team.', 'No hay partidos programados para este equipo.'),
    against: tr('contre', 'vs.', 'contra'),
    ifPlaced: (low: string, high: string, section: string) => tr(
      `Si l’équipe termine ${low} ou ${high} de la section ${section}`,
      `If the team finishes ${low} or ${high} in Pool ${section}`,
      `Si el equipo queda ${low} o ${high} en el grupo ${section}`
    ),
    gameSchedule: tr('Horaire des matchs', 'Match schedule', 'Horario de partidos'),
    yourSchool: tr('Votre équipe joue à cette école', 'Your team plays at this school', 'Tu equipo juega en esta escuela'),
    twoSets: tr('Les matchs se jouent en 2 sets, sauf ceux marqués', 'Matches consist of two sets, except those marked', 'Los partidos se juegan a dos sets, excepto los marcados como'),
    openResults: tr('Ouvrir la feuille de résultats officielle du RSEQ :', 'Open the official RSEQ results sheet:', 'Abrir la hoja oficial de resultados del RSEQ:'),
    yourSection: tr('Votre équipe joue dans cette section', 'Your team plays in this pool', 'Tu equipo juega en este grupo'),
    prelimStandings: tr('Classement préliminaire', 'Preliminary standings', 'Clasificación preliminar'),
    prelimRound: tr('Matchs de la ronde préliminaire', 'Preliminary round matches', 'Partidos de la ronda preliminar'),
    onlyMine: tr('Mon équipe seulement', 'My team only', 'Solo mi equipo'),
    matches: tr('Matchs', 'Matches', 'Partidos'),
    grid: tr('Grille RSEQ', 'RSEQ grid', 'Tabla del RSEQ'),
    noFilteredMatches: tr('Aucun match trouvé pour ce filtre dans la section', 'No matches for this filter in Pool', 'No hay partidos con este filtro en el grupo'),
    tieBreak: tr('Bris d’égalité lors des tournois', 'Tournament tie-breakers', 'Desempates en los torneos'),
    regulation: tr('Règlement RSEQ, article 6.2', 'RSEQ rules, article 6.2', 'Reglamento del RSEQ, artículo 6.2'),
    tieBreakRules: [
      tr(
        "L'équipe ayant le meilleur quotient de sets gagnés et sets joués lors des sets joués entre les équipes à égalité se verra attribuer le meilleur classement.",
        'The team with the highest ratio of sets won to sets played in matches between the tied teams ranks higher.',
        'Se clasificará por delante el equipo con el mayor cociente entre sets ganados y jugados en los partidos entre los equipos empatados.'
      ),
      tr(
        "Si l'égalité persiste, l'équipe ayant le meilleur quotient des points pour et contre dans les sets joués entre les équipes à égalité, se verra attribuer le meilleur classement.",
        'If the tie persists, the team with the highest ratio of points for to points against in sets played between the tied teams ranks higher.',
        'Si persiste el empate, se clasificará por delante el equipo con el mayor cociente entre puntos a favor y en contra en los sets disputados entre los equipos empatados.'
      ),
      tr(
        "Si l'égalité persiste, l'équipe ayant le meilleur quotient des points pour et contre de toutes les parties de la ronde préliminaire, se verra attribuer le meilleur classement.",
        'If the tie persists, the team with the highest ratio of points for to points against across all preliminary round matches ranks higher.',
        'Si persiste el empate, se clasificará por delante el equipo con el mayor cociente entre puntos a favor y en contra en todos los partidos de la ronda preliminar.'
      ),
      tr(
        'Si l’égalité persiste toujours, un tirage au sort sera fait par le commissaire.',
        'If the teams are still tied, the commissioner draws lots.',
        'Si el empate continúa, el comisionado realizará un sorteo.'
      ),
    ],

    // About
    developmentTeam: tr('Équipe de développement', 'Development team', 'Equipo de desarrollo'),
    creator: tr('Créateur', 'Creator', 'Creador'),
    contributor: tr('Contributrice', 'Contributor', 'Colaboradora'),
    aboutTitle: tr(`À propos de ${SITE_NAME}`, `About ${SITE_NAME}`, `Acerca de ${SITE_NAME}`),
    aboutText: (region: string) => tr(
      `${SITE_NAME} permet de suivre une équipe de volleyball scolaire du ${region} tout au long de la saison : classements, résultats des tournois et horaire.`,
      `Follow a school volleyball team in ${region} all season with ${SITE_NAME}: standings, tournament results and schedules.`,
      `Con ${SITE_NAME} puedes seguir a un equipo de voleibol escolar de ${region} durante toda la temporada: clasificaciones, resultados y horarios de los torneos.`
    ),
    source: tr('Source des données', 'Data source', 'Fuente de los datos'),
    sourceText: (region: string) => tr(
      `Toutes les informations (calendrier, résultats des tournois et classements) proviennent du ${region}. Chaque classement et chaque feuille de résultats offre un lien vers le PDF officiel publié par le RSEQ. En cas de différence, les documents du RSEQ font foi.`,
      `All schedules, tournament results and standings come from ${region}. Each standings table and results sheet links to the official RSEQ PDF. In case of discrepancies, the RSEQ documents take precedence.`,
      `El calendario, los resultados de los torneos y las clasificaciones proceden del ${region}. Cada clasificación y hoja de resultados incluye un enlace al PDF oficial del RSEQ. En caso de discrepancia, prevalecen los documentos del RSEQ.`
    ),
    rseqSite: tr('Volleyball sur le site du RSEQ', 'Volleyball on the RSEQ website', 'Voleibol en el sitio del RSEQ'),
    independentTitle: tr('Site indépendant', 'Independent site', 'Sitio independiente'),
    independenceText: (region: string) => tr(
      `${SITE_NAME} est un projet indépendant. Il n’est ni affilié au Réseau du sport étudiant du Québec (RSEQ) ni au ${region}, et n’est ni approuvé ni commandité par eux. Le RSEQ n’est pas responsable de son contenu.`,
      `${SITE_NAME} is an independent project. It is not affiliated with, endorsed by or sponsored by the Réseau du sport étudiant du Québec (RSEQ) or ${region}. The RSEQ is not responsible for its content.`,
      `${SITE_NAME} es un proyecto independiente. No está afiliado al Réseau du sport étudiant du Québec (RSEQ) ni al ${region}, ni cuenta con su aprobación o patrocinio. El RSEQ no es responsable de su contenido.`
    ),
    disclaimerText: tr(
      'Les informations sont offertes gratuitement, à titre indicatif et sans garantie. Elles peuvent contenir des erreurs ou tarder à refléter les changements publiés par le RSEQ. Pour une question sur un résultat, l’horaire ou les règlements, adressez-vous à l’entraîneur de l’équipe, à l’école ou au RSEQ.',
      'The information is provided free of charge, for reference only and without warranty. It may contain errors or lag behind changes published by the RSEQ. For questions about a result, the schedule or the rules, contact the team’s coach, the school or the RSEQ.',
      'La información se ofrece de forma gratuita, a título informativo y sin garantía. Puede contener errores o no reflejar aún los cambios publicados por el RSEQ. Si tienes preguntas sobre un resultado, el horario o el reglamento, dirígete al entrenador del equipo, a la escuela o al RSEQ.'
    ),
    namesText: tr(
      'Les noms du RSEQ, des écoles et de leurs équipes appartiennent à leurs propriétaires respectifs. Ils servent uniquement à identifier les équipes et les compétitions.',
      'The names of the RSEQ, the schools and their teams belong to their respective owners. They are used only to identify teams and competitions.',
      'Los nombres del RSEQ, de las escuelas y de sus equipos pertenecen a sus respectivos propietarios. Solo se usan para identificar a los equipos y las competiciones.'
    ),
    aiTitle: tr('IA', 'AI', 'IA'),
    developmentText: tr(
      "Le portail est développé avec l'aide de l'intelligence artificielle (IA). Son code source est public sur GitHub.",
      'The site is developed with the help of artificial intelligence (AI). Its source code is public on GitHub.',
      'El sitio se desarrolla con la ayuda de la inteligencia artificial (IA). Su código fuente está disponible en GitHub.'
    ),
    translationNotice: tr(
      'L’IA a aussi servi à traduire en anglais et en espagnol l’interface du site et les informations publiées par le RSEQ. Des erreurs d’interprétation ou de traduction peuvent survenir. En cas de doute, consultez les documents officiels du RSEQ.',
      'AI was also used to translate the site’s interface and information published by the RSEQ into English and Spanish. Some details may have been misinterpreted or mistranslated. If in doubt, check the official RSEQ documents.',
      'También se utilizó la IA para traducir al inglés y al español la interfaz del sitio y la información publicada por el RSEQ. Puede haber errores de interpretación o de traducción. En caso de duda, consulta los documentos oficiales del RSEQ.'
    ),
    feedback: tr('Une demande ou un commentaire?', 'Requests or feedback?', '¿Tienes alguna solicitud o comentario?'),
    feedbackText: tr(
      "Une erreur dans les données, un bogue ou une idée d'amélioration? Envoyez-nous un message directement via le formulaire, écrivez-nous par courriel ou ouvrez une « issue » sur GitHub.",
      'Found a data error or a bug, or have an idea for an improvement? Send us a message directly using the form, email us, or open an issue on GitHub.',
      '¿Encontraste un error en los datos o en el sitio, o tienes una idea para mejorarlo? Envíanos un mensaje directamente mediante el formulario, escríbenos por correo electrónico o abre una incidencia en GitHub.'
    ),
    sendFeedback: tr('Envoyer un message', 'Send a message', 'Enviar un mensaje'),
    request: tr('Faire une demande', 'Submit a request', 'Enviar una solicitud'),
    github: tr('Voir le dépôt GitHub', 'View GitHub repository', 'Ver el repositorio en GitHub'),
  };
}
