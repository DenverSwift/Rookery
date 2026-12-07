import { useEffect, type CSSProperties } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { BookOpen, ChevronRight, Flame, GitBranch, Lock, Puzzle, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useT } from '../../i18n/useT';
import { getCoachName } from '../../data/coaches';
import { CoachAvatar } from '../coach/CoachAvatar';
import { CoachPickerModal } from '../coach/CoachPickerModal';
import type { Lang } from '../../types/chess';

const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'EN' },
  { id: 'uk', label: 'UK' },
  { id: 'ru', label: 'RU' },
];

function RookeryLogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      className="shrink-0"
      aria-hidden="true"
    >
      <defs>
        <clipPath id="rookery-logo-badge">
          <rect width="64" height="64" rx="16" />
        </clipPath>
      </defs>
      <g clipPath="url(#rookery-logo-badge)">
        <rect width="64" height="64" fill="#5c8a31" />
        <rect width="64" height="58" rx="14" fill="#81b64c" />
      </g>
      <path
        d="M17 48h30v-6H17v6zm4-9h22l-2-15H23l-2 15zm-2-18h26v-9h-6v4h-4v-4h-6v4h-4v-4h-6v9z"
        fill="#ffffff"
      />
    </svg>
  );
}

function AnalysisStarGlassIcon({
  className,
  style,
  strokeWidth = 2.4,
}: {
  className?: string;
  style?: CSSProperties;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
      aria-hidden="true"
    >
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
      <path
        d="M11 6.7 12.2 9.2l2.7.4-2 1.9.5 2.7L11 12.9l-2.4 1.3.5-2.7-2-1.9 2.7-.4Z"
        fill="currentColor"
        stroke="none"
      />
    </svg>
  );
}

export function AppShell() {
  const t = useT();
  const location = useLocation();
  const {
    lang,
    setLang,
    coachId,
    setCoachPickerOpen,
  } = useAppStore();
  const coachName = getCoachName(coachId, lang);
  const isFromCourse = new URLSearchParams(location.search).get('fromCourse') === '1';
  const isCourseRoute = location.pathname.startsWith('/opening/') || isFromCourse;
  const isExplorerRoute = location.pathname.startsWith('/explore') && !isFromCourse;
  const isTrainRoute = location.pathname.startsWith('/train') && !isFromCourse;

  const soonLabel = lang === 'ru' ? 'Скоро' : lang === 'uk' ? 'Скоро' : 'Soon';
  const comingSoonTooltip =
    lang === 'ru' ? 'Будет сделано позже' : lang === 'uk' ? 'Буде зроблено пізніше' : 'Coming soon';

  const isNavItemActive = (
    matchKind: 'openings' | 'explorer' | 'train' | 'default',
    isActive: boolean,
  ): boolean => {
    if (matchKind === 'openings') return isActive || isCourseRoute;
    if (matchKind === 'explorer') return isExplorerRoute;
    if (matchKind === 'train') return isTrainRoute;
    return isActive && !isFromCourse;
  };

  useEffect(() => {
    document.title =
      lang === 'ru'
        ? 'Rookery — Шахматные дебюты, дерево и тренажёр'
        : lang === 'uk'
          ? 'Rookery — Шахові дебюти, дерево та тренажер'
          : 'Rookery — Chess Openings, Tree & Trainer';
  }, [lang]);

  const navItems = [
    { to: '/', label: t.nav.openings, icon: BookOpen, color: '#81b64c', end: true, matchKind: 'openings' as const, locked: false },
    { to: '/explore/start', label: t.nav.explorer, icon: GitBranch, color: '#26c2a3', end: false, matchKind: 'explorer' as const, locked: false },
    { to: '/train', label: t.nav.trainer, icon: Flame, color: '#ffa459', end: false, matchKind: 'train' as const, locked: true },
    { to: '/puzzles', label: t.nav.puzzles, icon: Puzzle, color: '#4aa3ff', end: false, matchKind: 'default' as const, locked: false },
    { to: '/review', label: t.nav.review, icon: AnalysisStarGlassIcon, color: '#e5a952', end: false, matchKind: 'default' as const, locked: false },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#1b1f27] text-white md:flex-row">
      {/* Compact Chess.com-proportioned Desktop Sidebar */}
      <aside className="sticky top-0 hidden h-screen w-[196px] shrink-0 flex-col border-r border-white/8 bg-[#222630] px-3 py-4 md:flex">
        <NavLink to="/" className="mb-6 flex items-center gap-2.5 px-1.5">
          <RookeryLogoMark size={40} />
          <span className="text-[22px] font-black tracking-tight text-white">Rookery</span>
        </NavLink>

        <nav className="flex flex-1 flex-col gap-1" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            if (item.locked) {
              return (
                <button
                  key={item.label}
                  type="button"
                  disabled
                  title={`${item.label} — ${comingSoonTooltip}`}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-3 text-[15px] font-extrabold text-[#7d889c] opacity-60"
                >
                  <span className="flex min-w-0 items-center gap-3">
                    <Icon className="h-5.5 w-5.5 shrink-0 text-[#7d889c]" strokeWidth={2.2} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#181b22] px-1.5 py-0.5 text-[10px] font-bold text-[#8d99ae]">
                    <Lock className="h-2.5 w-2.5" />
                    <span>{soonLabel}</span>
                  </span>
                </button>
              );
            }
            return (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.end}
                className={({ isActive }) => {
                  const active = isNavItemActive(item.matchKind, isActive);
                  return `flex items-center gap-3 rounded-xl px-3 py-3 text-[15px] font-extrabold transition ${
                    active
                      ? 'bg-[#2e3442] text-white shadow-[0_3px_0_rgba(0,0,0,0.28)]'
                      : 'text-[#c2cbd9] hover:bg-[#2a303d] hover:text-white'
                  }`;
                }}
              >
                <Icon className="h-6 w-6 shrink-0" style={{ color: item.color }} strokeWidth={2.4} />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-4 flex flex-col gap-2.5 border-t border-white/8 pt-4">
          <button
            type="button"
            onClick={() => setCoachPickerOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-xl bg-[#1b1f27] p-2 text-left transition hover:bg-[#2a3140]"
          >
            <CoachAvatar size="xs" />
            <span className="min-w-0 flex-1 truncate text-sm font-black text-white">
              {coachName}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#7c879b]" />
          </button>

          <button
            type="button"
            disabled
            title={`${t.header.coachBtn} — ${comingSoonTooltip}`}
            className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#1b1f27] px-3 py-2.5 text-sm font-extrabold text-[#7d889c] opacity-60"
          >
            <span className="flex min-w-0 items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#7d889c]" />
              <span className="truncate">{t.header.coachBtn}</span>
            </span>
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-[#242934] px-1.5 py-0.5 text-[10px] font-bold text-[#8d99ae]">
              <Lock className="h-2.5 w-2.5" />
              <span>{soonLabel}</span>
            </span>
          </button>

          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#181b22] p-1">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLang(l.id)}
                className={`rounded-lg py-1.5 text-xs font-black transition ${
                  lang === l.id
                    ? 'bg-[#2e3442] text-white shadow-xs'
                    : 'text-[#8e9ab0] hover:text-white'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Mobile Topbar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/8 bg-[#222630] px-4 py-2.5 md:hidden">
        <NavLink to="/" className="flex items-center gap-2.5">
          <RookeryLogoMark size={34} />
          <span className="text-lg font-black tracking-tight">Rookery</span>
        </NavLink>

        <div className="flex items-center gap-2">
          <CoachAvatar size="xs" interactive />
          <button
            type="button"
            disabled
            className="inline-flex h-8 items-center gap-1 rounded-lg bg-[#1b1f27] px-2 text-[11px] font-extrabold text-[#7d889c] opacity-60"
            aria-label={`${t.header.coachBtn} — ${comingSoonTooltip}`}
            title={`${t.header.coachBtn} — ${comingSoonTooltip}`}
          >
            <Lock className="h-3 w-3" />
            <span>AI</span>
          </button>
          <div className="flex rounded-lg bg-[#181b22] p-0.5">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLang(l.id)}
                className={`rounded-md px-2 py-1 text-[11px] font-extrabold ${
                  lang === l.id ? 'bg-[#2e3442] text-white' : 'text-[#98a4b8]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="min-w-0 flex-1 pb-20 md:pb-0">
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 bg-[#222630] px-1 py-1.5 md:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          if (item.locked) {
            return (
              <button
                key={item.label}
                type="button"
                disabled
                title={`${item.label} — ${comingSoonTooltip}`}
                className="flex flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-extrabold text-[#6c768a] opacity-55"
              >
                <span className="relative">
                  <Icon className="h-5 w-5" strokeWidth={2.2} />
                  <Lock className="absolute -top-1 -right-1.5 h-2.5 w-2.5 text-[#8d99ae]" />
                </span>
                <span className="truncate">{item.label}</span>
              </button>
            );
          }
          return (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.end}
              className={({ isActive }) => {
                const active = isNavItemActive(item.matchKind, isActive);
                return `flex flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-extrabold ${
                  active ? 'text-white' : 'text-[#98a4b8]'
                }`;
              }}
            >
              {({ isActive }) => {
                const active = isNavItemActive(item.matchKind, isActive);
                return (
                  <>
                    <Icon
                      className="h-5 w-5"
                      style={{ color: active ? item.color : undefined }}
                      strokeWidth={2.4}
                    />
                    <span className="truncate">{item.label}</span>
                  </>
                );
              }}
            </NavLink>
          );
        })}
      </nav>

      <CoachPickerModal />
    </div>
  );
}
