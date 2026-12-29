import fs from 'node:fs/promises';
import path from 'node:path';
import { parsePdfBuffer } from './pdfParsers.js';
import { commitParsedPayload, ensureInitialized } from './store.js';

async function seed() {
  await ensureInitialized();
  const samplesDir = path.resolve(process.cwd(), 'samples');
  const files = [
    'calendar.pdf',
    'BFD3-Classement-apres-2e-tournoi.pdf',
    'Resultats-BFD3-12-dec.pdf',
  ];

  for (const fileName of files) {
    const fullPath = path.join(samplesDir, fileName);
    try {
      const buf = new Uint8Array(await fs.readFile(fullPath));
      const parsed = await parsePdfBuffer(buf, fileName);
      console.log(`\n[${parsed.type.toUpperCase()}] ${fileName}`);
      if (parsed.warnings.length > 0) {
        console.log('  Warnings:', parsed.warnings);
      }
      if (parsed.type === 'calendar') {
        console.log(`  Divisions parsed: ${parsed.divisions.length}`);
        for (const d of parsed.divisions) {
          console.log(
            `   - ${d.division.name} (${d.division.id}): ${d.teamNames.length} équipes, ${d.division.schedule.length} dates, ${Object.keys(d.division.initialSections).length} sections`
          );
        }
      } else if (parsed.type === 'standings') {
        console.log(
          `  Division: ${parsed.standings.divisionName} (${parsed.standings.label}) — ${parsed.standings.rows.length} équipes`
        );
        for (const r of parsed.standings.rows) {
          console.log(
            `   #${r.rank} ${r.teamName.padEnd(26)} PJ=${r.gamesPlayed} SG=${r.setsWon} SP=${r.setsLost} PP=${r.pointsFor} PC=${r.pointsAgainst} Tot=${r.totalPoints}`
          );
        }
      } else if (parsed.type === 'results') {
        const t = parsed.tournament;
        console.log(
          `  Division: ${t.divisionName} | Date: ${t.dateLabel} (${t.date}) | Lieu: ${t.venueName}`
        );
        for (const sec of t.sections) {
          console.log(
            `   Section ${sec.sectionName}: ${sec.teams.length} équipes, ${sec.matches.length} matchs prélim, ${sec.finals.length} finales`
          );
          for (const st of sec.teams) {
            console.log(
              `     [${st.slot}] ${st.teamName.padEnd(26)} SG=${st.setsWon} SP=${st.setsLost} PP=${st.pointsFor} PC=${st.pointsAgainst} PP/PC=${st.pointsRatio} Rang=${st.rank}`
            );
          }
          for (const f of sec.finals) {
            const scoreStr = f.sets.map((s) => `${s.a}-${s.b}`).join(', ');
            console.log(
              `     ${f.label}: ${f.teamAName} vs ${f.teamBName} [${scoreStr}] -> Vainqueur: ${f.winnerSide === 'A' ? f.teamAName : f.teamBName}`
            );
          }
        }
      }

      const res = await commitParsedPayload(parsed);
      console.log('  =>', res.summary);
    } catch (err) {
      console.error(`Failed processing ${fileName}:`, err);
    }
  }
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
