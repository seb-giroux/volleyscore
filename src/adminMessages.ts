import { useMemo } from 'react';
import { useI18n, type I18n } from './i18n.js';

function adminMessages(ui: I18n) {
  const { tr, count } = ui;
  // The local API also serves the French CLI. Preserve unrecognized diagnostics and file names.
  const errors = new Map<string, string>();
  const error = (fr: string, en: string, es: string) => {
    const message = tr(fr, en, es);
    errors.set(fr, message);
    return message;
  };
  error('Authentification administrateur requise.', 'Administrator sign-in required.', 'Se requiere iniciar sesión como administrador.');
  error('Erreur de connexion.', 'Sign-in failed.', 'Error al iniciar sesión.');
  error('Aucun fichier PDF reçu.', 'No PDF received.', 'No se recibió ningún PDF.');
  error('Données d’import invalides.', 'Invalid import data.', 'Los datos de importación no son válidos.');
  error('Aucun fichier sélectionné.', 'No file selected.', 'No se seleccionó ningún archivo.');
  error("La catégorie de l'équipe est requise.", 'The team category is required.', 'La categoría del equipo es obligatoria.');
  error("Veuillez associer une école ou fournir un nom d'équipe.", 'Link a school or enter a team name.', 'Vincula una escuela o escribe el nombre del equipo.');
  error("Associez une école à l'équipe pour utiliser un suffixe.", 'Link a school to the team to use a suffix.', 'Vincula una escuela al equipo para usar un sufijo.');
  error('École introuvable.', 'School not found.', 'Escuela no encontrada.');
  error('Équipe introuvable.', 'Team not found.', 'Equipo no encontrado.');
  error('Cette équipe existe déjà.', 'This team already exists.', 'Este equipo ya existe.');
  error('Les deux équipes doivent être différentes.', 'The teams must be different.', 'Los equipos deben ser diferentes.');
  error('Saison introuvable.', 'Season not found.', 'Temporada no encontrada.');
  error('Version introuvable.', 'Version not found.', 'Versión no encontrada.');
  error('Le nom de la saison est requis.', 'A season name is required.', 'El nombre de la temporada es obligatorio.');
  error('Le nom de la saison est trop long (60 caractères max).', 'Season names cannot exceed 60 characters.', 'El nombre de la temporada no puede superar los 60 caracteres.');
  error('Impossible de supprimer la saison active.', 'The active season cannot be deleted.', 'No se puede eliminar la temporada activa.');
  error('Seules les saisons vides peuvent être supprimées : celle-ci contient des données.', 'Only empty seasons can be deleted. This season contains data.', 'Solo se pueden eliminar temporadas vacías. Esta temporada contiene datos.');
  return {
    ...ui,
    schoolNameRequired: error("Le nom de l'école est requis.", 'The school name is required.', 'El nombre de la escuela es obligatorio.'),
    errorText(err: unknown, fallback: string) {
      if (!(err instanceof Error)) return fallback;
      return errors.get(err.message) ?? err.message;
    },
    invalidPin: error('NIP invalide.', 'Invalid PIN.', 'PIN incorrecto.'),
    parseError: tr("Erreur d'analyse PDF.", 'Could not parse the PDF.', 'No se pudo analizar el PDF.'),
    saveError: tr('Erreur de sauvegarde.', 'Could not save changes.', 'No se pudieron guardar los cambios.'),
    mergeError: error('Erreur de fusion.', 'Could not merge teams.', 'No se pudieron fusionar los equipos.'),
    settingsSaved: tr('Paramètres sauvegardés localement.', 'Settings saved locally.', 'Configuración guardada localmente.'),
    checkingSession: tr('Vérification de la session administrateur...', 'Checking admin session...', 'Verificando sesión de administración...'),
    adminArea: tr('Espace Administration', 'Administration', 'Administración'),
    pinHint: tr('Entrez le NIP pour importer des PDF, gérer les équipes, les couleurs et les écoles.', 'Enter your PIN to import PDFs and manage teams, colours and schools.', 'Introduce el PIN para importar PDF y gestionar equipos, colores y escuelas.'),
    pin: tr('NIP administrateur', 'Administrator PIN', 'PIN de administrador'),
    unlock: tr('Déverrouiller', 'Unlock', 'Desbloquear'),
    defaultPin: tr('NIP par défaut :', 'Default PIN:', 'PIN predeterminado:'),
    pinSettings: tr('(modifiable dans Paramètres)', '(change it in Settings)', '(se puede cambiar en Configuración)'),
    lock: tr('Verrouiller', 'Lock', 'Bloquear'),
    importPdf: tr('Importer un PDF manuellement', 'Import a PDF manually', 'Importar un PDF manualmente'),
    importHint: tr(
      "Pour un calendrier, un horaire, un classement ou des résultats absents du site RSEQ. L'analyse se fait localement et vous pourrez corriger les valeurs avant de sauvegarder.",
      'For a calendar, schedule, standings or results file that is not on the RSEQ website. The PDF is processed locally, and you can correct the values before saving.',
      'Para un calendario, horario, clasificación o resultados que no estén en el sitio del RSEQ. El PDF se analiza localmente y podrás corregir los datos antes de guardarlos.'
    ),
    detectType: tr('Détection automatique du type', 'Detect file type automatically', 'Detectar el tipo de archivo automáticamente'),
    pdfType: tr('Type de PDF', 'PDF type', 'Tipo de PDF'),
    masterSchedule: tr('Calendrier maître (horaire)', 'Master calendar (schedule)', 'Calendario general (horario)'),
    pdfTypes: {
      calendar: tr('Calendrier maître', 'Master calendar', 'Calendario general'),
      results: tr('Résultats de tournoi', 'Tournament results', 'Resultados del torneo'),
      schedule: tr('Horaire de tournoi', 'Tournament schedule', 'Horario del torneo'),
      standings: ui.standings,
    },
    parsing: tr('Analyse du PDF en cours...', 'Parsing PDF...', 'Analizando PDF...'),
    selectPdf: tr('Choisir un fichier PDF', 'Choose a PDF', 'Elegir un PDF'),
    reviewFirst: tr('Vérifiez les données avant de sauvegarder.', 'Review the data before saving.', 'Revisa los datos antes de guardarlos.'),
    reviewLocal: tr('Révision avant sauvegarde locale', 'Review before saving locally', 'Revisión antes de guardar localmente'),
    cancel: tr('Annuler', 'Cancel', 'Cancelar'),
    saving: tr('Sauvegarde...', 'Saving...', 'Guardando...'),
    confirmSave: tr('Confirmer et sauvegarder (JSON)', 'Confirm and save (JSON)', 'Confirmar y guardar (JSON)'),
    warnings: tr('Avertissements détectés :', 'Warnings:', 'Advertencias:'),
    category: tr('Catégorie', 'Category', 'Categoría'),
    label: tr('Libellé', 'Label', 'Etiqueta'),
    tournamentNumber: tr('Tournoi #', 'Tournament #', 'N.º de torneo'),
    ethicsAbbr: tr('Éth.', 'Fair play', 'J. limpio'),
    pts: tr('Pts', 'Pts', 'Pts.'),
    dateText: tr('Date (texte)', 'Date (text)', 'Fecha (texto)'),
    isoDate: tr('Date ISO', 'ISO date', 'Fecha ISO'),
    venue: tr('Lieu (école hôte)', 'Venue (host school)', 'Sede (escuela anfitriona)'),
    matchCount: (n: number) => count(n, tr('match', 'match', 'partido'), tr('matchs', 'matches', 'partidos')),
    finalCount: (n: number) => count(n, tr('finale', 'placement match', 'partido de clasificación'), tr('finales', 'placement matches', 'partidos de clasificación')),
    poolCount: (n: number) => count(n, tr('section initiale', 'initial pool', 'grupo inicial'), tr('sections initiales', 'initial pools', 'grupos iniciales')),
    tournamentCount: (n: number) => count(n, tr('tournoi', 'tournament', 'torneo'), tr('tournois', 'tournaments', 'torneos')),
    categoryCount: (n: number) => count(n, tr('catégorie', 'category', 'categoría'), tr('catégories', 'categories', 'categorías')),
    standingsCount: (n: number) => count(n, tr('classement', 'standings table', 'clasificación'), tr('classements', 'standings tables', 'clasificaciones')),
    schoolCount: (n: number) => count(n, tr('école', 'school', 'escuela'), tr('écoles', 'schools', 'escuelas')),
    exclude: tr('Exclure', 'Exclude', 'Excluir'),
    importHistory: tr('Historique des imports', 'Import history', 'Historial de importaciones'),
    noImports: tr('Aucun PDF importé pour le moment.', 'No PDFs imported yet.', 'Aún no se ha importado ningún PDF.'),

    // School and team management
    filterTeams: tr('Filtrer les équipes ou alias', 'Filter teams or aliases', 'Filtrar equipos o alias'),
    resetFilters: tr('Réinitialiser les filtres', 'Reset filters', 'Restablecer filtros'),
    noTeamMatches: tr('Aucune équipe ne correspond à ces filtres.', 'No teams match these filters.', 'Ningún equipo coincide con estos filtros.'),
    noSchoolMatches: tr('Aucune école ne correspond à ces filtres.', 'No schools match these filters.', 'Ninguna escuela coincide con estos filtros.'),
    noSchoolsYet: tr('Ajoutez une première école pour y associer des équipes.', 'Add a school to start linking teams.', 'Añade una escuela para empezar a vincular equipos.'),
    noDivisionTeams: tr('Aucune équipe dans cette catégorie. Vérifiez la catégorie ou importez le calendrier maître.', 'No teams in this category. Check the category or import the master calendar.', 'No hay equipos en esta categoría. Revisa la categoría o importa el calendario general.'),
    mergeTeams: tr('Fusionner deux équipes (réconcilier une variante de nom RSEQ)', 'Merge two teams (resolve an RSEQ name variation)', 'Fusionar dos equipos (unificar variantes del nombre en el RSEQ)'),
    mergeHint: tr(
      "Exemple : fusionner « S. de Sherbrooke Mélodie » dans « S. de Sherbrooke Maely » pour regrouper les résultats et ajouter l'ancien nom en alias.",
      'Example: merge “S. de Sherbrooke Mélodie” into “S. de Sherbrooke Maely” to combine their results and keep the old name as an alias.',
      'Ejemplo: fusiona «S. de Sherbrooke Mélodie» con «S. de Sherbrooke Maely» para combinar los resultados y guardar el nombre anterior como alias.'
    ),
    mergeSource: tr('Équipe source (à fusionner et supprimer)...', 'Source team (merge and remove)...', 'Equipo de origen (fusionar y eliminar)...'),
    mergeInto: tr('→ dans →', '→ into →', '→ en →'),
    mergeTarget: tr('Équipe cible (à conserver)...', 'Target team (keep)...', 'Equipo de destino (conservar)...'),
    merge: tr('Fusionner', 'Merge', 'Fusionar'),
    suffixColours: tr('Suffixe et couleurs personnalisées', 'Suffix and custom colours', 'Sufijo y colores personalizados'),
    suffix: tr('Suffixe', 'Suffix', 'Sufijo'),
    customColours: tr('Couleurs personnalisées', 'Custom colours', 'Colores personalizados'),
    inherited: tr("Hérite de l'école", 'Inherited from school', 'Heredados de la escuela'),
    noLinkedSchool: tr('Aucune école', 'No school', 'Sin escuela'),
    aliases: tr('Alias :', 'Aliases:', 'Alias:'),
    edit: tr('Modifier', 'Edit', 'Editar'),
    editTeam: tr("Modifier l'équipe", 'Edit team', 'Editar equipo'),
    preview: tr('Aperçu :', 'Preview:', 'Vista previa:'),
    linkedSchool: tr('École associée', 'Linked school', 'Escuela vinculada'),
    optionalSuffix: tr("Suffixe de l'équipe (optionnel)", 'Team suffix (optional)', 'Sufijo del equipo (opcional)'),
    teamName: tr("Nom de l'équipe", 'Team name', 'Nombre del equipo'),
    clearSuffix: tr('Retirer le suffixe', 'Remove suffix', 'Quitar sufijo'),
    suffixExample: tr('Ex. : 1, 3A, Maely', 'E.g. 1, 3A, Maely', 'Ej.: 1, 3A, Maely'),
    autoBrackets: tr('Les parenthèses sont ajoutées automatiquement. Laissez ce champ vide pour utiliser le nom par défaut.', 'Parentheses are added automatically. Leave blank to use the default name.', 'Los paréntesis se añaden automáticamente. Deja el campo en blanco para usar el nombre predeterminado.'),
    linkOrName: tr("Associez une école ou saisissez un nom d'équipe.", 'Link a school or enter a team name.', 'Vincula una escuela o escribe el nombre del equipo.'),
    colours: tr('Couleurs', 'Colours', 'Colores'),
    teamColours: tr('Couleurs personnalisées pour cette équipe (override)', 'Custom colours for this team (override)', 'Colores personalizados para este equipo'),
    inheritFrom: tr('Héritées de', 'Inherited from', 'Heredados de'),
    defaultColours: tr('Couleurs par défaut', 'Default colours', 'Colores predeterminados'),
    customize: tr('Personnaliser', 'Customize', 'Personalizar'),
    primary: tr('Couleur principale', 'Primary colour', 'Color principal'),
    secondary: tr('Couleur secondaire', 'Secondary colour', 'Color secundario'),
    pdfAliases: tr('Alias PDF (séparés par des virgules)', 'PDF aliases (comma-separated)', 'Alias de los PDF (separados por comas)'),
    save: tr('Sauvegarder', 'Save', 'Guardar'),
    filter: tr('Filtrer les écoles ou équipes', 'Filter schools or teams', 'Filtrar escuelas o equipos'),
    allLevels: tr('Tous les niveaux', 'All levels', 'Todos los niveles'),
    byLevel: tr('Par niveau', 'By level', 'Por nivel'),
    allDivisions: tr('(toutes divisions)', '(all divisions)', '(todas las divisiones)'),
    byDivision: tr('Par division', 'By division', 'Por división'),
    addSchool: tr('Ajouter une école', 'Add school', 'Añadir escuela'),
    noTeams: tr('Aucune équipe associée', 'No linked teams', 'Sin equipos vinculados'),
    editSchool: tr("Modifier l'école", 'Edit school', 'Editar escuela'),
    newSchool: tr('Nouvelle école', 'New school', 'Nueva escuela'),
    fullName: tr("Nom complet de l'école", 'Full school name', 'Nombre completo de la escuela'),
    shortName: tr('Surnom (optionnel)', 'Short name (optional)', 'Nombre corto (opcional)'),
    shortExample: tr('ex: Le Triolet, Mont Notre-Dame', 'e.g. Le Triolet, Mont Notre-Dame', 'ej.: Le Triolet, Mont Notre-Dame'),
    shortHint: tr("Le nom couramment utilisé pour parler de l'école. Il sert aussi à reconnaître l'école dans les PDF.", 'The school’s common name. It also helps identify the school in PDFs.', 'El nombre habitual de la escuela. También sirve para identificarla en los PDF.'),
    sportsName: tr("Nom d'équipe par défaut (ex. Les Harfangs)", 'Default team name (e.g. Les Harfangs)', 'Nombre de equipo predeterminado (ej.: Les Harfangs)'),
    sportsExample: tr('ex: Les Harfangs', 'e.g. Les Harfangs', 'ej.: Les Harfangs'),
    coloursHint: tr(
      "Les équipes avec un suffixe utilisent le surnom de l'école ou, à défaut, son nom complet. Les couleurs sont héritées sauf si elles sont personnalisées. Utilisez les",
      'Teams with a suffix use the school’s short name or, if absent, its full name. Colours are inherited unless customized. Use the',
      'Los equipos con sufijo usan el nombre corto de la escuela o, en su defecto, el nombre completo. Los colores se heredan salvo que se personalicen. Usa los'
    ),
    aliasesLabel: tr('Alias PDF', 'PDF aliases', 'alias de los PDF'),
    rseqAliases: tr('ci-dessous pour les abréviations RSEQ.', 'below for RSEQ abbreviations.', 'de abajo para las abreviaturas del RSEQ.'),
    street: tr('Adresse civique', 'Street address', 'Dirección'),
    city: tr('Ville', 'City', 'Ciudad'),
    postalCode: tr('Code postal', 'Postal code', 'Código postal'),
    generalSettings: tr('Paramètres généraux', 'General settings', 'Configuración general'),
    activeSeason: tr('Saison active :', 'Active season:', 'Temporada activa:'),
    renameHint: tr(". Pour la renommer ou commencer une nouvelle saison, utilisez l'onglet", '. To rename it or start a new season, go to', '. Para cambiarle el nombre o iniciar otra temporada, ve a'),
    league: tr('Ligue / Région', 'League / Region', 'Liga / Región'),
    newPin: tr("Nouveau NIP administrateur (laisser vide pour conserver l'actuel)", 'New administrator PIN (leave blank to keep the current PIN)', 'Nuevo PIN de administrador (deja el campo en blanco para conservar el actual)'),
    minPin: tr('Minimum 4 caractères', 'At least 4 characters', 'Mínimo 4 caracteres'),
    saveSettings: tr('Enregistrer les paramètres', 'Save settings', 'Guardar configuración'),

    // Seasons and version history
    calendarLabel: tr('Calendrier', 'Calendar', 'Calendario'),
    standingsTables: tr('Classements', 'Standings', 'Clasificaciones'),
    results: tr('Résultats', 'Results', 'Resultados'),
    importLog: tr('Journal des imports', 'Import log', 'Registro de importaciones'),
    seasonList: tr('Liste des saisons', 'Season list', 'Lista de temporadas'),
    legacy: tr('Ancien format', 'Legacy format', 'Formato anterior'),
    createConfirm: (name: string, current: string) => tr(
      `Créer la saison « ${name} » et l'activer?\n\nLa nouvelle saison commence vide : importez ensuite son calendrier maître. La saison « ${current} » et toutes ses données (tournois, classements, résultats) sont conservées et peuvent être réactivées en tout temps.`,
      `Create and activate “${name}”?\n\nThe new season starts empty. Import its master calendar next. “${current}” and all its tournaments, standings and results will be kept and can be reactivated at any time.`,
      `¿Crear y activar la temporada «${name}»?\n\nLa nueva temporada empieza vacía. Después, importa su calendario general. Se conservarán «${current}» y todos sus torneos, clasificaciones y resultados. Podrás reactivarla en cualquier momento.`
    ),
    createError: error('Impossible de créer la saison.', 'Could not create the season.', 'No se pudo crear la temporada.'),
    activateError: error("Impossible d'activer la saison.", 'Could not activate the season.', 'No se pudo activar la temporada.'),
    renameError: error('Impossible de renommer la saison.', 'Could not rename the season.', 'No se pudo cambiar el nombre de la temporada.'),
    deleteError: error('Impossible de supprimer la saison.', 'Could not delete the season.', 'No se pudo eliminar la temporada.'),
    checkpointError: error('Impossible de créer le point de sauvegarde.', 'Could not create the checkpoint.', 'No se pudo crear el punto de restauración.'),
    restoreError: error('Impossible de restaurer cette version.', 'Could not restore this version.', 'No se pudo restaurar esta versión.'),
    restoreConfirm: (seq: number, label: string, date: string) => tr(
      `Restaurer la version #${seq} (« ${label} »)?\n\nToutes les données (saisons, calendriers, équipes, résultats, classements, écoles) reviendront à leur état du ${date}.\n\nL'état actuel reste dans l'historique : cette restauration pourra être annulée.`,
      `Restore version #${seq} (“${label}”)?\n\nAll data (seasons, calendars, teams, results, standings and schools) will revert to its state on ${date}.\n\nThe current state will remain in the history, so you can undo this restore.`,
      `¿Restaurar la versión n.º ${seq} («${label}»)?\n\nTodos los datos (temporadas, calendarios, equipos, resultados, clasificaciones y escuelas) volverán al estado del ${date}.\n\nEl estado actual se conservará en el historial para que puedas deshacer la restauración.`
    ),
    seasons: tr('Saisons', 'Seasons', 'Temporadas'),
    seasonsHint: tr(
      "Une seule saison est active à la fois : c'est celle que le site affiche et dans laquelle les PDF sont importés. Les saisons précédentes sont conservées intégralement, avec chacun de leurs tournois et classements.",
      'Only one season is active at a time. The site displays this season and imports PDFs into it. Previous seasons are preserved with all their tournaments and standings.',
      'Solo hay una temporada activa a la vez. Es la que se muestra en el sitio y en la que se importan los PDF. Las temporadas anteriores se conservan con todos sus torneos y clasificaciones.'
    ),
    loadingSeasons: tr('Chargement des saisons...', 'Loading seasons...', 'Cargando temporadas...'),
    seasonInput: tr('Nouveau nom de la saison', 'New season name', 'Nuevo nombre de la temporada'),
    saveName: tr('Enregistrer', 'Save', 'Guardar'),
    active: tr('Active', 'Active', 'Activa'),
    createdOn: tr('créée le', 'created on', 'creada el'),
    activate: tr('Activer', 'Activate', 'Activar'),
    rename: tr('Renommer', 'Rename', 'Cambiar nombre'),
    remove: tr('Supprimer', 'Delete', 'Eliminar'),
    newSeason: tr('Nouvelle saison', 'New season', 'Nueva temporada'),
    seasonExample: tr('ex. Saison 2027-2028', 'e.g. 2027-2028 Season', 'ej.: Temporada 2027-2028'),
    createActivate: tr('Créer et activer', 'Create and activate', 'Crear y activar'),
    history: tr('Historique des versions', 'Version history', 'Historial de versiones'),
    historyHint: tr(
      "Chaque import et chaque modification enregistre automatiquement une version complète des données. Restaurer une version remet toutes les données dans cet état; l'état actuel reste dans l'historique, donc une restauration peut elle-même être annulée.",
      'Each import or edit automatically saves a full version of the data. Restoring a version reverts all data to that state. The current state stays in the history, so you can undo a restore.',
      'Cada importación o cambio guarda automáticamente una versión completa de los datos. Al restaurar una versión, todos los datos vuelven a ese estado. El estado actual permanece en el historial, así que puedes deshacer la restauración.'
    ),
    recovery: tr("Si l'application ne démarre plus, arrêtez le serveur puis utilisez", 'If the app won’t start, stop the server and run', 'Si la aplicación no arranca, detén el servidor y ejecuta'),
    recoveryTitle: tr('Récupération en ligne de commande', 'Command-line recovery', 'Recuperación desde la línea de comandos'),
    versionDetails: tr('Détails de la version', 'Version details', 'Detalles de la versión'),
    and: tr('et', 'and', 'y'),
    storedIn: tr(". L'historique est stocké dans", '. History is stored in', '. El historial se guarda en'),
    backup: tr(': copiez aussi le dossier', '— also back up the', '— copia también la carpeta'),
    elsewhere: tr('ailleurs de temps en temps.', 'folder elsewhere periodically.', 'en otro lugar de vez en cuando.'),
    checkpoint: tr('Point de sauvegarde (facultatif : description)', 'Checkpoint (optional description)', 'Punto de restauración (descripción opcional)'),
    checkpointExample: tr("ex. Avant l'import du 3e tournoi", 'e.g. Before importing tournament 3', 'ej.: Antes de importar el tercer torneo'),
    newCheckpoint: tr('Créer un point de sauvegarde', 'Create checkpoint', 'Crear punto de restauración'),
    externalFiles: tr("Fichiers modifiés hors de l'application", 'Files changed outside the app', 'Archivos modificados fuera de la aplicación'),
    since: tr('depuis la version #', 'since version #', 'desde la versión n.º '),
    historyNext: tr(". Ces modifications seront ajoutées à l'historique à la prochaine opération. Pour les annuler, restaurez la version #", '. These changes will be recorded on the next operation. To undo them, restore version #', '. Estos cambios se guardarán en la próxima operación. Para deshacerlos, restaura la versión n.º '),
    loadingHistory: tr("Chargement de l'historique...", 'Loading history...', 'Cargando historial...'),
    noVersions: tr('Aucune version enregistrée pour le moment.', 'No saved versions yet.', 'Aún no hay versiones guardadas.'),
    currentVersion: tr('Version actuelle', 'Current version', 'Versión actual'),
    changedFiles: tr('Fichiers modifiés :', 'Changed files:', 'Archivos modificados:'),
    restore: tr('Restaurer', 'Restore', 'Restaurar'),
    showMore: (n: number) => tr(`Afficher plus (${n} version${n > 1 ? 's' : ''} plus ancienne${n > 1 ? 's' : ''})`, `Show more (${n} older version${n > 1 ? 's' : ''})`, `Mostrar más (${n} ${n === 1 ? 'versión anterior' : 'versiones anteriores'})`),

    // RSEQ imports and schedule review
    scanError: tr('Vérification du site RSEQ impossible.', 'Could not check the RSEQ website.', 'No se pudo consultar el sitio del RSEQ.'),
    importError: tr("Erreur lors de l'import.", 'Import failed.', 'Error de importación.'),
    fileError: tr("Erreur d'analyse du fichier.", 'Could not parse the file.', 'No se pudo analizar el archivo.'),
    published: tr('Publié le', 'Published on', 'Publicado el'),
    current: tr('Actuel :', 'Current:', 'Actual:'),
    review: tr('Réviser', 'Review', 'Revisar'),
    rseqFiles: tr('Fichiers publiés sur le site RSEQ', 'Files published on the RSEQ website', 'Archivos publicados en el sitio del RSEQ'),
    scanHint: tr(
      'Recherche le calendrier maître, les horaires des tournois à venir, toutes les feuilles de résultats et tous les classements de la saison dans la médiathèque du site RSEQ, y compris ceux qui ne sont plus affichés sur la page volleyball. Une nouvelle version du calendrier maître (sections et écoles hôtes confirmées) est détectée même si son adresse change.',
      'Searches the RSEQ media library for the master calendar, upcoming tournament schedules and all results and standings for the season, including files no longer listed on the volleyball page. Detects updated master calendars with confirmed pools and host schools even if the URL changes.',
      'Busca en la biblioteca del RSEQ el calendario general, los horarios de los próximos torneos y todos los resultados y clasificaciones de la temporada, incluso los que ya no aparecen en la página de voleibol. Detecta las actualizaciones del calendario con los grupos y las escuelas anfitrionas confirmados aunque cambie la dirección.'
    ),
    checking: tr('Vérification…', 'Checking…', 'Comprobando…'),
    checkNew: tr('Vérifier les nouveaux fichiers', 'Check for new files', 'Buscar archivos nuevos'),
    checked: tr('Vérifié le', 'Checked on', 'Última comprobación:'),
    inferredUrls: tr(' · adresses déduites du calendrier et de la page volleyball', ' · URLs inferred from the calendar and volleyball page', ' · direcciones deducidas del calendario y de la página de voleibol'),
    file: tr('Fichier', 'File', 'Archivo'),
    status: tr('Statut', 'Status', 'Estado'),
    otherFiles: tr('Autres fichiers', 'Other files', 'Otros archivos'),
    importing: tr('Import en cours…', 'Importing…', 'Importando…'),
    importDetails: tr("Détails de l'import", 'Import details', 'Detalles de la importación'),
    dateLabel: tr('Date', 'Date', 'Fecha'),
    missingDate: tr('Date du tournoi introuvable dans le PDF : l’horaire ne peut pas être sauvegardé.', 'No tournament date found in the PDF. The schedule cannot be saved.', 'No se encontró la fecha del torneo en el PDF. No se puede guardar el horario.'),
    missingCategory: tr('Catégorie absente : importez d’abord le calendrier maître de la saison.', 'Missing category. Import the season’s master calendar first.', 'Falta la categoría. Importa primero el calendario general de la temporada.'),
    unmatchedHint: tr('l’horaire les affichera sous leur nom du PDF. Fusionnez ou renommez les équipes au besoin.', 'The schedule will use the names from the PDF. Merge or rename teams as needed.', 'El horario mostrará los nombres del PDF. Fusiona los equipos o cambia sus nombres si es necesario.'),
    unknownSchool: tr('École non reconnue', 'Unrecognized school', 'Escuela no reconocida'),
    unmatched: tr('non reconnue', 'unrecognized', 'sin identificar'),
    time: tr('Heure', 'Time', 'Hora'),
    courtLabel: tr('Terrain', 'Court', 'Cancha'),
    match: tr('Match', 'Match', 'Partido'),
    placementMatch: tr('classement', 'placement match', 'partido de clasificación'),
  };
}

export function useAdminI18n() {
  const ui = useI18n();
  return useMemo(() => adminMessages(ui), [ui]);
}
