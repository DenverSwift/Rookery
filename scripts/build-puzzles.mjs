import fs from 'node:fs/promises';
import path from 'node:path';
import { Chess } from 'chess.js';

const ROOT = process.cwd();
const OUT_FILE = path.join(ROOT, 'public', 'data', 'puzzles-pack.json');
const OPENINGS_INDEX_FILE = path.join(ROOT, 'public', 'data', 'openings-index.json');

const HF_FILTER_BASE =
  'https://datasets-server.huggingface.co/filter?dataset=Lichess%2Fchess-puzzles&config=default&split=train';

const TARGET_BUCKETS = [
  { min: 800, max: 1050, target: 90, allowOneMove: true },
  { min: 1051, max: 1350, target: 120, allowOneMove: false },
  { min: 1351, max: 1650, target: 120, allowOneMove: false },
  { min: 1651, max: 1950, target: 100, allowOneMove: false },
  { min: 1951, max: 2350, target: 70, allowOneMove: false },
];

/**
 * Maps Lichess OpeningTag prefixes (underscore-delimited) to Rookery family IDs.
 */
const OPENING_TAG_TO_FAMILY = {
  Sicilian_Defense: 'sicilian-defense',
  French_Defense: 'french-defense',
  Italian_Game: 'italian-game',
  Ruy_Lopez: 'ruy-lopez',
  Queens_Gambit: 'queens-gambit',
  Queens_Gambit_Declined: 'queens-gambit',
  Queens_Gambit_Accepted: 'queens-gambit',
  Kings_Gambit: 'kings-gambit',
  Kings_Gambit_Accepted: 'kings-gambit',
  Kings_Gambit_Declined: 'kings-gambit',
  'Caro-Kann_Defense': 'caro-kann-defense',
  London_System: 'london-system',
  Kings_Indian_Defense: 'kings-indian-defense',
  Scotch_Game: 'scotch-game',
  Scandinavian_Defense: 'scandinavian-defense',
  Slav_Defense: 'slav-defense',
  'Semi-Slav_Defense': 'semi-slav-defense',
  Vienna_Game: 'vienna-game',
  Petrov_Defense: 'petrovs-defense',
  Petrovs_Defense: 'petrovs-defense',
  Russian_Game: 'petrovs-defense',
  English_Opening: 'english-opening',
  'Nimzo-Indian_Defense': 'nimzo-indian-defense',
  Grunfeld_Defense: 'grunfeld-defense',
  Pirc_Defense: 'pirc-defense',
  Philidor_Defense: 'philidor-defense',
  Four_Knights_Game: 'four-knights-game',
  Alekhine_Defense: 'alekhine-defense',
  Dutch_Defense: 'dutch-defense',
  Catalan_Opening: 'catalan-opening',
  Bishops_Opening: 'bishops-opening',
  Modern_Defense: 'modern-defense',
  Benoni_Defense: 'benoni-defense',
  Queens_Indian_Defense: 'queens-indian-defense',
  Bird_Opening: 'bird-opening',
  Queens_Pawn_Game: 'queens-pawn-game',
  Kings_Pawn_Game: 'kings-pawn-game',
  Reti_Opening: 'reti-opening',
  Trompowsky_Attack: 'trompowsky-attack',
  Nimzowitsch_Defense: 'nimzowitsch-defense',
  'Nimzo-Larsen_Attack': 'nimzo-larsen-attack',
  Hungarian_Opening: 'hungarian-opening',
  Polish_Opening: 'polish-opening',
  Kings_Indian_Attack: 'kings-indian-attack',
  Center_Game: 'center-game',
  Ponziani_Opening: 'ponziani-opening',
  Englund_Gambit: 'englund-gambit',
  Danish_Gambit: 'danish-gambit-accepted',
  Owen_Defense: 'owen-defense',
  Colle_System: 'colle-system',
  Torre_Attack: 'torre-attack',
  Benko_Gambit: 'benko-gambit',
  'Bogo-Indian_Defense': 'bogo-indian-defense',
  Tarrasch_Defense: 'tarrasch-defense',
  Indian_Defense: 'indian-defense',
  Zukertort_Opening: 'zukertort-opening',
};

const PRIORITY_FAMILIES = new Set([
  'sicilian-defense',
  'queens-gambit',
  'ruy-lopez',
  'french-defense',
  'italian-game',
  'kings-indian-defense',
  'caro-kann-defense',
  'london-system',
  'kings-gambit',
  'english-opening',
  'nimzo-indian-defense',
  'grunfeld-defense',
  'scotch-game',
  'slav-defense',
  'petrovs-defense',
  'four-knights-game',
  'scandinavian-defense',
  'vienna-game',
  'catalan-opening',
  'dutch-defense',
  'philidor-defense',
  'pirc-defense',
  'alekhine-defense',
  'bishops-opening',
]);

function mapThemeCategories(rawThemes = []) {
  const set = new Set();
  const raw = new Set(rawThemes);

  if (raw.has('opening') || raw.has('trappedPiece') || raw.has('hangingPiece')) {
    set.add('opening');
  }
  if (raw.has('advantage') && !raw.has('mate')) {
    set.add('positional');
  }
  if (raw.has('fork') || raw.has('doubleCheck')) {
    set.add('fork');
  }
  if (raw.has('pin') || raw.has('skewer') || raw.has('xRayAttack')) {
    set.add('pin');
  }
  if (raw.has('mate') || raw.has('mateIn1') || raw.has('mateIn2') || raw.has('mateIn3') || raw.has('backRankMate') || raw.has('smotheredMate')) {
    set.add('mate');
  }
  if (
    raw.has('sacrifice') ||
    raw.has('discoveredAttack') ||
    raw.has('deflection') ||
    raw.has('attraction') ||
    raw.has('clearance') ||
    raw.has('interference')
  ) {
    set.add('tactics');
  }

  if (set.size === 0) {
    set.add(raw.has('crushing') ? 'tactics' : 'positional');
  }

  return Array.from(set);
}

function resolveOpeningFamily(openingTags, familyNameById) {
  if (!Array.isArray(openingTags) || !openingTags.length) return null;
  for (const tag of openingTags) {
    const direct = OPENING_TAG_TO_FAMILY[tag];
    if (direct && familyNameById.has(direct)) {
      return { familyId: direct, familyName: familyNameById.get(direct) };
    }
  }
  // Prefix fallback (e.g. "Sicilian_Defense_Najdorf_Variation" -> "Sicilian_Defense")
  for (const tag of openingTags) {
    for (const [prefix, famId] of Object.entries(OPENING_TAG_TO_FAMILY)) {
      if (tag.startsWith(`${prefix}_`) && familyNameById.has(famId)) {
        return { familyId: famId, familyName: familyNameById.get(famId) };
      }
    }
  }
  return null;
}

function validateAndConvertRow(row, familyNameById, allowOneMove) {
  const moves = String(row.Moves || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  // moves[0] is opponent's blunder; moves[1], moves[3], moves[5]... are player moves.
  // Require even count >= 4 (2..4 player moves), or >= 2 for easy Rush warm-up bucket.
  const minHalfMoves = allowOneMove ? 2 : 4;
  if (moves.length < minHalfMoves || moves.length > 8 || moves.length % 2 !== 0) {
    return null;
  }

  const opening = resolveOpeningFamily(row.OpeningTags, familyNameById);
  if (!opening) return null;

  const setupFen = String(row.FEN || '');
  let chess;
  try {
    chess = new Chess(setupFen);
  } catch {
    return null;
  }

  // Validate full move chain legality
  let fenAfterBlunder = '';
  let side = 'white';

  for (let i = 0; i < moves.length; i++) {
    const uci = moves[i];
    if (uci.length < 4) return null;
    const m = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length >= 5 ? uci[4] : undefined,
    });
    if (!m) return null;
    if (i === 0) {
      fenAfterBlunder = chess.fen();
      side = chess.turn() === 'w' ? 'white' : 'black';
    }
  }

  const rawThemes = Array.isArray(row.Themes) ? row.Themes : [];
  const themes = mapThemeCategories(rawThemes);

  // Prefer true opening/early-middlegame puzzles (keep move count <= 22 in FEN fullmove number)
  const fullMoveNum = Number(setupFen.split(' ')[5] || 1);
  if (fullMoveNum > 22) return null;

  const solutionMoves = moves.slice(1);
  const firstPlayerSan = (() => {
    const c = new Chess(fenAfterBlunder);
    const u = solutionMoves[0];
    const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u.length >= 5 ? u[4] : undefined });
    return m?.san || u;
  })();

  return {
    id: `lichess-${row.PuzzleId}`,
    familyId: opening.familyId,
    familyName: opening.familyName,
    side,
    setupFen,
    blunderUci: moves[0],
    fen: fenAfterBlunder,
    solutionMoves,
    solutionUci: solutionMoves[0],
    solutionSan: firstPlayerSan,
    rating: Math.round(Number(row.Rating || 1400)),
    themes,
    isPositional: rawThemes.includes('advantage') && !rawThemes.includes('mate'),
    priority: PRIORITY_FAMILIES.has(opening.familyId),
    plays: Number(row.NbPlays || 0),
  };
}

async function fetchPage(whereClause, offset, length = 100) {
  const url = `${HF_FILTER_BASE}&where=${encodeURIComponent(whereClause)}&offset=${offset}&length=${length}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`HF API ${res.status} at offset ${offset}`);
  }
  const data = await res.json();
  return (data.rows || []).map((r) => r.row);
}

async function main() {
  const openingsIdx = JSON.parse(await fs.readFile(OPENINGS_INDEX_FILE, 'utf8'));
  const familyNameById = new Map(openingsIdx.families.map((f) => [f.id, f.name]));

  const seenIds = new Set();
  const familyCounts = new Map();
  const finalPuzzles = [];

  for (const bucket of TARGET_BUCKETS) {
    console.log(`Fetching bucket ${bucket.min}-${bucket.max} (target ${bucket.target})...`);
    const where = `"OpeningTags" IS NOT NULL AND "Popularity" >= 92 AND "NbPlays" >= 250 AND "RatingDeviation" <= 95 AND "Rating" >= ${bucket.min} AND "Rating" <= ${bucket.max}`;

    const collected = [];
    // Fetch up to 6 pages (600 raw rows) per rating bucket to ensure rich opening & theme variety
    for (let page = 0; page < 6 && collected.length < bucket.target * 2.5; page++) {
      const rows = await fetchPage(where, page * 100, 100);
      if (!rows.length) break;

      for (const row of rows) {
        if (seenIds.has(row.PuzzleId)) continue;
        const parsed = validateAndConvertRow(row, familyNameById, bucket.allowOneMove);
        if (!parsed) continue;
        seenIds.add(row.PuzzleId);
        collected.push(parsed);
      }
    }

    // Score & diversify: prioritize popular opening families, cap any single family to keep balance,
    // and ensure a healthy mix of positional ('advantage') + tactical multi-move puzzles!
    collected.sort((a, b) => {
      const pDiff = Number(b.priority) - Number(a.priority);
      if (pDiff !== 0) return pDiff;
      const multiDiff = Number(b.solutionMoves.length >= 3) - Number(a.solutionMoves.length >= 3);
      if (multiDiff !== 0) return multiDiff;
      return b.plays - a.plays;
    });

    const perBucketCapPerFamily = Math.max(8, Math.ceil(bucket.target / 10));
    const bucketFamCounts = new Map();
    let addedInBucket = 0;

    for (const p of collected) {
      if (addedInBucket >= bucket.target) break;
      const bCount = bucketFamCounts.get(p.familyId) || 0;
      const totalCount = familyCounts.get(p.familyId) || 0;
      if (bCount >= perBucketCapPerFamily || totalCount >= 48) continue;

      bucketFamCounts.set(p.familyId, bCount + 1);
      familyCounts.set(p.familyId, totalCount + 1);
      addedInBucket++;

      finalPuzzles.push({
        id: p.id,
        familyId: p.familyId,
        familyName: p.familyName,
        side: p.side,
        setupFen: p.setupFen,
        blunderUci: p.blunderUci,
        fen: p.fen,
        solutionMoves: p.solutionMoves,
        solutionUci: p.solutionUci,
        solutionSan: p.solutionSan,
        rating: p.rating,
        themes: p.themes,
      });
    }

    console.log(`  -> Collected ${addedInBucket} verified puzzles for ${bucket.min}-${bucket.max}`);
  }

  // Sort by rating ascending so adaptive matching & Puzzle Rush binary/window search are super clean
  finalPuzzles.sort((a, b) => a.rating - b.rating);

  const payload = {
    version: 1,
    source: 'Lichess CC0 Puzzle Database (verified via chess.js)',
    generatedAt: new Date().toISOString(),
    totalPuzzles: finalPuzzles.length,
    puzzles: finalPuzzles,
  };

  await fs.writeFile(OUT_FILE, JSON.stringify(payload), 'utf8');

  const stat = await fs.stat(OUT_FILE);
  const multiMoveCount = finalPuzzles.filter((p) => p.solutionMoves.length >= 3).length;
  const positionalCount = finalPuzzles.filter((p) => p.themes.includes('positional')).length;
  const uniqueOpenings = new Set(finalPuzzles.map((p) => p.familyId)).size;

  console.log('\n=== PUZZLE PACK BUILT ===');
  console.log(`Total puzzles:    ${finalPuzzles.length}`);
  console.log(`Multi-move (2+):  ${multiMoveCount}`);
  console.log(`Positional mix:   ${positionalCount}`);
  console.log(`Unique openings:  ${uniqueOpenings}`);
  console.log(`File size:        ${(stat.size / 1024).toFixed(1)} KB`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
