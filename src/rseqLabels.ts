import type { Language, Translate } from '../shared/language.js';

/** Translate known calendar wording only for display. Preserve new or edited rules verbatim. */
export function calendarText(
  language: Language,
  tr: Translate,
  teamCount: (n: number) => string,
  sections: (names: string[]) => string
) {
  const phrases = new Map<string, string>();
  const add = (fr: string, en: string, es: string) => phrases.set(fr, tr(fr, en, es));
  add('À confirmer', 'To be confirmed', 'Por confirmar');
  add('Date à préciser', 'Date to be confirmed', 'Fecha por confirmar');
  add('Toutes les équipes', 'All teams', 'Todos los equipos');
  add('Finale régionale (CRS)', 'Regional final (CRS)', 'Final regional (CRS)');
  add('Championnat régional scolaire (CRS)', 'Regional school championship (CRS)', 'Campeonato regional escolar (CRS)');
  add('Points de classement', 'Standings points', 'Puntos de clasificación');
  add('Les parties ne comptent pas au classement général', 'Matches do not count towards the overall standings', 'Los partidos no cuentan para la clasificación general');
  add('Les parties comptent au classement général', 'Matches count towards the overall standings', 'Los partidos cuentan para la clasificación general');
  add('Serpentin selon le classement de la catégorie année précédente', 'Serpentine seeding based on last season’s standings in this category', 'Distribución en serpentina según la clasificación de la categoría en la temporada anterior');
  add('Voir annexe', 'See appendix', 'Ver anexo');
  add('N/A', 'N/A', 'No se aplica');
  add('4 équipes 1ère position + meilleur 2e (Section A)', 'Pool A: the four pool winners and the best runner-up', 'Grupo A: los cuatro ganadores de grupo y el mejor segundo');
  add('Meilleurs de chaque section + meilleur 2e (section A)', 'Pool A: each pool winner and the best runner-up', 'Grupo A: los ganadores de cada grupo y el mejor segundo');
  add('2e et 3e des 2e position et 1er et 2e des 3e position (section B)',
    'Pool B: runners-up ranked 2nd and 3rd, plus the two best third-place teams',
    'Grupo B: los equipos que ocupan los puestos 2 y 3 entre los segundos de grupo, más los dos mejores terceros');
  add('3e des 3e position et les 4e position de chaque section (Section C)',
    'Pool C: the third-ranked team among the third-place finishers, plus all fourth-place teams',
    'Grupo C: el equipo que ocupa el puesto 3 entre los terceros de grupo, más todos los cuartos de grupo');
  add('2e, 3e et 4e des 2e position et 1er et 2e des 3e position (Section B)',
    'Pool B: runners-up ranked 2nd to 4th, plus the two best third-place teams',
    'Grupo B: los equipos que ocupan los puestos 2 a 4 entre los segundos de grupo, más los dos mejores terceros');
  add('3e et 4e des 3e position et 1er, 2e et 3e des 4e position (Section C)',
    'Pool C: third-place teams ranked 3rd and 4th, plus the three best fourth-place teams',
    'Grupo C: los equipos que ocupan los puestos 3 y 4 entre los terceros de grupo, más los tres mejores cuartos');
  add('4e des 4e position et 5e section A, B et C (Section D)',
    'Pool D: the fourth-ranked team among the fourth-place finishers, plus the fifth-place teams from pools A, B and C',
    'Grupo D: el equipo que ocupa el puesto 4 entre los cuartos de grupo, más los quintos de los grupos A, B y C');
  add('2 meilleurs de chaque section et meilleur 3e (section A)', 'Pool A: the top two teams in each pool and the best third-place team', 'Grupo A: los dos primeros de cada grupo y el mejor tercero');
  add('2e meilleur 3e, 1er 4e, 2e 4e et 5e de la section A (section B)', 'Pool B: the second-best third-place team, both fourth-place teams and the fifth-place team from pool A', 'Grupo B: el segundo mejor tercero, los dos cuartos y el quinto del grupo A');
  add('2e meilleur 3e, 1er 4e, 2e 4e 1er 5e, 2e 5e et 6e (section B)', 'Pool B: the second-best third-place team, the two fourth-place teams, the two fifth-place teams and the sixth-place team', 'Grupo B: el segundo mejor tercero, los dos cuartos, los dos quintos y el sexto');

  function translatePart(raw: string) {
    const text = raw.trim().replace(/\s*,\s*/g, ', ').replace(/\(section A$/, '(section A)');
    const known = phrases.get(text);
    if (known) return known;
    const count = /^(\d+) équipes?$/.exec(text);
    if (count) return teamCount(Number(count[1]));
    const top = /^(\d+) premières équipes au classement$/.exec(text);
    if (top) return tr(raw, `Top ${top[1]} teams in the standings`, `Los ${top[1]} primeros de la clasificación`);
    const location = /^Endroit à confirmer selon le classement après (\d+)\s*e tournoi$/.exec(text);
    if (location) return tr(raw, `Venue to be confirmed based on the standings after tournament ${location[1]}`, `Sede por confirmar según la clasificación tras el torneo ${location[1]}`);
    const movement = /^Progression-r[ée]gression (une|deux) équipes?( par section)?$/.exec(text);
    if (movement) {
      const two = movement[1] === 'deux';
      return tr(raw,
        `Promotion and relegation: ${two ? 'two teams' : 'one team'}${movement[2] ? ' per pool' : ''}`,
        `Ascensos y descensos: ${two ? 'dos equipos' : 'un equipo'}${movement[2] ? ' por grupo' : ''}`);
    }
    const pools = /^Sections? ([A-Zx](?:(?:, |,? et )[A-Zx])*)$/.exec(text);
    if (pools) {
      const names = pools[1].match(/[A-Zx]/g) ?? [];
      if (names.every(name => name === 'x')) {
        return names.length === 1
          ? tr(raw, 'Pool to be confirmed', 'Grupo por confirmar')
          : tr(raw, `${names.length} pools to be confirmed`, `${names.length} grupos por confirmar`);
      }
      return sections(names);
    }
    return raw;
  }
  return (text: string) => language === 'fr' ? text : text.split(' | ').map(translatePart).join(' | ');
}
