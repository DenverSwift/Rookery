import fs from 'node:fs/promises';
import path from 'node:path';
import { Chess } from 'chess.js';

const ROOT = process.cwd();
const OUT_DATA_DIR = path.join(ROOT, 'public', 'data');
const OUT_TREES_DIR = path.join(OUT_DATA_DIR, 'trees');
const TSV_FILES = ['a', 'b', 'c', 'd', 'e'];
const BASE_URL = 'https://raw.githubusercontent.com/lichess-org/chess-openings/master';

const FEATURED_META = {
  'italian-game': { popularity: 5, side: 'white', featured: true },
  'sicilian-defense': { popularity: 5, side: 'black', featured: true },
  'queens-gambit': { popularity: 5, side: 'white', featured: true },
  'ruy-lopez': { popularity: 5, side: 'white', featured: true },
  'french-defense': { popularity: 5, side: 'black', featured: true },
  'caro-kann-defense': { popularity: 5, side: 'black', featured: true },
  'kings-gambit': { popularity: 4, side: 'white', featured: true },
  'london-system': { popularity: 5, side: 'white', featured: true },
  'scandinavian-defense': { popularity: 4, side: 'black', featured: true },
  'kings-indian-defense': { popularity: 5, side: 'black', featured: true },
  'scotch-game': { popularity: 4, side: 'white', featured: true },
  'vienna-game': { popularity: 4, side: 'white', featured: true },
  'slav-defense': { popularity: 4, side: 'black', featured: true },
  'nimzo-indian-defense': { popularity: 4, side: 'black', featured: true },
  'english-opening': { popularity: 4, side: 'white', featured: true },
  'pirc-defense': { popularity: 3, side: 'black', featured: true },
  'alekhine-defense': { popularity: 3, side: 'black', featured: true },
  'petrovs-defense': { popularity: 4, side: 'black', featured: true },
  'grunfeld-defense': { popularity: 4, side: 'black', featured: true },
  'philidor-defense': { popularity: 3, side: 'black', featured: true },
  'catalan-opening': { popularity: 4, side: 'white', featured: true },
  'dutch-defense': { popularity: 3, side: 'black', featured: true },
  'bird-opening': { popularity: 3, side: 'white', featured: true },
  'four-knights-game': { popularity: 4, side: 'white', featured: true },
  'bishops-opening': { popularity: 3, side: 'white', featured: true },
  'modern-defense': { popularity: 3, side: 'black', featured: true },
  'benoni-defense': { popularity: 3, side: 'black', featured: true },
  'queens-indian-defense': { popularity: 3, side: 'black', featured: true },
};

const FAMILY_MERGES = [
  { prefix: "King's Gambit Accepted", family: "King's Gambit", varPrefix: 'Accepted' },
  { prefix: "King's Gambit Declined", family: "King's Gambit", varPrefix: 'Declined' },
  { prefix: "Queen's Gambit Accepted", family: "Queen's Gambit", varPrefix: 'Accepted' },
  { prefix: "Queen's Gambit Declined", family: "Queen's Gambit", varPrefix: 'Declined' },
  { prefix: 'Evans Gambit Accepted', family: 'Italian Game', varPrefix: 'Evans Gambit' },
  { prefix: 'Evans Gambit Declined', family: 'Italian Game', varPrefix: 'Evans Gambit' },
  { prefix: 'Smith-Morra Gambit Accepted', family: 'Sicilian Defense', varPrefix: 'Smith-Morra Gambit' },
  { prefix: 'Smith-Morra Gambit Declined', family: 'Sicilian Defense', varPrefix: 'Smith-Morra Gambit' },
  { prefix: "Queen's Pawn Game: London System", family: 'London System', varPrefix: 'Classical' },
  { prefix: "Queen's Pawn Game: Accelerated London System", family: 'London System', varPrefix: 'Accelerated London' },
  { prefix: 'London System, with Be2', family: 'London System', varPrefix: 'With Be2' },
  { prefix: 'Latvian Gambit Accepted', family: 'Latvian Gambit', varPrefix: 'Accepted' },
  { prefix: 'Latvian Gambit Declined', family: 'Latvian Gambit', varPrefix: 'Declined' },
  { prefix: 'Blackmar-Diemer Gambit Accepted', family: 'Blackmar-Diemer Gambit', varPrefix: 'Accepted' },
  { prefix: 'Blackmar-Diemer Gambit Declined', family: 'Blackmar-Diemer Gambit', varPrefix: 'Declined' },
  { prefix: 'Benko Gambit Accepted', family: 'Benko Gambit', varPrefix: 'Accepted' },
  { prefix: 'Benko Gambit Declined', family: 'Benko Gambit', varPrefix: 'Declined' },
  { prefix: 'Englund Gambit Accepted', family: 'Englund Gambit', varPrefix: 'Accepted' },
  { prefix: 'Englund Gambit Declined', family: 'Englund Gambit', varPrefix: 'Declined' },
  { prefix: 'Danish Gambit Accepted', family: 'Danish Gambit', varPrefix: 'Accepted' },
  { prefix: 'Danish Gambit Declined', family: 'Danish Gambit', varPrefix: 'Declined' },
  { prefix: 'Vienna Gambit, with Max Lange Defense', family: 'Vienna Game', varPrefix: 'Vienna Gambit' },
  { prefix: "King's Indian Attack, with Bf5", family: "King's Indian Attack", varPrefix: 'With Bf5' },
  { prefix: "King's Indian Attack, with e6", family: "King's Indian Attack", varPrefix: 'With e6' },
  { prefix: "Queen's Indian Defense, with e3", family: "Queen's Indian Defense", varPrefix: 'With e3' },
  { prefix: 'Polish Opening, with d5', family: 'Polish Opening', varPrefix: 'With d5' },
];

const SIDE_OVERRIDES = {
  'latvian-gambit': 'black',
  'benko-gambit': 'black',
  'englund-gambit': 'black',
  'elephant-gambit': 'black',
  'slav-indian': 'black',
  'english-orangutan': 'white',
};

function slugify(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function parseEntryName(rawName) {
  for (const merge of FAMILY_MERGES) {
    if (rawName === merge.prefix) {
      return { familyName: merge.family, variationName: merge.varPrefix, subName: '' };
    }
    if (rawName.startsWith(`${merge.prefix}: `) || rawName.startsWith(`${merge.prefix}, `)) {
      const rest = rawName.slice(merge.prefix.length + 2);
      const [first, ...others] = rest.split(',').map((s) => s.trim());
      if (first.toLowerCase().includes('falkbeer')) {
        return {
          familyName: merge.family,
          variationName: 'Falkbeer Countergambit',
          subName: [first.replace(/Falkbeer Countergambit/i, '').trim(), ...others].filter(Boolean).join(', '),
        };
      }
      return {
        familyName: merge.family,
        variationName: merge.varPrefix,
        subName: [first, ...others].filter(Boolean).join(', '),
      };
    }
  }

  const colonIdx = rawName.indexOf(':');
  if (colonIdx === -1) {
    return { familyName: rawName.trim(), variationName: '', subName: '' };
  }

  const familyName = rawName.slice(0, colonIdx).trim();
  const rest = rawName.slice(colonIdx + 1).trim();
  const [variationName, ...others] = rest.split(',').map((s) => s.trim());
  return {
    familyName,
    variationName: variationName || '',
    subName: others.join(', '),
  };
}

function replayPgn(pgn) {
  const chess = new Chess();
  const tokens = pgn
    .replace(/\d+\.(\.\.)?/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean);

  const moves = [];
  for (const tok of tokens) {
    const res = chess.move(tok);
    if (!res) return null;
    moves.push({
      san: res.san,
      uci: `${res.from}${res.to}${res.promotion ?? ''}`,
      from: res.from,
      to: res.to,
      fen: chess.fen(),
      ply: moves.length + 1,
    });
  }
  return moves;
}

function inferSide(familyName, rootMoves) {
  const lower = familyName.toLowerCase();
  if (lower.includes('defense') || lower.includes('defence') || lower.includes('countergambit')) {
    return 'black';
  }
  if (
    lower.includes('opening') ||
    lower.includes('gambit') ||
    lower.includes('attack') ||
    lower.includes('system') ||
    lower.includes('game')
  ) {
    return 'white';
  }
  return rootMoves.length % 2 === 0 ? 'black' : 'white';
}

function inferFirstMoveBucket(firstSan) {
  if (firstSan === 'e4') return 'e4';
  if (firstSan === 'd4') return 'd4';
  if (firstSan === 'c4') return 'c4';
  if (firstSan === 'Nf3') return 'nf3';
  return 'other';
}

function formatMoveToken(move) {
  const mvNo = Math.ceil(move.ply / 2);
  return move.ply % 2 === 1 ? `${mvNo}. ${move.san}` : `${mvNo}...${move.san}`;
}

function formatPgnMoves(sans) {
  const out = [];
  for (let i = 0; i < sans.length; i += 2) {
    const moveNo = Math.floor(i / 2) + 1;
    out.push(sans[i + 1] ? `${moveNo}. ${sans[i]} ${sans[i + 1]}` : `${moveNo}. ${sans[i]}`);
  }
  return out.join(' ');
}

function normFen(fen) {
  return fen.split(' ').slice(0, 4).join(' ');
}

function matchesPrefix(moves, prefix) {
  if (moves.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (moves[i].uci !== prefix[i].uci) return false;
  }
  return true;
}

/**
 * Finds the start index in `moves` immediately after `rootMoves` / `rootFen`.
 * Returns -1 if `moves` neither starts with `rootMoves` nor transposes through `rootFen`.
 */
function findStartIndexAfterRoot(moves, rootMoves, rootFenKey) {
  if (matchesPrefix(moves, rootMoves)) return rootMoves.length;
  for (let i = 0; i < moves.length; i++) {
    if (normFen(moves[i].fen) === rootFenKey && moves[i].ply === rootMoves.length) {
      return i + 1;
    }
  }
  return -1;
}

/**
 * Computes the longest move prefix shared by at least `minShare` (default 70%) of entries,
 * bounded by `exactBase.moves`, so a single rare variation move never corrupts the family root.
 */
function pickCanonicalRootMoves(entries, exactBase) {
  const base = exactBase.moves;
  if (entries.length <= 1) return base;

  // Start from exactBase and trim if < 65% of entries share exactBase's full length
  let len = base.length;
  while (len > 1) {
    const prefix = base.slice(0, len);
    const hits = entries.filter((e) => matchesPrefix(e.moves, prefix)).length;
    if (hits / entries.length >= 0.65) {
      return prefix;
    }
    len -= 1;
  }
  return base.slice(0, 1);
}

function buildMoveTree(entries, rootMoves, rootFenKey) {
  const rootChildren = new Map();

  function insert(entry) {
    const startIdx = findStartIndexAfterRoot(entry.moves, rootMoves, rootFenKey);
    if (startIdx < 0) return;
    let map = rootChildren;
    const moves = entry.moves;
    for (let i = startIdx; i < moves.length; i++) {
      const m = moves[i];
      if (!map.has(m.uci)) {
        map.set(m.uci, {
          san: m.san,
          uci: m.uci,
          fen: m.fen,
          ply: m.ply,
          eco: entry.eco,
          label: '',
          variationId: entry.variationId,
          lineCount: 0,
          childrenMap: new Map(),
        });
      }
      const node = map.get(m.uci);
      node.lineCount += 1;
      if (i === moves.length - 1) {
        const candidateLabel = entry.subName || entry.variationName || '';
        if (candidateLabel && (!node.label || candidateLabel.length < node.label.length)) {
          node.label = candidateLabel;
          node.eco = entry.eco;
        }
      }
      map = node.childrenMap;
    }
  }

  for (const entry of entries) {
    insert(entry);
  }

  let counter = 0;
  function serialize(childrenMap) {
    return Array.from(childrenMap.values())
      .sort((a, b) => b.lineCount - a.lineCount || a.san.localeCompare(b.san))
      .map((node) => ({
        id: `n_${++counter}`,
        san: node.san,
        uci: node.uci,
        fen: node.fen,
        ply: node.ply,
        eco: node.eco,
        label: node.label || undefined,
        variationId: node.variationId,
        lineCount: node.lineCount,
        children: serialize(node.childrenMap),
      }));
  }

  return serialize(rootChildren);
}

async function main() {
  console.log('Fetching Lichess CC0 chess-openings TSV files...');
  const rawEntries = [];

  for (const letter of TSV_FILES) {
    const res = await fetch(`${BASE_URL}/${letter}.tsv`);
    if (!res.ok) throw new Error(`Failed to fetch ${letter}.tsv: ${res.status}`);
    const text = await res.text();
    const lines = text.split(/\r?\n/).slice(1);
    for (const line of lines) {
      if (!line.trim()) continue;
      const [eco, rawName, pgn] = line.split('\t');
      if (!eco || !rawName || !pgn) continue;
      const moves = replayPgn(pgn);
      if (!moves || !moves.length) continue;
      const parsed = parseEntryName(rawName);
      rawEntries.push({
        eco: eco.trim(),
        rawName: rawName.trim(),
        pgn: pgn.trim(),
        moves,
        ...parsed,
      });
    }
  }

  console.log(`Validated ${rawEntries.length} legal ECO lines with chess.js.`);

  const familyMap = new Map();
  for (const entry of rawEntries) {
    const famId = slugify(entry.familyName);
    if (!famId) continue;
    if (!familyMap.has(famId)) {
      familyMap.set(famId, {
        id: famId,
        name: entry.familyName,
        entries: [],
      });
    }
    familyMap.get(famId).entries.push(entry);
  }

  await fs.rm(OUT_TREES_DIR, { recursive: true, force: true });
  await fs.mkdir(OUT_TREES_DIR, { recursive: true });

  const indexList = [];
  let totalVariations = 0;

  for (const fam of familyMap.values()) {
    const featured = FEATURED_META[fam.id];
    if (fam.entries.length < 2 && !featured) continue;

    fam.entries.sort((a, b) => a.moves.length - b.moves.length || a.rawName.localeCompare(b.rawName));

    // Pick canonical root line: exact family entry trimmed to shared prefix if needed
    const exactBase = fam.entries.find((e) => !e.variationName) || fam.entries[0];
    const rootMoves = pickCanonicalRootMoves(fam.entries, exactBase);
    const rootFen = rootMoves[rootMoves.length - 1].fen;
    const rootFenKey = normFen(rootFen);
    const rootSanList = rootMoves.map((m) => m.san);

    // Group into Level-1 Variations (keep only lines legally extending or transposing through rootFen)
    const validFamilyEntries = fam.entries.filter(
      (e) => findStartIndexAfterRoot(e.moves, rootMoves, rootFenKey) >= 0,
    );
    const varMap = new Map();
    for (const e of validFamilyEntries) {
      const groupName = e.variationName || 'Main Line';
      const varId = slugify(groupName) || 'main-line';
      e.variationId = varId;
      if (!varMap.has(varId)) {
        varMap.set(varId, { id: varId, name: groupName, entries: [] });
      }
      varMap.get(varId).entries.push(e);
    }

    const variations = [];
    for (const v of varMap.values()) {
      v.entries.sort((a, b) => a.moves.length - b.moves.length || a.rawName.localeCompare(b.rawName));
      const rep = v.entries[0];
      const tree = buildMoveTree(v.entries, rootMoves, rootFenKey);

      // Skip trivial Main Line with no moves beyond root when other variations exist
      if (v.id === 'main-line' && tree.length === 0 && varMap.size > 1) {
        continue;
      }
      if (tree.length === 0 && varMap.size > 1) {
        continue;
      }

      // Signature defining move of this variation: last move of the shortest representative line
      const sigMove = rep.moves[rep.moves.length - 1];
      const triggerDisplay = sigMove ? formatMoveToken(sigMove) : formatPgnMoves(rep.moves.map((m) => m.san));
      const ecos = Array.from(new Set(v.entries.map((e) => e.eco))).sort();

      variations.push({
        id: v.id,
        name: v.name,
        eco: ecos.length > 1 ? `${ecos[0]}–${ecos[ecos.length - 1]}` : ecos[0],
        trigger: triggerDisplay,
        fen: rep.moves[rep.moves.length - 1]?.fen || rootFen,
        baseMoves: rep.moves.map((m) => ({ san: m.san, uci: m.uci, fen: m.fen, ply: m.ply })),
        lineCount: v.entries.length,
        maxPly: Math.max(...v.entries.map((e) => e.moves.length)),
        tree,
      });
    }

    variations.sort((a, b) => b.lineCount - a.lineCount || a.name.localeCompare(b.name));
    const cappedVariations = variations.slice(0, 24);
    if (!cappedVariations.length) continue;
    totalVariations += cappedVariations.length;

    const allEcos = Array.from(new Set(fam.entries.map((e) => e.eco))).sort();
    const ecoRange = allEcos.length > 1 ? `${allEcos[0]}–${allEcos[allEcos.length - 1]}` : allEcos[0];
    const side = SIDE_OVERRIDES[fam.id] ?? featured?.side ?? inferSide(fam.name, rootMoves);
    const popularity =
      featured?.popularity ??
      (fam.entries.length >= 60 ? 5 : fam.entries.length >= 25 ? 4 : fam.entries.length >= 10 ? 3 : fam.entries.length >= 4 ? 2 : 1);
    const firstMove = inferFirstMoveBucket(rootSanList[0] || '');

    const familyTreePayload = {
      id: fam.id,
      name: fam.name,
      ecoRange,
      side,
      firstMove,
      popularity,
      featured: Boolean(featured?.featured),
      rootFen,
      rootPgn: formatPgnMoves(rootSanList),
      rootMoves: rootMoves.map((m) => ({ san: m.san, uci: m.uci, fen: m.fen, ply: m.ply })),
      lineCount: fam.entries.length,
      variations: cappedVariations,
    };

    await fs.writeFile(path.join(OUT_TREES_DIR, `${fam.id}.json`), JSON.stringify(familyTreePayload), 'utf8');

    indexList.push({
      id: fam.id,
      name: fam.name,
      ecoRange,
      side,
      firstMove,
      popularity,
      featured: Boolean(featured?.featured),
      rootFen,
      rootPgn: formatPgnMoves(rootSanList),
      variationCount: cappedVariations.length,
      lineCount: fam.entries.length,
      variationNames: cappedVariations.slice(0, 8).map((v) => v.name),
    });
  }

  indexList.sort((a, b) => {
    if (a.featured !== b.featured) return a.featured ? -1 : 1;
    if (a.popularity !== b.popularity) return b.popularity - a.popularity;
    return b.lineCount - a.lineCount || a.name.localeCompare(b.name);
  });

  await fs.writeFile(
    path.join(OUT_DATA_DIR, 'openings-index.json'),
    JSON.stringify({
      generatedAt: new Date().toISOString(),
      source: 'lichess-org/chess-openings (CC0)',
      totalLines: rawEntries.length,
      totalFamilies: indexList.length,
      totalVariations,
      families: indexList,
    }),
    'utf8',
  );

  console.log(`Built ${indexList.length} families, ${totalVariations} top-level variations across ${rawEntries.length} verified ECO lines!`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
