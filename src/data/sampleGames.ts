import type { Lang } from '../types/chess';

export interface SampleReviewGame {
  id: string;
  title: Record<Lang, string>;
  subtitle: Record<Lang, string>;
  badge: Record<Lang, string>;
  pgn: string;
}

export const SAMPLE_REVIEW_GAMES: SampleReviewGame[] = [
  {
    id: 'sample-opera-game',
    title: {
      ru: 'Оперная партия Морфи (1858)',
      uk: 'Оперна партія Морфі (1858)',
      en: "Morphy's Opera Game (1858)",
    },
    subtitle: {
      ru: '17 ходов · жертва коня и ферзя с матом',
      uk: '17 ходів · жертва коня і ферзя з матом',
      en: '17 moves · knight & queen sacrifice checkmate',
    },
    badge: {
      ru: 'Жертва !!',
      uk: 'Жертва !!',
      en: 'Sacrifice !!',
    },
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[WhiteElo "2550"]
[BlackElo "1600"]
[Result "1-0"]
[ECO "C41"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'sample-club-italian',
    title: {
      ru: 'Клубная партия: Итальянская (1150 Elo)',
      uk: 'Клубна партія: Італійська (1150 Elo)',
      en: 'Club Game: Italian Attack (1150 Elo)',
    },
    subtitle: {
      ru: '19 ходов · типичные зевки, упущенный шанс и вилка',
      uk: '19 ходів · типові зівки, упущений шанс і вилка',
      en: '19 moves · realistic club blunders, misses & fork',
    },
    badge: {
      ru: 'Зевки ??',
      uk: 'Зівки ??',
      en: 'Club ??',
    },
    pgn: `[Event "Rated Blitz game"]
[Site "Chess.com"]
[Date "2026.11.18"]
[White "Alexey_1150"]
[Black "ClubOpponent"]
[WhiteElo "1150"]
[BlackElo "1180"]
[TimeControl "300+0"]
[Result "1-0"]
[ECO "C50"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Nc3 Nxe4 8. O-O Nxc3 9. bxc3 Bxc3 10. Qb3 Bxa1 11. Bxf7+ Kf8 12. Bg5 Ne7 13. Re1 d5 14. Bxe7+ Qxe7 15. Rxe7 Kxe7 16. Qxd5 Rd8 17. Qg5+ Kxf7 18. Qxd8 c6 19. Ne5+ 1-0`,
  },
  {
    id: 'sample-sicilian-miniature',
    title: {
      ru: 'Сицилианская защита: быстрый разгром',
      uk: 'Сицилійський захист: швидкий розгром',
      en: 'Sicilian Defense: Tactical Miniature',
    },
    subtitle: {
      ru: '16 ходов · острая атака на короля в центре',
      uk: '16 ходів · гостра атака на короля в центрі',
      en: '16 moves · sharp attack against an uncastled king',
    },
    badge: {
      ru: 'Сицилианка',
      uk: 'Сицилійка',
      en: 'Sicilian',
    },
    pgn: `[Event "Rated Rapid game"]
[Site "Lichess"]
[Date "2026.11.24"]
[White "Tactician"]
[Black "DragonFan"]
[WhiteElo "1520"]
[BlackElo "1490"]
[TimeControl "600+0"]
[Result "1-0"]
[ECO "B70"]

1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 g6 6. Be3 Bg7 7. f3 Nc6 8. Qd2 O-O 9. Bc4 Bd7 10. O-O-O Rc8 11. Bb3 Ne5 12. h4 Nc4 13. Bxc4 Rxc4 14. h5 Nxh5 15. g4 Nf6 16. Bh6 Bxh6 17. Qxh6 Rxc3 18. bxc3 Qa5 19. Rd3 Qxa2 20. g5 Nh5 21. Rxh5 gxh5 22. Nf5 Bxf5 23. exf5 1-0`,
  },
];
