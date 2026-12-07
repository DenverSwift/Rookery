import type { Lang } from '../types/chess';

export type OpeningDifficulty = 1 | 2 | 3 | 4 | 5;
export type DifficultyTier = 'easy' | 'medium' | 'hard' | 'master';
export type DifficultyTierFilter = 'all' | DifficultyTier;
export type DifficultyButtonClass = 'btn-green' | 'btn-amber' | 'btn-red' | 'btn-purple';
export type DifficultySelectAccent = 'green' | 'amber' | 'red' | 'purple';

export interface OpeningDifficultyMeta {
  level: OpeningDifficulty;
  tier: DifficultyTier;
  hex: string;
  stepLightHex: string;
  textColor: string;
  btnClass: DifficultyButtonClass;
  btnBg: string;
  btnLip: string;
  btnTextColor: string;
  selectAccent: DifficultySelectAccent;
  softBg: string;
  activeRowBg: string;
  cardBorder: string;
  cardHoverBorder: string;
  cardWash: string;
  panelWash: string;
  label: string;
  hint: string;
}

/**
 * Curated chess-authentic complexity ratings (1..5) for all 108 opening families:
 *  1 (Green)  — Fundamental / beginner-friendly systems with clear plans
 *  2 (Green)  — Solid, approachable openings with manageable theory
 *  3 (Yellow) — Club-level strategic or tactical openings requiring positional nuance
 *  4 (Red)    — Sharp, double-edged, or theory-heavy openings
 *  5 (Purple) — Master-level theoretical labyrinths & hyper-concrete battlegrounds
 */
export const OPENING_DIFFICULTY_MAP: Record<string, OpeningDifficulty> = {
  // === LEVEL 1 (Зелёный — Базовый) ===
  'london-system': 1,
  'london-system-with-be2': 1,
  'italian-game': 1,
  'four-knights-game': 1,
  'three-knights-opening': 1,
  'bishops-opening': 1,
  'colle-system': 1,
  'torre-attack': 1,
  'kings-pawn-game': 1,
  'kings-pawn-opening': 1,
  'kings-knight-opening': 1,
  'queens-pawn-game': 1,

  // === LEVEL 2 (Зелёный — Простой) ===
  'queens-gambit': 2,
  'caro-kann-defense': 2,
  'slav-defense': 2,
  'scotch-game': 2,
  'scandinavian-defense': 2,
  'petrovs-defense': 2,
  'vienna-game': 2,
  'philidor-defense': 2,
  'ponziani-opening': 2,
  'center-game': 2,
  'trompowsky-attack': 2,
  'kings-indian-attack': 2,
  'kings-indian-attack-with-bf5': 2,
  'kings-indian-attack-with-e6': 2,
  'bogo-indian-defense': 2,
  'old-indian-defense': 2,
  'rapport-jobava-system': 2,
  'richter-veresov-attack': 2,
  'owen-defense': 2,
  'lion-defense': 2,
  'indian-defense': 2,
  'rubinstein-opening': 2,
  'horwitz-defense': 2,
  'slav-indian': 2,
  'zukertort-opening': 2,
  'zukertort-defense': 2,
  'marienbad-system': 2,
  'hippopotamus-defense': 2,
  'vant-kruijs-opening': 2,
  'mieses-opening': 2,
  'hungarian-opening': 2,
  'nimzo-larsen-attack': 2,
  'rat-defense': 2,

  // === LEVEL 3 (Жёлтый — Средний) ===
  'french-defense': 3,
  'english-opening': 3,
  'nimzo-indian-defense': 3,
  'catalan-opening': 3,
  'queens-indian-defense': 3,
  'queens-indian-defense-with-e3': 3,
  'pseudo-queens-indian-defense': 3,
  'alekhine-defense': 3,
  'pirc-defense': 3,
  'bird-opening': 3,
  'reti-opening': 3,
  'tarrasch-defense': 3,
  'nimzowitsch-defense': 3,
  'van-geet-opening': 3,
  'polish-opening': 3,
  'polish-opening-with-d5': 3,
  'polish-defense': 3,
  'english-defense': 3,
  'english-orangutan': 3,
  'mexican-defense': 3,
  'mikenas-defense': 3,
  'kangaroo-defense': 3,
  'st-george-defense': 3,
  'portuguese-opening': 3,
  'amazon-attack': 3,
  'anderssens-opening': 3,
  'clemenz-opening': 3,
  'ware-opening': 3,
  'ware-defense': 3,
  'barnes-opening': 3,
  'carr-defense': 3,
  'formation': 3,
  'goldsmith-defense': 3,
  'sodium-attack': 3,
  'amar-opening': 3,
  'kadas-opening': 3,
  'vienna-gambit-with-max-lange-defense': 3,

  // === LEVEL 4 (Красный — Сложный) ===
  'ruy-lopez': 4,
  'kings-indian-defense': 4,
  'kings-gambit': 4,
  'dutch-defense': 4,
  'benoni-defense': 4,
  'modern-defense': 4,
  'blackmar-diemer-gambit': 4,
  'blackmar-diemer-gambit-accepted': 4,
  'blackmar-diemer-gambit-declined': 4,
  'danish-gambit-accepted': 4,
  'englund-gambit': 4,
  'englund-gambit-declined': 4,
  'benko-gambit': 4,
  'benko-gambit-accepted': 4,
  'benko-gambit-declined': 4,
  'elephant-gambit': 4,
  'grob-opening': 4,
  'borg-defense': 4,

  // === LEVEL 5 (Фиолетовый — Мастерский) ===
  'sicilian-defense': 5,
  'grunfeld-defense': 5,
  'semi-slav-defense': 5,
  'neo-grunfeld-defense': 5,
  'latvian-gambit': 5,
  'latvian-gambit-accepted': 5,
  'blumenfeld-countergambit': 5,
  'pterodactyl-defense': 5,
};

export function getOpeningDifficulty(family: {
  id: string;
  lineCount?: number;
  variationCount?: number;
  variations?: readonly unknown[];
}): OpeningDifficulty {
  const mapped = OPENING_DIFFICULTY_MAP[family.id];
  if (mapped) return mapped;

  const lines = family.lineCount ?? 0;
  const vars = family.variationCount ?? family.variations?.length ?? 0;

  // Deterministic fallback for any unmapped opening family
  if (lines >= 180) return 5;
  if (lines >= 90 || vars >= 20) return 4;
  if (lines >= 35) return 3;
  if (lines >= 12) return 2;
  return 1;
}

export function getDifficultyTier(level: OpeningDifficulty): DifficultyTier {
  if (level <= 2) return 'easy';
  if (level === 3) return 'medium';
  if (level === 4) return 'hard';
  return 'master';
}

export function matchesDifficultyFilter(
  level: OpeningDifficulty,
  filter: DifficultyTierFilter,
): boolean {
  if (filter === 'all') return true;
  return getDifficultyTier(level) === filter;
}

const LABELS: Record<Lang, Record<OpeningDifficulty, { label: string; hint: string }>> = {
  ru: {
    1: { label: 'Базовый', hint: 'Понятные планы с первых ходов, минимум теории' },
    2: { label: 'Простой', hint: 'Надёжные идеи, легко освоить на старте' },
    3: { label: 'Средний', hint: 'Богатые позиционные планы и важные развилки' },
    4: { label: 'Сложный', hint: 'Острая тактика и глубокая теория вариантов' },
    5: { label: 'Мастерский', hint: 'Огромное дерево теории и точный расчёт' },
  },
  uk: {
    1: { label: 'Базовий', hint: 'Зрозумілі плани з перших ходів, мінімум теорії' },
    2: { label: 'Простий', hint: 'Надійні ідеї, легко опанувати на старті' },
    3: { label: 'Середній', hint: 'Багаті позиційні плани й важливі розгалуження' },
    4: { label: 'Складний', hint: 'Гостра тактика та глибока теорія варіантів' },
    5: { label: 'Майстерний', hint: 'Величезне дерево теорії та точний розрахунок' },
  },
  en: {
    1: { label: 'Beginner', hint: 'Clear natural plans with minimal theory' },
    2: { label: 'Easy', hint: 'Solid structure and approachable key ideas' },
    3: { label: 'Intermediate', hint: 'Rich positional plans and strategic branches' },
    4: { label: 'Advanced', hint: 'Sharp tactics and concrete opening theory' },
    5: { label: 'Master', hint: 'Deep theoretical labyrinth requiring precision' },
  },
};

export function getOpeningDifficultyMeta(
  level: OpeningDifficulty,
  lang: Lang,
): OpeningDifficultyMeta {
  const tier = getDifficultyTier(level);
  const copy = LABELS[lang][level];

  if (tier === 'easy') {
    return {
      level,
      tier,
      hex: '#81b64c',
      stepLightHex: '#a6d973',
      textColor: '#a6dc6e',
      btnClass: 'btn-green',
      btnBg: '#81b64c',
      btnLip: '#5c8a31',
      btnTextColor: '#ffffff',
      selectAccent: 'green',
      softBg: 'rgba(129, 182, 76, 0.18)',
      activeRowBg: '#223026',
      cardBorder: 'rgba(129, 182, 76, 0.30)',
      cardHoverBorder: 'rgba(129, 182, 76, 0.78)',
      cardWash: 'linear-gradient(135deg, rgba(129, 182, 76, 0.10) 0%, rgba(129, 182, 76, 0) 52%)',
      panelWash: 'linear-gradient(180deg, rgba(129, 182, 76, 0.08) 0%, rgba(129, 182, 76, 0) 28%)',
      ...copy,
    };
  }

  if (tier === 'medium') {
    return {
      level,
      tier,
      hex: '#f7c631',
      stepLightHex: '#ffe078',
      textColor: '#fad864',
      btnClass: 'btn-amber',
      btnBg: '#f0b922',
      btnLip: '#b5830a',
      btnTextColor: '#1b1f27',
      selectAccent: 'amber',
      softBg: 'rgba(247, 198, 49, 0.17)',
      activeRowBg: '#302b1e',
      cardBorder: 'rgba(247, 198, 49, 0.30)',
      cardHoverBorder: 'rgba(247, 198, 49, 0.78)',
      cardWash: 'linear-gradient(135deg, rgba(247, 198, 49, 0.10) 0%, rgba(247, 198, 49, 0) 52%)',
      panelWash: 'linear-gradient(180deg, rgba(247, 198, 49, 0.08) 0%, rgba(247, 198, 49, 0) 28%)',
      ...copy,
    };
  }

  if (tier === 'hard') {
    return {
      level,
      tier,
      hex: '#fa412d',
      stepLightHex: '#ff7a6b',
      textColor: '#ff8a7d',
      btnClass: 'btn-red',
      btnBg: '#e54537',
      btnLip: '#a6261b',
      btnTextColor: '#ffffff',
      selectAccent: 'red',
      softBg: 'rgba(250, 65, 45, 0.17)',
      activeRowBg: '#332125',
      cardBorder: 'rgba(250, 65, 45, 0.30)',
      cardHoverBorder: 'rgba(250, 65, 45, 0.78)',
      cardWash: 'linear-gradient(135deg, rgba(250, 65, 45, 0.10) 0%, rgba(250, 65, 45, 0) 52%)',
      panelWash: 'linear-gradient(180deg, rgba(250, 65, 45, 0.08) 0%, rgba(250, 65, 45, 0) 28%)',
      ...copy,
    };
  }

  // master (5 — Purple)
  return {
    level,
    tier,
    hex: '#a855f7',
    stepLightHex: '#c88cff',
    textColor: '#cf9eff',
    btnClass: 'btn-purple',
    btnBg: '#9346e8',
    btnLip: '#6825b3',
    btnTextColor: '#ffffff',
    selectAccent: 'purple',
    softBg: 'rgba(168, 85, 247, 0.19)',
    activeRowBg: '#2b2238',
    cardBorder: 'rgba(168, 85, 247, 0.34)',
    cardHoverBorder: 'rgba(168, 85, 247, 0.82)',
    cardWash: 'linear-gradient(135deg, rgba(168, 85, 247, 0.12) 0%, rgba(168, 85, 247, 0) 54%)',
    panelWash: 'linear-gradient(180deg, rgba(168, 85, 247, 0.10) 0%, rgba(168, 85, 247, 0) 30%)',
    ...copy,
  };
}
