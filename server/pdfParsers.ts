import type {
  Division,
  DivisionFormat,
  DivisionStandings,
  FinalMatchResult,
  MatchResult,
  ParsedCalendarDivision,
  ParsedPdfPayload,
  ScheduledGame,
  ScheduledTournament,
  ScheduledVenue,
  ScheduleSection,
  ScheduleTeam,
  ScheduleVenue,
  SectionTeamStanding,
  SetScore,
  StandingRow,
  TournamentResult,
  TournamentSchedule,
  TournamentSectionResult,
} from '../shared/types.js';
import {
  normalizeDivisionTitle,
  normalizeKey,
  parseFrenchDate,
  parseFrenchNumber,
  slugify,
} from '../shared/normalize.js';
import {
  extractPdfPages,
  groupItemsIntoRows,
  type PdfPageData,
  type PdfTextItem,
} from './pdfExtract.js';

const FRENCH_DATE_REGEX =
  /^\d{1,2}\s*(?:er)?\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+\d{4}$/i;

const FRENCH_DATE_INLINE_REGEX =
  /(\d{1,2}\s*(?:er)?\s+(?:janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre)\s+\d{4})/i;

/** Left column of the "Dates et lieux des tournois" table. */
const DATE_COLUMN_MAX_X = 210;

/** Column titles that some versions of the calendar print above the table of tournaments. */
const SCHEDULE_HEADER_RE = /^(?:dates?|sections?|lieux?)$/i;

/**
 * Splits the dates of the left column from the other items. A date can be written in several
 * pieces ("1", a superscript "er", "février 2026"): the pieces of a row that form a date together
 * are merged into a single item.
 */
function splitDateItems(items: PdfTextItem[]): { dateItems: PdfTextItem[]; nonDateItems: PdfTextItem[] } {
  const inDateColumn = (it: PdfTextItem) => it.x < DATE_COLUMN_MAX_X;
  const dateItems = items.filter((it) => inDateColumn(it) && FRENCH_DATE_REGEX.test(it.str));
  const consumed = new Set(dateItems);
  for (const row of groupItemsIntoRows(items.filter((it) => inDateColumn(it) && !consumed.has(it)), 6)) {
    if (row.items.length < 2) continue;
    const text = row.items
      .map((it) => it.str.trim())
      .join(' ')
      .replace(/\s+/g, ' ')
      .replace(/^(\d{1,2}) er\b/, '$1er');
    if (!FRENCH_DATE_REGEX.test(text)) continue;
    // The month sits on the line of the date (the superscript is a bit higher)
    const main = row.items.find((it) => /[a-zà-ÿ]{3}/i.test(it.str)) ?? row.items[0];
    const left = Math.min(...row.items.map((it) => it.x));
    const right = Math.max(...row.items.map((it) => it.x + it.width));
    dateItems.push({ ...main, str: text, x: left, width: right - left });
    for (const it of row.items) consumed.add(it);
  }
  return {
    dateItems: dateItems.sort((a, b) => a.y - b.y),
    nonDateItems: items.filter((it) => !consumed.has(it)),
  };
}

export function detectPdfType(pages: PdfPageData[]): 'calendar' | 'standings' | 'results' | 'schedule' {
  const firstPageText = pages[0]?.items.map((i) => i.str).join(' ') ?? '';
  const allText = pages
    .slice(0, 3)
    .map((p) => p.items.map((i) => i.str).join(' '))
    .join(' ');

  if (/SG\/SJ|Parties\s+jou[ée]es|Classement\s+apr[èe]s/i.test(firstPageText)) {
    return 'standings';
  }
  if (
    /Cat[ée]gorie\s*:/i.test(firstPageText) &&
    /Lieu\s*:/i.test(firstPageText) &&
    (/Section\s*:/i.test(firstPageText) || /PP\/PC/i.test(firstPageText))
  ) {
    return 'results';
  }
  if (/Dates et lieux des tournois|Liste des [ée]quipes|Format de saison/i.test(allText)) {
    return 'calendar';
  }
  if (/#\s*match/i.test(allText) && /\btournoi\b/i.test(allText) && /\d{1,2}\s*h\s*\d{2}/.test(allText)) {
    return 'schedule';
  }
  if (/Classement/i.test(firstPageText)) {
    return 'standings';
  }
  return 'results';
}

/**
 * Exact DP partitioning of M sorted venue rows into K sorted date rows,
 * where each date label sits at the vertical center of its merged rows.
 */
function assignVenuesToDates(
  dateItems: PdfTextItem[],
  venueRows: Array<{ y: number; sectionsLabel: string; hostName: string }>
): Array<{ dateItem: PdfTextItem; venues: ScheduledVenue[] }> {
  const K = dateItems.length;
  const M = venueRows.length;
  if (K === 0) return [];
  if (M === 0) {
    return dateItems.map((d) => ({ dateItem: d, venues: [] }));
  }
  if (M < K) {
    // Fallback: nearest date per venue row
    const buckets: ScheduledVenue[][] = Array.from({ length: K }, () => []);
    for (const vr of venueRows) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let k = 0; k < K; k++) {
        const dist = Math.abs(vr.y - dateItems[k].y);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = k;
        }
      }
      buckets[bestIdx].push({
        sectionsLabel: vr.sectionsLabel,
        hostName: vr.hostName,
      });
    }
    return dateItems.map((d, k) => ({ dateItem: d, venues: buckets[k] }));
  }

  // dp[k][m] = min cost to assign first m venue rows to first k dates
  const INF = 1e9;
  const dp: number[][] = Array.from({ length: K + 1 }, () => Array(M + 1).fill(INF));
  const parent: number[][] = Array.from({ length: K + 1 }, () => Array(M + 1).fill(-1));
  dp[0][0] = 0;

  for (let k = 1; k <= K; k++) {
    const dy = dateItems[k - 1].y;
    for (let m = k; m <= M - (K - k); m++) {
      for (let prev = k - 1; prev < m; prev++) {
        if (dp[k - 1][prev] >= INF) continue;
        const center = (venueRows[prev].y + venueRows[m - 1].y) / 2;
        const cost = dp[k - 1][prev] + Math.abs(center - dy);
        if (cost < dp[k][m]) {
          dp[k][m] = cost;
          parent[k][m] = prev;
        }
      }
    }
  }

  // Reconstruct ranges
  const ranges: Array<[number, number]> = Array(K);
  let curM = M;
  for (let k = K; k >= 1; k--) {
    const prev = parent[k][curM];
    ranges[k - 1] = [prev, curM];
    curM = prev;
  }

  return dateItems.map((d, k) => {
    const [start, end] = ranges[k];
    const venues: ScheduledVenue[] = venueRows.slice(start, end).map((vr) => ({
      sectionsLabel: vr.sectionsLabel,
      hostName: vr.hostName,
    }));
    return { dateItem: d, venues };
  });
}

function parseCalendarPdf(pages: PdfPageData[], fileName: string): ParsedPdfPayload {
  const warnings: string[] = [];
  const divisionMap = new Map<
    string,
    { division: Division; teamNames: string[] }
  >();

  for (const page of pages) {
    // 1. Find banner title near top of page (y < 125)
    const bannerItems = page.items.filter(
      (it) => it.y < 125 && /volleyball|atome|benjamin|cadet|juv[ée]nile/i.test(it.str)
    );
    const bannerText = bannerItems
      .sort((a, b) => a.x - b.x)
      .map((i) => i.str)
      .join(' ')
      .trim();

    if (!bannerText) {
      warnings.push(`Page ${page.pageNumber} : titre de catégorie introuvable.`);
      continue;
    }

    const norm = normalizeDivisionTitle(bannerText);
    let entry = divisionMap.get(norm.id);
    if (!entry) {
      entry = {
        division: {
          id: norm.id,
          name: norm.name,
          level: norm.level,
          gender: norm.gender,
          divisionLabel: norm.divisionLabel,
          teamCount: 0,
          format: {},
          initialSections: {},
          schedule: [],
        },
        teamNames: [],
      };
      divisionMap.set(norm.id, entry);
    }

    const listeHeader = page.items.find((it) => /^Liste des [ée]quipes/i.test(it.str));
    const formatHeader = page.items.find((it) => /^Format de saison/i.test(it.str));
    const datesHeader = page.items.find((it) => /^Dates et lieux des tournois/i.test(it.str));

    // 2. Parse team list
    if (listeHeader) {
      const yMin = listeHeader.y + 8;
      const yMax = formatHeader ? formatHeader.y - 8 : datesHeader ? datesHeader.y - 8 : page.height;
      const teamItems = page.items
        .filter((it) => it.y > yMin && it.y < yMax)
        .sort((a, b) => (Math.abs(a.x - b.x) > 80 ? a.x - b.x : a.y - b.y));

      // Group items on same row + same column (left column < 250, right column >= 250)
      const leftCol = groupItemsIntoRows(
        teamItems.filter((it) => it.x < 245),
        6
      );
      const rightCol = groupItemsIntoRows(
        teamItems.filter((it) => it.x >= 245),
        6
      );
      for (const r of [...leftCol, ...rightCol]) {
        const name = r.text.trim();
        if (name && !entry.teamNames.includes(name)) {
          entry.teamNames.push(name);
        }
      }
      entry.division.teamCount = entry.teamNames.length;
    }

    // 3. Parse season format
    if (formatHeader) {
      const yMin = formatHeader.y + 8;
      const yMax = datesHeader ? datesHeader.y - 8 : page.height;
      const formatItems = page.items.filter((it) => it.y > yMin && it.y < yMax);
      const splitX = 240;
      const leftRows = groupItemsIntoRows(
        formatItems.filter((it) => it.x < splitX),
        9
      );
      const rightRows = groupItemsIntoRows(
        formatItems.filter((it) => it.x >= splitX),
        6
      );

      // Pair each right row with its nearest left row label
      const fmt: DivisionFormat = { ...entry.division.format };
      const labelValues = new Map<string, string[]>();
      for (const rr of rightRows) {
        let nearestLabel = '';
        let bestDist = Infinity;
        for (const lr of leftRows) {
          const dist = Math.abs(rr.y - lr.y);
          if (dist < bestDist) {
            bestDist = dist;
            nearestLabel = lr.text;
          }
        }
        if (nearestLabel) {
          const key = nearestLabel.toLowerCase();
          const arr = labelValues.get(key) ?? [];
          arr.push(rr.text.trim());
          labelValues.set(key, arr);
        }
      }

      for (const [key, vals] of labelValues.entries()) {
        const joined = vals.join(' | ');
        if (key.includes('nombre')) {
          fmt.teamCountLabel = joined;
          const n = parseInt(joined, 10);
          if (Number.isFinite(n) && n > 0) entry.division.teamCount = n;
        } else if (key.includes('formule')) {
          fmt.rankingFormula = joined;
        } else if (key.includes('finale')) {
          fmt.regionalFinals = joined;
        } else if (key.includes('1er tournoi') && !key.includes('semage')) {
          fmt.firstTournamentRule = joined;
        } else if (key.includes('semage') && key.includes('1')) {
          fmt.firstTournamentSeeding = joined;
        } else if (key.includes('semage') && key.includes('2')) {
          fmt.secondTournamentSeeding = joined;
        } else if (key.includes('semage') && key.includes('saison')) {
          fmt.seasonSeeding = joined;
        }
      }
      entry.division.format = fmt;
    }

    // 4. Parse 1st-Tournament Sections (if present before Dates et lieux)
    const sectionHeaderCandidates = page.items.filter(
      (it) =>
        it.y > 120 &&
        (!datesHeader || it.y < datesHeader.y - 10) &&
        /^Section\s+[A-Z]\b/i.test(it.str)
    );

    if (sectionHeaderCandidates.length > 0) {
      const bands = groupItemsIntoRows(sectionHeaderCandidates, 12);
      const yBottomLimit = datesHeader ? datesHeader.y - 8 : page.height;

      for (let bIdx = 0; bIdx < bands.length; bIdx++) {
        const band = bands[bIdx];
        const bandHeaders = band.items
          .map((it) => ({
            letter: it.str.match(/^Section\s+([A-Z])\b/i)?.[1].toUpperCase() || '',
            x: it.x,
            y: it.y,
          }))
          .filter((h) => h.letter)
          .sort((a, b) => a.x - b.x);

        const yStart = band.y + 10;
        const yEnd = bIdx + 1 < bands.length ? bands[bIdx + 1].y - 10 : yBottomLimit;

        const bandItems = page.items.filter(
          (it) =>
            it.y > yStart &&
            it.y < yEnd &&
            !/^(er|Tournoi\)|Section\s+[A-Z])/i.test(it.str)
        );

        // Compute horizontal boundaries between headers in this band
        for (let hIdx = 0; hIdx < bandHeaders.length; hIdx++) {
          const h = bandHeaders[hIdx];
          const prevX = hIdx > 0 ? (bandHeaders[hIdx - 1].x + h.x) / 2 - 20 : 0;
          const nextX =
            hIdx + 1 < bandHeaders.length
              ? (h.x + bandHeaders[hIdx + 1].x) / 2 - 20
              : page.width;
          // Use clean midpoints between header x centers
          const xMin = hIdx === 0 ? 0 : (bandHeaders[hIdx - 1].x + h.x) / 2;
          const xMax =
            hIdx === bandHeaders.length - 1
              ? page.width
              : (h.x + bandHeaders[hIdx + 1].x) / 2;
          void prevX;
          void nextX;

          const colItems = bandItems.filter((it) => {
            const cx = it.x + it.width / 2;
            // Compare with header center (header text "Section A (1" is left of center, add ~55)
            return cx >= xMin - 20 && cx < xMax + 20;
          });

          // Better: assign each item in bandItems to closest header by horizontal distance!
          void colItems;
        }

        // Assign each row item in this band to the closest section header by x-center
        const rowsInBand = groupItemsIntoRows(bandItems, 6);
        const headerCenters = bandHeaders.map((h) => ({
          letter: h.letter,
          cx: h.x + 55,
        }));

        // Group items per horizontal slot using midpoint boundaries
        const boundaries: number[] = [0];
        for (let i = 0; i < headerCenters.length - 1; i++) {
          boundaries.push((headerCenters[i].cx + headerCenters[i + 1].cx) / 2);
        }
        boundaries.push(page.width + 100);

        for (let i = 0; i < headerCenters.length; i++) {
          const letter = headerCenters[i].letter;
          const lo = boundaries[i];
          const hi = boundaries[i + 1];
          const names: string[] = [];
          for (const row of rowsInBand) {
            const cellItems = row.items.filter((it) => {
              const mid = it.x + it.width / 2;
              return mid >= lo && mid < hi;
            });
            const cellText = cellItems.map((c) => c.str).join(' ').trim();
            if (cellText && !/^er$|^Tournoi\)$/i.test(cellText)) {
              names.push(cellText);
            }
          }
          if (names.length > 0) {
            entry.division.initialSections[letter] = names;
          }
        }
      }
    }

    // 5. Parse "Dates et lieux des tournois"
    if (datesHeader) {
      const below = page.items.filter((it) => it.y > datesHeader.y + 8);
      const allRowsBelow = groupItemsIntoRows(below, 7);

      // Extract CRS row(s)
      const crsRows = allRowsBelow.filter((r) => /\(CRS\)|^CRS\s*:/i.test(r.text));
      const crsY = crsRows.length > 0 ? Math.min(...crsRows.map((r) => r.y)) - 8 : page.height;

      const regularItems = below.filter((it) => it.y < crsY);

      // Dates are on the left, venue and section rows on the right
      const { dateItems, nonDateItems } = splitDateItems(regularItems);
      const hasSectionColumn = nonDateItems.some(
        (it) => it.x >= 180 && it.x <= 360 && /^Section\b/i.test(it.str)
      );

      const groupedRight = groupItemsIntoRows(nonDateItems, 6);
      const venueRows: Array<{ y: number; sectionsLabel: string; hostName: string }> = [];

      for (const gr of groupedRight) {
        if (gr.items.every((it) => SCHEDULE_HEADER_RE.test(it.str.trim()))) continue;
        if (hasSectionColumn) {
          const secItems = gr.items.filter((it) => it.x < 365);
          const hostItems = gr.items.filter((it) => it.x >= 365);
          const sectionsLabel = secItems.map((i) => i.str).join(' ').trim() || 'Section x';
          const hostName = hostItems.map((i) => i.str).join(' ').trim();
          if (hostName) {
            venueRows.push({ y: gr.y, sectionsLabel, hostName });
          }
        } else {
          const hostName = gr.items
            .filter((it) => it.x >= DATE_COLUMN_MAX_X)
            .map((i) => i.str)
            .join(' ')
            .trim();
          if (hostName) {
            venueRows.push({
              y: gr.y,
              sectionsLabel: 'Toutes les équipes',
              hostName,
            });
          }
        }
      }

      const assigned = assignVenuesToDates(dateItems, venueRows);
      const schedule: ScheduledTournament[] = assigned.map((pair, idx) => {
        const dateLabel = pair.dateItem.str.trim();
        const iso = parseFrenchDate(dateLabel);
        return {
          id: `${norm.id}__t${idx + 1}__${iso || idx + 1}`,
          date: iso,
          dateLabel,
          isCRS: false,
          tournamentNumber: idx + 1,
          venues: pair.venues,
        };
      });

      // Add CRS event if found
      if (crsRows.length > 0) {
        const crsText = crsRows.map((r) => r.text).join(' ').replace(/\s+/g, ' ').trim();
        const dateMatch = crsText.match(FRENCH_DATE_INLINE_REGEX);
        const dateLabel = dateMatch ? dateMatch[1] : '';
        const iso = parseFrenchDate(dateLabel);
        const dashSplit = crsText.split(/\s*-\s*/);
        const afterDash = dashSplit.length > 1 ? dashSplit.slice(1).join(' - ').trim() : '';
        const isTbd = /confirmer/i.test(afterDash);

        schedule.push({
          id: `${norm.id}__crs__${iso || 'crs'}`,
          date: iso,
          dateLabel: dateLabel || 'À confirmer',
          isCRS: true,
          notes: isTbd ? afterDash : 'Championnat régional scolaire (CRS)',
          venues: [
            {
              sectionsLabel: 'Finale régionale (CRS)',
              hostName: isTbd ? 'À confirmer' : afterDash || 'À confirmer',
            },
          ],
        });
      }

      entry.division.schedule = schedule;
    }
  }

  const divisions: ParsedCalendarDivision[] = Array.from(divisionMap.values());
  if (divisions.length === 0) {
    warnings.push('Aucune catégorie détectée dans ce calendrier PDF.');
  }

  return {
    type: 'calendar',
    fileName,
    warnings,
    divisions,
  };
}

interface RawStandingsRow {
  items: PdfTextItem[];
  teamName?: string;
}

/**
 * Collects the numeric rows of one standings page with the team name beside each of them. Large
 * divisions (20+ teams) continue on the following pages, which do not repeat the header.
 */
function collectStandingsRows(page: PdfPageData, isFirstPage: boolean): RawStandingsRow[] {
  const rangHeader = page.items.find((it) => /^Rang$/i.test(it.str));
  const equipesHeader = page.items.find((it) => /^[ÉE]quipes$/i.test(it.str));
  const headerBottomY =
    isFirstPage || rangHeader || equipesHeader
      ? Math.max(rangHeader?.y ?? 135, equipesHeader?.y ?? 135) + 12
      : 0;

  const dataItems = page.items.filter((it) => it.y > headerBottomY);
  const isNumericToken = (s: string) => /^-?\d+(?:[.,]\d+)?$/.test(s.trim());

  // Numeric rows; zero cells are sometimes left blank, so a row may miss a few values
  const numericItems = dataItems.filter((it) => it.x > 110 && isNumericToken(it.str));
  const numericRows = groupItemsIntoRows(numericItems, 5).filter((r) => r.items.length >= 7);

  // Team name items: on the left side (x < 120), non-numeric
  const nameItems = dataItems.filter((it) => it.x < 120 && !isNumericToken(it.str));
  const nameRows = groupItemsIntoRows(nameItems, 6);

  return numericRows.map((nr) => {
    // Match closest team name row (typically ~10px below nr.y, or same y)
    let bestName: { text: string; dist: number } | undefined;
    for (const nm of nameRows) {
      const diff = nm.y - nr.y;
      if (diff >= -8 && diff <= 20) {
        const dist = Math.abs(diff - 9); // prefer ~9px below as in RSEQ Excel export
        if (!bestName || dist < bestName.dist) {
          bestName = { text: nm.text.trim(), dist };
        }
      }
    }
    return { items: nr.items, teamName: bestName?.text };
  });
}

/**
 * Places the values of each row in their column. The columns are those of the complete rows;
 * a value missing from a row is a zero left blank by the RSEQ spreadsheet.
 */
function alignStandingsColumns(rows: RawStandingsRow[]): Array<{ nums: number[]; teamName?: string }> {
  const width = Math.max(0, ...rows.map((r) => r.items.length));
  const complete = rows.filter((r) => r.items.length === width);
  const anchors = Array.from({ length: width }, (_, col) => {
    const xs = complete.map((r) => r.items[col].x).sort((a, b) => a - b);
    return xs[Math.floor(xs.length / 2)];
  });

  const aligned: Array<{ nums: number[]; teamName?: string }> = [];
  for (const row of rows) {
    const nums = new Array<number>(width).fill(0);
    const filled = new Array<boolean>(width).fill(false);
    for (const it of row.items) {
      let col = 0;
      for (let c = 1; c < width; c++) {
        if (Math.abs(anchors[c] - it.x) < Math.abs(anchors[col] - it.x)) col = c;
      }
      if (filled[col]) continue;
      nums[col] = parseFrenchNumber(it.str);
      filled[col] = true;
    }
    // The rank (last column) is never blank on a real standings row
    if (filled[width - 1]) aligned.push({ nums, teamName: row.teamName });
  }
  return aligned;
}

function parseStandingsPdf(pages: PdfPageData[], fileName: string): ParsedPdfPayload {
  const warnings: string[] = [];
  const page = pages[0];
  if (!page) {
    return {
      type: 'standings',
      fileName,
      warnings: ['Le PDF ne contient aucune page.'],
      standings: {
        divisionId: 'inconnu',
        divisionName: 'Inconnu',
        tournamentNumber: 1,
        label: 'Classement',
        updatedAt: new Date().toISOString(),
        sourceFile: fileName,
        rows: [],
      },
    };
  }

  const titleItem = page.items.find(
    (it) => it.y < 100 && /classement|volleyball|atome|benjamin|cadet|juv[ée]nile/i.test(it.str)
  );
  const norm = normalizeDivisionTitle(titleItem?.str || fileName.replace(/\.pdf$/i, ''));

  const tournoiItem = page.items.find((it) => it.y < 125 && /Tournoi\s*#\s*(\d+)/i.test(it.str));
  const labelItem = page.items.find((it) => it.y < 125 && /Classement\s+apr[èe]s/i.test(it.str));

  const tournamentNumber =
    Number(tournoiItem?.str.match(/(\d+)/)?.[1]) ||
    Number(labelItem?.str.match(/(\d+)/)?.[1]) ||
    1;
  const label = labelItem?.str.trim() || `Classement après ${tournamentNumber}e tournoi`;

  const rawRows = pages.flatMap((p, pageIndex) => collectStandingsRows(p, pageIndex === 0));
  const rows: StandingRow[] = [];
  for (const { nums, teamName } of alignStandingsColumns(rawRows)) {
    if (nums.length < 11) continue;

    // Last 11 numbers are cumulative standings:
    // [PJ, SG, SP, SG/SJ, PP, PC, PP/PC, Ethique, PtsClassement, Total, Rang]
    const cum = nums.slice(-11);
    const prevSlice = nums.length >= 17 ? nums.slice(-17, -11) : undefined;

    const row: StandingRow = {
      rank: Math.round(cum[10]),
      teamName: teamName || `Équipe #${rows.length + 1}`,
      gamesPlayed: Math.round(cum[0]),
      setsWon: Math.round(cum[1]),
      setsLost: Math.round(cum[2]),
      setsRatio: cum[3],
      pointsFor: Math.round(cum[4]),
      pointsAgainst: Math.round(cum[5]),
      pointsRatio: cum[6],
      ethics: Math.round(cum[7]),
      rankingPoints: Math.round(cum[8]),
      totalPoints: Math.round(cum[9]),
    };

    if (prevSlice) {
      row.lastTournament = {
        setsWon: Math.round(prevSlice[0]),
        setsLost: Math.round(prevSlice[1]),
        pointsFor: Math.round(prevSlice[2]),
        pointsAgainst: Math.round(prevSlice[3]),
        ethics: Math.round(prevSlice[4]),
        rankingPoints: Math.round(prevSlice[5]),
      };
    }

    rows.push(row);
  }

  rows.sort((a, b) => a.rank - b.rank);
  if (rows.length === 0) {
    warnings.push('Aucune ligne de classement détectée. Vérifiez le format du PDF.');
  }

  const standings: DivisionStandings = {
    divisionId: norm.id,
    divisionName: norm.name,
    tournamentNumber,
    label,
    updatedAt: new Date().toISOString(),
    sourceFile: fileName,
    rows,
  };

  return {
    type: 'standings',
    fileName,
    warnings,
    standings,
  };
}

interface TextChunk {
  text: string;
  x: number;
  endX: number;
  y: number;
}

const SEED_PREFIX = /^([1-4])\s*(?:er|re|e)?\s*:\s*/i;

function matchSectionTeamName(name: string, teams: SectionTeamStanding[]): string {
  const normalize = (s: string) => normalizeKey(s.replace(/-/g, ' '));
  const key = normalize(name);
  if (!key) return name;
  const exact = teams.find((t) => normalize(t.teamName) === key);
  if (exact) return exact.teamName;
  const contained = teams.filter((t) => {
    const tk = normalize(t.teamName);
    return tk.includes(key) || key.includes(tk);
  });
  if (contained.length === 1) return contained[0].teamName;
  const tokens = new Set(key.split(' ').filter((w) => w.length > 2));
  let best: { name: string; score: number } | undefined;
  let tie = false;
  for (const t of teams) {
    const score = normalize(t.teamName)
      .split(' ')
      .filter((w) => tokens.has(w)).length;
    if (score === 0) continue;
    if (!best || score > best.score) {
      best = { name: t.teamName, score };
      tie = false;
    } else if (score === best.score) {
      tie = true;
    }
  }
  return best && !tie ? best.name : name;
}

/**
 * Finals boxes come in several layouts: "1er : Team" / "2e : Team" labels, a bare "1e:" label
 * followed by the name, or no seed label at all. Each box is a team name on top, a row of set
 * scores, a "1er set 2e set 3e set" label row, another row of scores and the second team name.
 */
function parseSectionFinals(
  items: PdfTextItem[],
  sectionName: string,
  sectionTeams: SectionTeamStanding[]
): FinalMatchResult[] {
  const rows = groupItemsIntoRows(items, 4);
  const labelRowYs = rows.filter((r) => /\bset\b/i.test(r.text)).map((r) => r.y);
  const isLabelRow = (y: number) => labelRowYs.some((ly) => Math.abs(ly - y) <= 4);

  const chunks: TextChunk[] = [];
  for (const r of rows) {
    const sorted = [...r.items].sort((a, b) => a.x - b.x);
    let current: TextChunk | undefined;
    for (const it of sorted) {
      if (current && it.x - current.endX < 30) {
        current.text = `${current.text} ${it.str}`;
        current.endX = it.x + it.width;
      } else {
        if (current) chunks.push(current);
        current = { text: it.str, x: it.x, endX: it.x + it.width, y: r.y };
      }
    }
    if (current) chunks.push(current);
  }

  const nameChunks = chunks
    .map((c) => ({ ...c, text: c.text.replace(/\s+/g, ' ').trim() }))
    .filter((c) => /[A-Za-zÀ-ÿ]{3,}/.test(c.text) && !/\bset\b/i.test(c.text) && !isLabelRow(c.y))
    .sort((a, b) => a.y - b.y || a.x - b.x);

  const used = new Set<TextChunk>();
  const boxes: { top: TextChunk; bottom: TextChunk }[] = [];
  for (const top of nameChunks) {
    if (used.has(top)) continue;
    const bottom = nameChunks
      .filter((c) => !used.has(c) && c !== top && c.y - top.y > 20 && c.y - top.y < 90 && Math.abs(c.x - top.x) < 40)
      .sort((a, b) => a.y - b.y)[0];
    if (!bottom) continue;
    used.add(top);
    used.add(bottom);
    boxes.push({ top, bottom });
  }
  boxes.sort((a, b) => a.top.y - b.top.y || a.top.x - b.top.x);

  const scoreItems = items.filter((it) => /^\d+$/.test(it.str) && !isLabelRow(it.y));

  const finals: FinalMatchResult[] = boxes.map((box, idx) => {
    const { top, bottom } = box;
    const minX = Math.min(top.x, bottom.x) - 15;
    const nextBox = boxes
      .filter((b) => b !== box && Math.abs(b.top.y - top.y) < 20 && b.top.x > top.x)
      .sort((a, b) => a.top.x - b.top.x)[0];
    const maxX = nextBox ? Math.min(nextBox.top.x, nextBox.bottom.x) - 10 : minX + 230;
    const midY = (top.y + bottom.y) / 2;
    const inBox = scoreItems.filter((it) => it.x >= minX && it.x <= maxX && it.y > top.y + 3 && it.y < bottom.y - 3);
    const topScores = inBox.filter((it) => it.y < midY).sort((a, b) => a.x - b.x);
    const bottomScores = inBox.filter((it) => it.y > midY).sort((a, b) => a.x - b.x);

    const sets: SetScore[] = [];
    for (const ts of topScores) {
      const bs = bottomScores.find((b) => Math.abs(b.x - ts.x) <= 18);
      if (bs) sets.push({ a: Number(ts.str), b: Number(bs.str) });
    }
    let setsA = 0;
    let setsB = 0;
    for (const s of sets) {
      if (s.a > s.b) setsA++;
      else if (s.b > s.a) setsB++;
    }

    const topSeed = top.text.match(SEED_PREFIX)?.[1];
    const bottomSeed = bottom.text.match(SEED_PREFIX)?.[1];
    const isThirdPlace =
      topSeed || bottomSeed ? Number(topSeed ?? bottomSeed) >= 3 : idx % 2 === 1;
    const teamAName = top.text.replace(SEED_PREFIX, '').trim();
    const teamBName = bottom.text.replace(SEED_PREFIX, '').trim();

    return {
      id: `${sectionName}-final-${isThirdPlace ? '3-4' : '1-2'}${idx >= 2 ? `-${idx}` : ''}`,
      label: isThirdPlace ? 'Finale 3e–4e place' : 'Finale 1re–2e place',
      teamASeedLabel: isThirdPlace ? '3e' : '1er',
      teamBSeedLabel: isThirdPlace ? '4e' : '2e',
      teamAName: matchSectionTeamName(teamAName, sectionTeams),
      teamBName: matchSectionTeamName(teamBName, sectionTeams),
      sets,
      winnerSide: setsA > setsB ? 'A' : setsB > setsA ? 'B' : undefined,
    };
  });

  // Every team plays exactly one final: a single unrecognised name (nickname, typo) must be
  // the only team not referenced yet.
  const known = new Set(sectionTeams.map((t) => t.teamName));
  const referenced = new Set(finals.flatMap((f) => [f.teamAName, f.teamBName]).filter((n) => known.has(n)));
  const unused = sectionTeams.filter((t) => !referenced.has(t.teamName));
  const unresolved = finals.flatMap((f) =>
    (['teamAName', 'teamBName'] as const).filter((k) => !known.has(f[k])).map((k) => ({ f, k }))
  );
  if (unresolved.length === 1 && unused.length === 1) {
    unresolved[0].f[unresolved[0].k] = unused[0].teamName;
  }
  return finals;
}

function parseResultsPdf(pages: PdfPageData[], fileName: string): ParsedPdfPayload {
  const warnings: string[] = [];
  let divisionName = '';
  let divisionId = '';
  let dateLabel = '';
  let isoDate = '';
  let venueName = '';
  const sections: TournamentSectionResult[] = [];

  for (const page of pages) {
    const rows = groupItemsIntoRows(page.items, 4);
    let pageVenue = '';

    // Extract metadata
    for (const r of rows) {
      if (r.y > 205) break;
      if (/Cat[ée]gorie\s*:/i.test(r.text)) {
        const val = r.text.replace(/^.*Cat[ée]gorie\s*:\s*/i, '').trim();
        if (val && !divisionName) {
          const norm = normalizeDivisionTitle(val);
          divisionName = norm.name;
          divisionId = norm.id;
        }
      } else if (/Date\s*:/i.test(r.text)) {
        const val = r.text.replace(/^.*Date\s*:\s*/i, '').trim();
        if (val && !dateLabel) {
          dateLabel = val;
          isoDate = parseFrenchDate(val);
        }
      } else if (/Lieu\s*:/i.test(r.text)) {
        const val = r.text.replace(/^.*Lieu\s*:\s*/i, '').trim();
        if (val && !pageVenue) pageVenue = val;
        if (val && !venueName) {
          venueName = val;
        }
      }
    }

    const secItem = page.items.find((it) => /^Section\s*:\s*([A-Z0-9]+)/i.test(it.str));
    const sectionName =
      secItem?.str.match(/^Section\s*:\s*([A-Z0-9]+)/i)?.[1].toUpperCase() ||
      String.fromCharCode(65 + sections.length);

    // Find table header row (contains "Équipes", "SG", "SP", "PP", "PC", "Rang")
    const sgHeader = page.items.find((it) => /^SG$/i.test(it.str));
    const spHeader = page.items.find((it) => /^SP$/i.test(it.str));
    const ppHeader = page.items.find((it) => /^PP$/i.test(it.str));
    const pcHeader = page.items.find((it) => /^PC$/i.test(it.str));
    const ratioHeader = page.items.find((it) => /^PP\/PC$/i.test(it.str));
    const ethHeader = page.items.find((it) => /^[ÉE]thique$/i.test(it.str));
    const rangHeader = page.items.find((it) => /^Rang$/i.test(it.str));

    if (!sgHeader || !rangHeader) {
      warnings.push(`Section ${sectionName} (page ${page.pageNumber}) : en-tête du tableau introuvable.`);
      continue;
    }

    const headerY = sgHeader.y;
    const headerRowItems = page.items.filter((it) => Math.abs(it.y - headerY) <= 5);

    // Matrix column headers: integers 1..6 located left of SG
    const slotHeaders = headerRowItems
      .filter((it) => it.x < sgHeader.x - 10 && /^[1-6]$/.test(it.str))
      .map((it) => ({ slot: Number(it.str), cx: it.x + it.width / 2 }))
      .sort((a, b) => a.slot - b.slot);

    const colSpacing =
      slotHeaders.length >= 2 ? slotHeaders[1].cx - slotHeaders[0].cx : 47.5;
    const matrixStartX = slotHeaders.length > 0 ? slotHeaders[0].cx - colSpacing / 2 : 210;

    // Find bottom boundary of matrix (where "1er :" or "3e :" or "6.2" begins)
    const finalsTopLabel = page.items.find(
      (it) => it.y > headerY + 40 && /^(1er|3e)\s*:/i.test(it.str)
    );
    const rulesLabel = page.items.find((it) => it.y > headerY + 40 && /^6\.2\b/.test(it.str));
    const matrixBottomY = finalsTopLabel ? finalsTopLabel.y - 8 : rulesLabel ? rulesLabel.y - 10 : page.height;

    const matrixItems = page.items.filter(
      (it) => it.y > headerY + 5 && it.y < matrixBottomY
    );

    // Identify team rows by slot numbers on the far left (x ≈ 42 portrait, ≈ 75 landscape)
    const slotCandidates = matrixItems
      .filter((it) => it.x < matrixStartX - 20 && /^[1-6]$/.test(it.str))
      .sort((a, b) => a.y - b.y);
    // Stop at the first large vertical gap: anything below belongs to the finals boxes
    const gapIdx = slotCandidates.findIndex((it, idx) => idx > 0 && it.y - slotCandidates[idx - 1].y > 45);
    const slotRowItems = gapIdx > 0 ? slotCandidates.slice(0, gapIdx) : slotCandidates;

    const findNearX = (rowItems: PdfTextItem[], targetX: number, tol = 22): string => {
      let best: { str: string; dist: number } | undefined;
      for (const it of rowItems) {
        const cx = it.x + it.width / 2;
        const dist = Math.abs(cx - targetX);
        if (dist <= tol && (!best || dist < best.dist)) {
          best = { str: it.str, dist };
        }
      }
      return best?.str ?? '';
    };

    const sgX = sgHeader.x + sgHeader.width / 2;
    const spX = (spHeader?.x ?? sgHeader.x + 46) + (spHeader?.width ?? 10) / 2;
    const ppX = (ppHeader?.x ?? sgHeader.x + 92) + (ppHeader?.width ?? 10) / 2;
    const pcX = (pcHeader?.x ?? sgHeader.x + 138) + (pcHeader?.width ?? 10) / 2;
    const ratioX = (ratioHeader?.x ?? sgHeader.x + 184) + (ratioHeader?.width ?? 24) / 2;
    const ethX = (ethHeader?.x ?? sgHeader.x + 230) + (ethHeader?.width ?? 30) / 2;
    const rangX = rangHeader.x + rangHeader.width / 2;

    // SG/SP are sometimes swapped, so the stats block starts at whichever comes first
    const statsStartX = Math.min(sgHeader.x, spHeader?.x ?? Infinity);
    const sectionTeams: SectionTeamStanding[] = [];
    const teamRowYs = new Map<number, number>();

    for (const sItem of slotRowItems) {
      const slot = Number(sItem.str);
      const y = sItem.y;
      teamRowYs.set(slot, y);

      const sameRow = matrixItems.filter((it) => Math.abs(it.y - y) <= 4);
      const nameParts = sameRow
        .filter((it) => it.x > sItem.x + 10 && it.x < matrixStartX - 5)
        .sort((a, b) => a.x - b.x);
      const teamName = nameParts.map((i) => i.str).join(' ').trim();

      const statsItems = sameRow.filter((it) => it.x >= statsStartX - 15);
      sectionTeams.push({
        slot,
        teamName: teamName || `Équipe ${slot}`,
        setsWon: Math.round(parseFrenchNumber(findNearX(statsItems, sgX))),
        setsLost: Math.round(parseFrenchNumber(findNearX(statsItems, spX))),
        pointsFor: Math.round(parseFrenchNumber(findNearX(statsItems, ppX))),
        pointsAgainst: Math.round(parseFrenchNumber(findNearX(statsItems, pcX))),
        pointsRatio: parseFrenchNumber(findNearX(statsItems, ratioX)),
        ethics: Math.round(parseFrenchNumber(findNearX(statsItems, ethX))),
        rank: Math.round(parseFrenchNumber(findNearX(statsItems, rangX))),
      });
    }

    // Extract round-robin matches from upper triangle (slot i < slot j)
    const matches: MatchResult[] = [];

    const scoreItems = matrixItems.filter(
      (it) => /^\d+$/.test(it.str) && it.x + it.width / 2 >= matrixStartX && it.x < statsStartX - 15
    );
    // Usual layout: set 1 ~5px above the team row, set 2 ~5px below. Some sheets print set 1
    // on the team row itself and set 2 ~10px below.
    const setsOnTeamRow = [...teamRowYs.values()].some((y) =>
      scoreItems.some((it) => Math.abs(it.y - y) <= 2.5)
    );
    const [set1Min, set1Max] = setsOnTeamRow ? [-2.5, 2.5] : [-12, -2.5];

    // Each cell holds two scores side by side. Cells are not always centred on their column
    // header, so find the horizontal offset that puts the most score pairs inside cells.
    const halfCol = colSpacing / 2;
    const cellCx = (it: PdfTextItem) => it.x + it.width / 2;
    const rowYs = [...new Set(scoreItems.map((it) => Math.round(it.y)))];
    let cellOffset = 0;
    let bestFit = -1;
    for (let off = -Math.floor(halfCol); off <= Math.floor(halfCol); off++) {
      let fit = 0;
      for (const ry of rowYs) {
        const rowItems = scoreItems.filter((it) => Math.round(it.y) === ry);
        for (const h of slotHeaders) {
          const n = rowItems.filter((it) => Math.abs(cellCx(it) - (h.cx + off)) < halfCol).length;
          if (n === 2) fit++;
        }
      }
      if (fit > bestFit || (fit === bestFit && Math.abs(off) < Math.abs(cellOffset))) {
        bestFit = fit;
        cellOffset = off;
      }
    }

    const cellsBySlot = (rowScores: PdfTextItem[]): Map<number, SetScore> => {
      const cells = new Map<number, SetScore>();
      for (const h of slotHeaders) {
        const center = h.cx + cellOffset;
        const inCell = rowScores
          .filter((it) => Math.abs(cellCx(it) - center) < halfCol)
          .sort((a, b) => a.x - b.x);
        if (inCell.length >= 2) {
          cells.set(h.slot, { a: Number(inCell[0].str), b: Number(inCell[1].str) });
        } else if (inCell.length === 1) {
          // A blank score next to a filled one is a 0 (typically a forfeit)
          const value = Number(inCell[0].str);
          cells.set(h.slot, cellCx(inCell[0]) < center ? { a: value, b: 0 } : { a: 0, b: value });
        }
      }
      return cells;
    };
    for (let i = 0; i < sectionTeams.length; i++) {
      const teamA = sectionTeams[i];
      const yA = teamRowYs.get(teamA.slot);
      if (yA === undefined) continue;

      // Pick the closest score line on each side: on tight layouts the next team's set 1
      // line can sit within reach of this team's set 2 line.
      const closestLine = (min: number, max: number) =>
        rowYs
          .filter((ry) => ry - yA >= min && ry - yA <= max)
          .sort((a, b) => Math.abs(a - yA) - Math.abs(b - yA))[0];
      const lineItems = (ry: number | undefined) =>
        ry === undefined ? [] : scoreItems.filter((it) => Math.round(it.y) === ry);
      const set1Cells = cellsBySlot(lineItems(closestLine(set1Min, set1Max)));
      const set2Cells = cellsBySlot(lineItems(closestLine(2.6, 13)));

      for (let j = i + 1; j < sectionTeams.length; j++) {
        const teamB = sectionTeams[j];
        const sets = [set1Cells.get(teamB.slot), set2Cells.get(teamB.slot)].filter(
          (s): s is SetScore => s !== undefined
        );

        if (sets.length > 0) {
          matches.push({
            id: `${sectionName}-m-${teamA.slot}-${teamB.slot}`,
            teamASlot: teamA.slot,
            teamBSlot: teamB.slot,
            teamAName: teamA.teamName,
            teamBName: teamB.teamName,
            sets,
          });
        }
      }
    }
    // Some sheets have the SG/SP header labels inverted; trust the match grid in that case
    const setTotals = sectionTeams.map((t) => {
      let won = 0;
      let lost = 0;
      for (const m of matches) {
        for (const s of m.sets) {
          if (m.teamASlot === t.slot) s.a > s.b ? won++ : lost++;
          else if (m.teamBSlot === t.slot) s.b > s.a ? won++ : lost++;
        }
      }
      return { won, lost };
    });
    const labelsSwapped =
      matches.length > 0 &&
      sectionTeams.some((t) => t.setsWon !== t.setsLost) &&
      sectionTeams.every(
        (t, idx) => t.setsWon === setTotals[idx].lost && t.setsLost === setTotals[idx].won
      );
    if (labelsSwapped) {
      for (const t of sectionTeams) [t.setsWon, t.setsLost] = [t.setsLost, t.setsWon];
      warnings.push(`Section ${sectionName} : colonnes SG/SP inversées dans le PDF, corrigées.`);
    }
    const lastTeamY = teamRowYs.size > 0 ? Math.max(...teamRowYs.values()) : headerY;
    const finals = parseSectionFinals(
      page.items.filter(
        (it) => it.y > lastTeamY + 14 && it.y < (rulesLabel ? rulesLabel.y - 4 : page.height)
      ),
      sectionName,
      sectionTeams
    );
    sections.push({
      sectionName,
      ...(pageVenue ? { venueName: pageVenue } : {}),
      teams: sectionTeams,
      matches,
      finals,
    });
  }

  if (!divisionId) {
    const norm = normalizeDivisionTitle(fileName.replace(/\.pdf$/i, ''));
    divisionId = norm.id;
    divisionName = norm.name;
    warnings.push('Catégorie non trouvée dans le texte, déduite du nom de fichier.');
  }

  sections.sort((a, b) => a.sectionName.localeCompare(b.sectionName, 'fr'));

  const tournament: TournamentResult = {
    id: `${divisionId}__${isoDate || slugify(dateLabel || fileName)}`,
    divisionId,
    divisionName,
    date: isoDate,
    dateLabel: dateLabel || 'Date à préciser',
    venueName: venueName || 'Lieu à préciser',
    sections,
    importedAt: new Date().toISOString(),
    sourceFile: fileName,
  };

  return {
    type: 'results',
    fileName,
    warnings,
    tournament,
  };
}

const SEED_RE = /^([A-H])(\d{1,2})$/;
/** "1er B", "2e B": a rank in a section, for the placement games after the round robin. */
const RANK_SIDE_RE = /^(\d)\s*(?:er|re|e|[eè]me|i[eè]me)\s*([A-H])$/i;
/** A court shared with another division is labeled with its code ("BFD3", "BMD4"). */
const DIVISION_CODE_RE = /^(?:AT?|B|C|J)[FM]\s*D\d(?:\s*-?\s*N\d)?$/i;
const GAME_TIME_RE = /^(\d{1,2})\s*h\s*(\d{2})$/i;
const COURT_RE = /^(?:terrain|plateau|gymnase)\s*\d+$/i;
const TOURNAMENT_LINE_RE = /^(\d{1,2})\s*(?:er|re|e|[eè]me|i[eè]me)?\s+tournoi\b\s*[-–—:]?\s*(.*)$/i;
const DIVISION_TITLE_RE = /\b(?:atome|benjamin|cadet|juv[ée]nile)\b/i;

/** Joins the pieces of a time ("9 h", "00") or of a section rank ("1er", "B") split in several items. */
function mergeSplitTokens(items: PdfTextItem[]): PdfTextItem[] {
  const out: PdfTextItem[] = [];
  for (const it of items) {
    const prev = out[out.length - 1];
    const joined = prev ? `${prev.str} ${it.str}` : '';
    if (
      prev &&
      ((/^\d{1,2}\s*h$/i.test(prev.str) && /^\d{2}$/.test(it.str)) ||
        (/^\d\s*(?:er|re|e|[eè]me|i[eè]me)$/i.test(prev.str) && /^[A-H]$/.test(it.str)))
    ) {
      out[out.length - 1] = { ...prev, str: joined, width: it.x + it.width - prev.x };
      continue;
    }
    out.push(it);
  }
  return out;
}

/** "A2" → "A2"; "2e B" → "2e B" (normalized); anything else → undefined. */
function gameSide(raw: string): { label: string; section: string; placement: boolean } | undefined {
  const str = raw.replace(/\s+/g, ' ').trim();
  const seed = str.match(SEED_RE);
  if (seed) return { label: `${seed[1]}${Number(seed[2])}`, section: seed[1], placement: false };
  const rank = str.match(RANK_SIDE_RE);
  if (rank) {
    const n = Number(rank[1]);
    return { label: `${n}${n === 1 ? 'er' : 'e'} ${rank[2]}`, section: rank[2], placement: true };
  }
  return undefined;
}

/** Game numbers listed in a note: "Les parties #103 à 105, 107 et 110 à 115 sont…". */
function noteGameNumbers(note: string): number[] {
  const listed = note.match(/\bparties?\b(.*)$/i)?.[1].split(/\s(?:sont|est)\s/i)[0] ?? '';
  const numbers: number[] = [];
  for (const m of listed.matchAll(/(\d{1,3})(?:\s*(?:à|a|au|-)\s*#?\s*(\d{1,3}))?/gi)) {
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    for (let n = from; n <= to && n - from < 60; n++) numbers.push(n);
  }
  return numbers;
}

interface ParsedSchedulePage {
  title?: string;
  date?: string;
  dateLabel?: string;
  tournamentNumber?: number;
  venueName?: string;
  sections: ScheduleSection[];
  games: ScheduledGame[];
  notes: string[];
}

/**
 * One page of an RSEQ tournament schedule: the division, the date and "4e tournoi - <host school>"
 * at the top, the teams of each section with their seed ("A1 C. St-Bernard"), then a grid of games
 * ("55 | 9 h 00 | A2 vs A5") under a "# match | Terrain 1" header, then notes.
 */
function parseSchedulePage(page: PdfPageData): ParsedSchedulePage | undefined {
  const rows = groupItemsIntoRows(page.items, 4);
  const result: ParsedSchedulePage = { sections: [], games: [], notes: [] };
  const headerIndex = rows.findIndex((r) => r.items.some((it) => /^#\s*match/i.test(it.str) || COURT_RE.test(it.str)));
  if (headerIndex < 0) return undefined;

  let teamsStart = 0;
  for (let i = 0; i < headerIndex; i++) {
    const text = rows[i].text.replace(/\s+/g, ' ').trim();
    if (!result.title && DIVISION_TITLE_RE.test(text) && !SEED_RE.test(rows[i].items[0]?.str ?? '')) {
      result.title = text;
      teamsStart = i + 1;
      continue;
    }
    if (!result.date && FRENCH_DATE_INLINE_REGEX.test(text)) {
      const label = text.match(FRENCH_DATE_INLINE_REGEX)?.[1] ?? text;
      result.date = parseFrenchDate(label);
      result.dateLabel = label.replace(/^(\d{1,2})\s*er\b/i, '$1er');
      teamsStart = i + 1;
      continue;
    }
    const tournament = text.match(TOURNAMENT_LINE_RE);
    if (tournament && result.tournamentNumber === undefined) {
      result.tournamentNumber = Number(tournament[1]);
      result.venueName = tournament[2].trim() || undefined;
      teamsStart = i + 1;
    }
  }

  // Teams: "A1 | C. St-Bernard | B1 | C. Mont Notre-Dame" (one or two sections side by side). The
  // name can sit a few points lower than its seed, so names are paired with the seed on their left.
  const teamItems = rows
    .slice(teamsStart, headerIndex)
    .flatMap((r) => r.items)
    .map((it) => ({ ...it, str: it.str.replace(/\s+/g, ' ').trim() }))
    .filter((it) => it.str && !DIVISION_CODE_RE.test(it.str) && !/^section\s+[A-H]$/i.test(it.str));
  const seeds: { seed: string; x: number; y: number; parts: PdfTextItem[] }[] = [];
  const names: PdfTextItem[] = [];
  for (const it of teamItems) {
    const seed = it.str.match(SEED_RE) ?? it.str.match(/^([A-H])(\d{1,2})\s+(.+)$/);
    if (!seed) {
      names.push(it);
      continue;
    }
    seeds.push({
      seed: `${seed[1]}${Number(seed[2])}`,
      x: it.x,
      y: it.y,
      parts: seed[3] ? [{ ...it, str: seed[3] }] : [],
    });
  }
  for (const it of names) {
    let owner: (typeof seeds)[number] | undefined;
    for (const s of seeds) {
      if (s.x >= it.x || Math.abs(s.y - it.y) > 9) continue;
      if (!owner || s.x > owner.x + 5 || (Math.abs(s.x - owner.x) <= 5 && Math.abs(s.y - it.y) < Math.abs(owner.y - it.y))) {
        owner = s;
      }
    }
    owner?.parts.push(it);
  }
  const sections = new Map<string, ScheduleTeam[]>();
  for (const s of seeds) {
    const teamName = s.parts
      .sort((a, b) => a.y - b.y || a.x - b.x)
      .map((p) => p.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!teamName) continue;
    const list = sections.get(s.seed[0]) ?? [];
    if (!list.some((t) => t.seed === s.seed)) list.push({ seed: s.seed, teamName });
    sections.set(s.seed[0], list);
  }
  result.sections = [...sections.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, teams]) => ({
      name,
      teams: teams.sort((a, b) => Number(a.seed.slice(1)) - Number(b.seed.slice(1))),
    }));

  // Courts: the "Terrain N" titles of the game columns
  const courts = rows[headerIndex].items
    .filter((it) => COURT_RE.test(it.str.trim()))
    .map((it) => ({ label: it.str.replace(/\s+/g, ' ').trim(), center: it.x + it.width / 2 }));

  // Notes: "2 sets seulement pour les parties #55 à 70", "Les parties #71 et 72 sont des parties 2 de 3"
  const twoSets = new Set<number>();
  const listedBestOfThree = new Set<number>();
  let mentionsBestOfThree = false;
  for (const row of rows.slice(headerIndex + 1)) {
    const items = mergeSplitTokens(
      row.items.filter((it) => !DIVISION_CODE_RE.test(it.str.trim())).sort((a, b) => a.x - b.x)
    );
    let found = false;
    for (let i = 0; i < items.length; i++) {
      const time = items[i].str.trim().match(GAME_TIME_RE);
      if (!time) continue;
      const a = items[i + 1] && gameSide(items[i + 1].str);
      const vs = items[i + 2] && /^vs\.?$/i.test(items[i + 2].str.trim());
      const b = items[i + 3] && gameSide(items[i + 3].str);
      if (!a || !vs || !b || a.section !== b.section) continue;
      const numberItem = i > 0 && /^\d{1,3}$/.test(items[i - 1].str.trim()) ? items[i - 1] : undefined;
      const first = numberItem ?? items[i];
      const last = items[i + 3];
      const center = (first.x + last.x + last.width) / 2;
      const court = courts.length
        ? courts.reduce((best, c) => (Math.abs(c.center - center) < Math.abs(best.center - center) ? c : best))
        : undefined;
      result.games.push({
        number: numberItem ? Number(numberItem.str) : undefined,
        time: `${time[1].padStart(2, '0')}:${time[2]}`,
        court: court?.label,
        section: a.section,
        sideA: a.label,
        sideB: b.label,
        placement: a.placement || b.placement || undefined,
      });
      found = true;
      i += 3;
    }
    if (found) continue;
    const text = row.text.replace(/\s+/g, ' ').trim();
    if (/[a-zà-ÿ]{3}/i.test(text) && !/^(?:vs\.?\s*)+$/i.test(text)) {
      if (!result.notes.includes(text)) result.notes.push(text);
      if (/\b2\s*(?:de|sur)\s*3\b/i.test(text)) {
        mentionsBestOfThree = true;
        for (const n of noteGameNumbers(text)) listedBestOfThree.add(n);
      } else if (/\b2\s+sets?\b/i.test(text)) {
        for (const n of noteGameNumbers(text)) twoSets.add(n);
      }
    }
  }
  // The notes sometimes have typos in the game numbers, but the placement games are the ones
  // played 2 of 3 whenever the page mentions it.
  for (const g of result.games) {
    const listed = g.number !== undefined && listedBestOfThree.has(g.number) && !twoSets.has(g.number);
    if (listed || (g.placement && mentionsBestOfThree)) g.bestOfThree = true;
  }
  return result;
}

/**
 * Tournament schedule ("Horaire" PDF): one page per host school, with the teams of its sections
 * and its games. Pages without text (maps, images) are skipped.
 */
function parseSchedulePdf(pages: PdfPageData[], fileName: string): ParsedPdfPayload {
  const warnings: string[] = [];
  const parsed = pages
    .map((p) => ({ page: p.pageNumber, data: parseSchedulePage(p) }))
    .filter((p): p is { page: number; data: ParsedSchedulePage } => !!p.data && p.data.games.length + p.data.sections.length > 0);

  const head = parsed.find((p) => p.data.title)?.data;
  const norm = normalizeDivisionTitle(head?.title || fileName.replace(/\.pdf$/i, ''));
  if (!head?.title) warnings.push('Catégorie non trouvée dans le texte, déduite du nom de fichier.');
  const dated = parsed.find((p) => p.data.date)?.data;
  const date = dated?.date ?? '';
  if (!date) warnings.push('Date du tournoi introuvable dans le PDF.');
  const numbered = parsed.find((p) => p.data.tournamentNumber !== undefined)?.data;

  for (const p of parsed) {
    if (p.data.title && normalizeDivisionTitle(p.data.title).id !== norm.id) {
      warnings.push(`Page ${p.page} : catégorie « ${p.data.title} » différente de ${norm.name}.`);
    }
    if (p.data.date && date && p.data.date !== date) {
      warnings.push(`Page ${p.page} : date ${p.data.dateLabel} différente du ${dated?.dateLabel}.`);
    }
  }

  const venues: ScheduleVenue[] = [];
  for (const { page, data } of parsed) {
    const venueName = data.venueName || 'Lieu à préciser';
    let venue = venues.find((v) => normalizeKey(v.venueName) === normalizeKey(venueName));
    if (!venue) {
      venue = { venueName, sections: [], games: [], notes: [] };
      venues.push(venue);
    }
    for (const section of data.sections) {
      const existing = venue.sections.find((s) => s.name === section.name);
      if (existing) {
        for (const t of section.teams) if (!existing.teams.some((e) => e.seed === t.seed)) existing.teams.push(t);
      } else {
        venue.sections.push(section);
      }
    }
    venue.games.push(...data.games);
    for (const note of data.notes) if (!venue.notes.includes(note)) venue.notes.push(note);

    const seeds = new Set(data.sections.flatMap((s) => s.teams.map((t) => t.seed)));
    const unknown = [
      ...new Set(
        data.games.flatMap((g) => [g.sideA, g.sideB]).filter((side) => SEED_RE.test(side) && !seeds.has(side))
      ),
    ];
    if (unknown.length > 0) {
      warnings.push(`Page ${page} : équipes ${unknown.join(', ')} absentes de la liste des sections.`);
    }
  }
  for (const venue of venues) {
    venue.sections.sort((a, b) => a.name.localeCompare(b.name));
    venue.games.sort((a, b) => a.time.localeCompare(b.time) || (a.number ?? 0) - (b.number ?? 0));
    const slots = new Map<string, number>();
    for (const g of venue.games) if (g.court) slots.set(`${g.court}|${g.time}`, (slots.get(`${g.court}|${g.time}`) ?? 0) + 1);
    const busy = [...new Set([...slots].filter(([, count]) => count > 1).map(([key]) => key.split('|')[0]))];
    if (busy.length > 0) {
      warnings.push(
        `${venue.venueName} : plusieurs matchs en même temps sur ${busy.join(', ')} (terrain probablement mal indiqué dans le PDF).`
      );
    }
  }
  const numbers = venues.flatMap((v) => v.games.map((g) => g.number)).filter((n): n is number => n !== undefined);
  const dupes = [...new Set(numbers.filter((n, i) => numbers.indexOf(n) !== i))];
  if (dupes.length > 0) {
    warnings.push(`Numéros de match en double : ${dupes.map((n) => `#${n}`).join(', ')}.`);
  }
  if (venues.every((v) => v.games.length === 0)) warnings.push('Aucun match trouvé dans le PDF.');

  const schedule: TournamentSchedule = {
    id: date ? `${norm.id}__${date}` : norm.id,
    divisionId: norm.id,
    divisionName: norm.name,
    date,
    dateLabel: dated?.dateLabel ?? '',
    tournamentNumber: numbered?.tournamentNumber,
    venues,
    importedAt: new Date().toISOString(),
    sourceFile: fileName,
  };
  return { type: 'schedule', fileName, warnings, schedule };
}

export async function parsePdfBuffer(
  buffer: Uint8Array,
  fileName: string,
  forcedType?: 'calendar' | 'standings' | 'results' | 'schedule'
): Promise<ParsedPdfPayload> {
  const pages = await extractPdfPages(buffer);
  const type = forcedType || detectPdfType(pages);

  if (type === 'calendar') return parseCalendarPdf(pages, fileName);
  if (type === 'standings') return parseStandingsPdf(pages, fileName);
  if (type === 'schedule') return parseSchedulePdf(pages, fileName);
  return parseResultsPdf(pages, fileName);
}
