import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  buildOpeningBriefing,
  HANDCRAFTED_BRIEFINGS,
  HANDCRAFTED_VARIATION_LESSONS,
  type LessonAnimStep,
} from '../data/openingBriefings';
import { buildOpeningTrapLesson, HANDCRAFTED_TRAP_LESSONS } from '../data/openingTrapLessons';
import { FAMILY_CLASSIC_TRAPS } from '../data/classicOpeningTraps';
import type { PuzzlePackPayload } from '../types/chess';
import { getAllCuratedRepertoireKeys, getCuratedRepertoireLines } from '../data/repertoireLines';
import { CURATED_OPENING_PUZZLES } from '../data/curatedPuzzles';
import {
  resolveMovesInText,
  tokenizeRichText,
  type InteractiveMoveRef,
} from '../components/chess/RichChessText';
import { INITIAL_FEN } from '../utils/chessHelpers';
import type { OpeningFamilyTree } from '../types/chess';

interface AuditFailure {
  where: string;
  raw: string;
  canonical: string;
  context: string;
}

function stepsToRefs(moves?: LessonAnimStep[]): InteractiveMoveRef[] {
  if (!moves) return [];
  return moves.map((m) => ({
    san: m.san,
    from: m.from,
    to: m.to,
    fen: m.fen,
    ply: m.ply,
    side: m.ply % 2 === 1 ? 'white' : 'black',
  }));
}

function auditProse(
  failures: AuditFailure[],
  where: string,
  text: string | undefined,
  boardFen: string | undefined,
  interactiveMoves: InteractiveMoveRef[],
) {
  if (!text) return;
  const nodes = tokenizeRichText(text);
  const resolved = resolveMovesInText(text, { boardFen, interactiveMoves });

  let cursor = 0;
  for (const n of nodes) {
    if (n.kind === 'text') {
      cursor += n.value.length;
      continue;
    }
    const start = cursor;
    cursor += n.token.raw.length;
    const ref = resolved.get(n.key);
    if (!ref || !ref.from || !ref.to || !ref.side) {
      failures.push({
        where,
        raw: n.token.raw,
        canonical: n.token.canonicalEnSan,
        context: text.slice(Math.max(0, start - 26), Math.min(text.length, cursor + 20)),
      });
    } else if (n.token.inferredSide && ref.side !== n.token.inferredSide) {
      failures.push({
        where: `${where} [SIDE MISMATCH: expected ${n.token.inferredSide}, got ${ref.side}]`,
        raw: n.token.raw,
        canonical: n.token.canonicalEnSan,
        context: text.slice(Math.max(0, start - 26), Math.min(text.length, cursor + 20)),
      });
    }
  }
}

describe('Exhaustive Full-Corpus Move Badge Validation (Zero Invalid or Unhoverable Chips)', () => {
  it('never turns bare square references with punctuation ("на g7!", "на c2!", "поле e5?") into fake pawn move chips', () => {
    const falsePositiveSamples = [
      'Выводи слона на g7!',
      'Слон на g7 — главная фигура. Ставь его на g7!',
      'Неотразимая угроза мата на c2!',
      'Нападение на ладью a8!',
      'Забирай на e3!',
      'Белые атакуют поле e5?',
      'Вилка на c7!',
      'Отрезал поля b1 и c2!',
      'Put it on g7!',
      'Mate threat on c2!',
    ];

    for (const sample of falsePositiveSamples) {
      const moveNodes = tokenizeRichText(sample).filter((n) => n.kind === 'move');
      expect(
        moveNodes,
        `False-positive move chip matched in "${sample}": ${JSON.stringify(moveNodes)}`,
      ).toHaveLength(0);
    }
  });

  it('validates EVERY rendered move badge across all Variation Lessons, Trap Lessons, Briefings, Curated Repertoires, and Puzzles', () => {
    const failures: AuditFailure[] = [];

    // 1. All Handcrafted Variation Storyboards (Stage 1)
    for (const [key, spec] of Object.entries(HANDCRAFTED_VARIATION_LESSONS)) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${spec.familyId}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;
      for (const lang of ['ru', 'uk', 'en'] as const) {
        const briefing = buildOpeningBriefing(tree, lang, {
          variationId: spec.variationId,
          side: spec.side,
        });
        for (let sIdx = 0; sIdx < briefing.steps.length; sIdx++) {
          const step = briefing.steps[sIdx];
          const baseInteractive: InteractiveMoveRef[] = [
            ...stepsToRefs(step.proofDemo?.moves),
            ...(step.deepDives ?? []).flatMap((dd) => stepsToRefs(dd.proofDemo?.moves)),
            ...stepsToRefs(step.timelineMoves),
            ...stepsToRefs(step.animMoves),
          ];
          // Include prior steps' timelines just like BriefingSession.tsx does
          for (let prev = sIdx - 1; prev >= 0; prev--) {
            baseInteractive.push(...stepsToRefs(briefing.steps[prev]?.timelineMoves));
          }

          // Pre-solve state (prompt, title, narrator, voiceByCoach)
          auditProse(failures, `${key}/${lang}/step${sIdx}/title`, step.title, step.fen, baseInteractive);
          auditProse(failures, `${key}/${lang}/step${sIdx}/prompt`, step.prompt, step.fen, baseInteractive);
          auditProse(failures, `${key}/${lang}/step${sIdx}/narrator`, step.narratorText, step.fen, baseInteractive);
          for (const [coach, line] of Object.entries(step.voiceByCoach ?? {})) {
            auditProse(failures, `${key}/${lang}/step${sIdx}/voice/${coach}`, line, step.fen, baseInteractive);
          }

          // Post-solve state (includes user's solved move + afterSolveMoves, exact match with BriefingSession.tsx)
          const solvedInteractive = [...baseInteractive];
          let postSolveFen = step.fen;
          if (step.kind === 'move_challenge' && step.acceptedUcis?.[0]) {
            const c = new Chess(step.fen);
            const uci = step.acceptedUcis[0];
            const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
            if (m) {
              solvedInteractive.unshift({
                san: m.san,
                from: m.from,
                to: m.to,
                fen: c.fen(),
                side: m.color === 'w' ? 'white' : 'black',
              });
              postSolveFen = c.fen();
            }
          }
          if (step.afterSolveMoves?.length) {
            solvedInteractive.unshift(...stepsToRefs(step.afterSolveMoves));
            postSolveFen = step.afterSolveMoves[step.afterSolveMoves.length - 1].fen;
          }

          auditProse(failures, `${key}/${lang}/step${sIdx}/explanation`, step.explanation, postSolveFen, solvedInteractive);
          auditProse(failures, `${key}/${lang}/step${sIdx}/takeaway`, step.takeaway, postSolveFen, solvedInteractive);
          for (const [coach, line] of Object.entries(step.solvedVoiceByCoach ?? {})) {
            auditProse(failures, `${key}/${lang}/step${sIdx}/solvedVoice/${coach}`, line, postSolveFen, solvedInteractive);
          }
          (step.recapRules ?? []).forEach((rule, rIdx) => {
            auditProse(failures, `${key}/${lang}/step${sIdx}/recap${rIdx}`, rule, postSolveFen, solvedInteractive);
          });
          if (step.proofDemo) {
            const proofFen =
              step.proofDemo.moves[step.proofDemo.moves.length - 1]?.fen ?? step.proofDemo.startFen;
            auditProse(failures, `${key}/${lang}/step${sIdx}/proofCaption`, step.proofDemo.caption, proofFen, [
              ...stepsToRefs(step.proofDemo.moves),
              ...solvedInteractive,
            ]);
          }
          (step.deepDives ?? []).forEach((dd, ddIdx) => {
            const ddInteractive = [...stepsToRefs(dd.proofDemo?.moves), ...solvedInteractive];
            auditProse(failures, `${key}/${lang}/step${sIdx}/dd${ddIdx}/q`, dd.question, postSolveFen, ddInteractive);
            auditProse(failures, `${key}/${lang}/step${sIdx}/dd${ddIdx}/a`, dd.answer, postSolveFen, ddInteractive);
          });
        }
      }
    }

    // 2. All Handcrafted Trap Lessons (Stage 3)
    for (const [key, spec] of Object.entries(HANDCRAFTED_TRAP_LESSONS)) {
      for (const lang of ['ru', 'uk', 'en'] as const) {
        const lesson = buildOpeningTrapLesson(spec.familyId, spec.variationId, spec.side, lang)!;
        for (let sIdx = 0; sIdx < lesson.steps.length; sIdx++) {
          const step = lesson.steps[sIdx];
          const baseInteractive: InteractiveMoveRef[] = [
            ...stepsToRefs(step.proofDemo?.moves),
            ...stepsToRefs(step.timelineMoves),
            ...stepsToRefs(step.animMoves),
          ];
          for (let prev = sIdx - 1; prev >= 0; prev--) {
            baseInteractive.push(...stepsToRefs(lesson.steps[prev]?.timelineMoves));
          }

          auditProse(failures, `${key}/${lang}/trap${sIdx}/title`, step.title, step.fen, baseInteractive);
          auditProse(failures, `${key}/${lang}/trap${sIdx}/prompt`, step.prompt, step.fen, baseInteractive);
          for (const [coach, line] of Object.entries(step.voiceByCoach ?? {})) {
            auditProse(failures, `${key}/${lang}/trap${sIdx}/voice/${coach}`, line, step.fen, baseInteractive);
          }

          const solvedInteractive = [...baseInteractive];
          let postSolveFen = step.fen;
          if (step.acceptedUcis?.[0]) {
            const c = new Chess(step.fen);
            const uci = step.acceptedUcis[0];
            const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
            if (m) {
              solvedInteractive.unshift({
                san: m.san,
                from: m.from,
                to: m.to,
                fen: c.fen(),
                side: m.color === 'w' ? 'white' : 'black',
              });
              postSolveFen = c.fen();
            }
          }
          if (step.afterSolveMoves?.length) {
            solvedInteractive.unshift(...stepsToRefs(step.afterSolveMoves));
            postSolveFen = step.afterSolveMoves[step.afterSolveMoves.length - 1].fen;
          }

          auditProse(failures, `${key}/${lang}/trap${sIdx}/explanation`, step.explanation, postSolveFen, solvedInteractive);
          auditProse(failures, `${key}/${lang}/trap${sIdx}/takeaway`, step.takeaway, postSolveFen, solvedInteractive);
          if (step.proofDemo) {
            const proofFen =
              step.proofDemo.moves[step.proofDemo.moves.length - 1]?.fen ?? step.proofDemo.startFen;
            auditProse(failures, `${key}/${lang}/trap${sIdx}/proofCaption`, step.proofDemo.caption, proofFen, [
              ...stepsToRefs(step.proofDemo.moves),
              ...solvedInteractive,
            ]);
          }
        }
      }
    }

    // 2b. All Classic Family Traps & JSON Course Packages (RU/UK/EN — zero random Lichess fallback)
    const sampleStage3Tracks: Array<{ familyId: string; variationId: string; side: 'white' | 'black'; course?: unknown }> = [
      ...Object.keys(FAMILY_CLASSIC_TRAPS).map((k) => {
        const [f, s] = k.split('::');
        return { familyId: f, variationId: 'main', side: s as 'white' | 'black' };
      }),
    ];
    const coursesDir = path.resolve(process.cwd(), 'public/data/courses');
    if (fs.existsSync(coursesDir)) {
      for (const file of fs.readdirSync(coursesDir)) {
        if (!file.endsWith('.json') || file === 'manifest.json') continue;
        const pkg = JSON.parse(fs.readFileSync(path.join(coursesDir, file), 'utf8'));
        for (const side of ['white', 'black'] as const) {
          if (pkg.traps?.[side]?.length > 0) {
            sampleStage3Tracks.push({ familyId: pkg.familyId, variationId: 'main', side, course: pkg });
          }
        }
      }
    }
    for (const track of sampleStage3Tracks) {
      for (const lang of ['ru', 'uk', 'en'] as const) {
        const lesson = buildOpeningTrapLesson(track.familyId, track.variationId, track.side, lang, {
          course: track.course as never,
        });
        expect(lesson, `Missing Stage 3 lesson for ${track.familyId}::${track.side}`).not.toBeNull();
        for (let sIdx = 0; sIdx < lesson!.steps.length; sIdx++) {
          const step = lesson!.steps[sIdx];
          const baseInteractive: InteractiveMoveRef[] = [
            ...stepsToRefs(step.proofDemo?.moves),
            ...stepsToRefs(step.timelineMoves),
            ...stepsToRefs(step.animMoves),
          ];
          for (let prev = sIdx - 1; prev >= 0; prev--) {
            baseInteractive.push(...stepsToRefs(lesson!.steps[prev]?.timelineMoves));
          }
          const ctxKey = `s3:${track.familyId}:${track.side}/${lang}/step${sIdx}`;
          auditProse(failures, `${ctxKey}/title`, step.title, step.fen, baseInteractive);
          auditProse(failures, `${ctxKey}/prompt`, step.prompt, step.fen, baseInteractive);
          for (const [coach, line] of Object.entries(step.voiceByCoach ?? {})) {
            auditProse(failures, `${ctxKey}/voice/${coach}`, line, step.fen, baseInteractive);
          }

          const solvedInteractive = [...baseInteractive];
          let postSolveFen = step.fen;
          if (step.acceptedUcis?.[0]) {
            const c = new Chess(step.fen);
            const uci = step.acceptedUcis[0];
            const m = c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] });
            if (m) {
              solvedInteractive.unshift({
                san: m.san,
                from: m.from,
                to: m.to,
                fen: c.fen(),
                side: m.color === 'w' ? 'white' : 'black',
              });
              postSolveFen = c.fen();
            }
          }
          if (step.afterSolveMoves?.length) {
            solvedInteractive.unshift(...stepsToRefs(step.afterSolveMoves));
            postSolveFen = step.afterSolveMoves[step.afterSolveMoves.length - 1].fen;
          }
          auditProse(failures, `${ctxKey}/explanation`, step.explanation, postSolveFen, solvedInteractive);
          auditProse(failures, `${ctxKey}/takeaway`, step.takeaway, postSolveFen, solvedInteractive);
          if (step.proofDemo) {
            const proofFen =
              step.proofDemo.moves[step.proofDemo.moves.length - 1]?.fen ?? step.proofDemo.startFen;
            auditProse(failures, `${ctxKey}/proofCaption`, step.proofDemo.caption, proofFen, [
              ...stepsToRefs(step.proofDemo.moves),
              ...solvedInteractive,
            ]);
          }
        }
      }
    }

    // 3. All Curated Repertoire Lines (Stage 2 + Stage 4 Anti-Sicilians)
    for (const key of getAllCuratedRepertoireKeys()) {
      const [familyId, variationId, sideRaw] = key.split('::');
      const lines = getCuratedRepertoireLines(familyId, variationId, sideRaw as 'white' | 'black')!;
      for (const ln of lines) {
        const lineRefs: InteractiveMoveRef[] = ln.steps.map((s) => ({
          san: s.san,
          from: s.uci.slice(0, 2),
          to: s.uci.slice(2, 4),
          fen: s.fen,
          ply: s.ply,
          side: s.ply % 2 === 1 ? 'white' : 'black',
        }));
        // Include sibling fork-replaced move just like TrainerPage.tsx does
        if (ln.forkPly > 0 && ln.forkReplacedSan) {
          for (const sibling of lines) {
            const rep = sibling.steps[ln.forkPly];
            if (rep && rep.san === ln.forkReplacedSan) {
              lineRefs.push({
                san: rep.san,
                from: rep.uci.slice(0, 2),
                to: rep.uci.slice(2, 4),
                fen: rep.fen,
                ply: rep.ply,
                side: rep.ply % 2 === 1 ? 'white' : 'black',
              });
              break;
            }
          }
        }

        for (const lang of ['ru', 'uk', 'en'] as const) {
          const forkBoardFen = ln.forkPly > 0 ? ln.steps[ln.forkPly - 1]?.fen : INITIAL_FEN;
          const endBoardFen = ln.steps[ln.steps.length - 1]?.fen ?? INITIAL_FEN;
          auditProse(failures, `${ln.id}/${lang}/title`, ln.title[lang], forkBoardFen, lineRefs);
          auditProse(failures, `${ln.id}/${lang}/summary`, ln.summary[lang], forkBoardFen, lineRefs);
          auditProse(failures, `${ln.id}/${lang}/forkReason`, ln.forkReason?.[lang], forkBoardFen, lineRefs);
          auditProse(failures, `${ln.id}/${lang}/completion`, ln.completionSummary[lang], endBoardFen, lineRefs);

          for (const [plyStr, note] of Object.entries(ln.moveNotes)) {
            const ply = Number(plyStr);
            const boardFen = ply > 0 ? ln.steps[ply - 1]?.fen : INITIAL_FEN;
            auditProse(failures, `${ln.id}/${lang}/ply${ply}/tag`, note.tag?.[lang], boardFen, lineRefs);
            auditProse(failures, `${ln.id}/${lang}/ply${ply}/opp`, note.opponentContext?.[lang], boardFen, lineRefs);
            auditProse(failures, `${ln.id}/${lang}/ply${ply}/expl`, note.explanation[lang], boardFen, lineRefs);
          }
        }
      }
    }

    // 4. All Handcrafted Top-20 Briefings
    for (const [famId] of Object.entries(HANDCRAFTED_BRIEFINGS)) {
      const treePath = path.resolve(process.cwd(), `public/data/trees/${famId}.json`);
      const tree = JSON.parse(fs.readFileSync(treePath, 'utf8')) as OpeningFamilyTree;
      for (const lang of ['ru', 'uk', 'en'] as const) {
        const b = buildOpeningBriefing(tree, lang);
        for (let i = 0; i < b.steps.length; i++) {
          const s = b.steps[i];
          const im = stepsToRefs(s.timelineMoves);
          for (let prev = i - 1; prev >= 0; prev--) {
            im.push(...stepsToRefs(b.steps[prev]?.timelineMoves));
          }
          if (s.kind === 'move_challenge' && s.acceptedUcis?.[0]) {
            const c = new Chess(s.fen);
            const u = s.acceptedUcis[0];
            const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
            if (m) im.unshift({ san: m.san, from: m.from, to: m.to, fen: c.fen(), side: m.color === 'w' ? 'white' : 'black' });
          }
          auditProse(failures, `briefing:${famId}/${lang}/step${i}/prompt`, s.prompt, s.fen, im);
          auditProse(failures, `briefing:${famId}/${lang}/step${i}/expl`, s.explanation, s.fen, im);
          auditProse(failures, `briefing:${famId}/${lang}/step${i}/question`, s.question, s.fen, im);
          (s.bullets ?? []).forEach((bl, bi) => {
            auditProse(failures, `briefing:${famId}/${lang}/step${i}/bullet${bi}`, bl, s.fen, im);
          });
        }
      }
    }

    // 5. All Curated Opening Puzzles
    for (const p of CURATED_OPENING_PUZZLES) {
      const c = new Chess(p.fen);
      const u = p.solutionUci;
      const m = c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      const im: InteractiveMoveRef[] = m
        ? [{ san: m.san, from: m.from, to: m.to, fen: c.fen(), side: m.color === 'w' ? 'white' : 'black' }]
        : [];
      auditProse(failures, `puzzle:${p.id}/title`, p.title, p.fen, im);
    }

    if (failures.length > 0) {
      const preview = failures
        .slice(0, 40)
        .map((f) => `  - [${f.where}] "${f.raw}" (${f.canonical}) in "...${f.context}..."`)
        .join('\n');
      expect.fail(
        `Found ${failures.length} unresolvable/invalid move chip(s) across the corpus:\n${preview}`,
      );
    }
  });
});
