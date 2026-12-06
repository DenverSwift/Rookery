import { NavLink, Outlet } from 'react-router-dom';
import { BookOpen, Flame, GitBranch, History, Puzzle, Sparkles } from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useT } from '../../i18n/useT';
import { AiCoachModal } from '../coach/AiCoachModal';
import type { Lang } from '../../types/chess';

const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'EN' },
  { id: 'uk', label: 'UK' },
  { id: 'ru', label: 'RU' },
];

export function AppShell() {
  const t = useT();
  const { lang, setLang, setCoachModalOpen, lastFamilyId } = useAppStore();

  const navItems = [
    { to: '/', label: t.nav.openings, icon: BookOpen, color: '#81b64c', end: true },
    { to: `/explore/${lastFamilyId || 'kings-gambit'}`, label: t.nav.explorer, icon: GitBranch, color: '#26c2a3', end: false },
    { to: '/train', label: t.nav.trainer, icon: Flame, color: '#ffa459', end: false },
    { to: '/puzzles', label: t.nav.puzzles, icon: Puzzle, color: '#4aa3ff', end: false },
    { to: '/review', label: t.nav.review, icon: History, color: '#c9965b', end: false },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[#1b1f27] text-white md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden w-56 shrink-0 flex-col border-r border-white/8 bg-[#242934] p-4 md:flex">
        <NavLink to="/" className="mb-6 flex items-center gap-3 px-1">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#81b64c] shadow-[0_3px_0_#5c8a31]">
            <svg width="24" height="24" viewBox="0 0 64 64" fill="#fff" aria-hidden="true">
              <path d="M16 50h32v-6H16v6zm4-9h24l-2-17H22l-2 17zm-1-20h26v-8h-5v4h-4v-4h-8v4h-4v-4h-5v8z" />
            </svg>
          </span>
          <span className="text-xl font-black tracking-tight text-white">Rookery</span>
        </NavLink>

        <nav className="flex flex-1 flex-col gap-1.5" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-extrabold transition ${
                    isActive
                      ? 'bg-[#2e3442] text-white shadow-[0_3px_0_rgba(0,0,0,0.28)]'
                      : 'text-[#98a4b8] hover:bg-[#2e3442]/60 hover:text-white'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition"
                      style={{
                        backgroundColor: isActive ? item.color : 'rgba(255,255,255,0.06)',
                        color: isActive ? '#fff' : item.color,
                      }}
                    >
                      <Icon className="h-4.5 w-4.5" strokeWidth={2.4} />
                    </span>
                    <span>{item.label}</span>
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="mt-4 flex flex-col gap-2.5 border-t border-white/8 pt-4">
          <button
            type="button"
            onClick={() => setCoachModalOpen(true)}
            className="btn-tactile btn-slate flex w-full items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm font-extrabold"
          >
            <Sparkles className="h-4 w-4 text-[#26c2a3]" />
            <span>{t.header.coachBtn}</span>
          </button>

          <div className="grid grid-cols-3 gap-1 rounded-xl bg-[#1b1f27] p-1">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLang(l.id)}
                className={`rounded-lg py-1.5 text-xs font-extrabold transition ${
                  lang === l.id
                    ? 'bg-[#2e3442] text-white shadow-xs'
                    : 'text-[#98a4b8] hover:text-white'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </aside>

      {/* Mobile Topbar */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/8 bg-[#242934] px-4 py-2.5 md:hidden">
        <NavLink to="/" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#81b64c] shadow-[0_2px_0_#5c8a31]">
            <svg width="19" height="19" viewBox="0 0 64 64" fill="#fff" aria-hidden="true">
              <path d="M16 50h32v-6H16v6zm4-9h24l-2-17H22l-2 17zm-1-20h26v-8h-5v4h-4v-4h-8v4h-4v-4h-5v8z" />
            </svg>
          </span>
          <span className="text-lg font-black tracking-tight">Rookery</span>
        </NavLink>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCoachModalOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#2e3442] text-[#26c2a3]"
            aria-label={t.header.coachBtn}
          >
            <Sparkles className="h-4 w-4" />
          </button>
          <div className="flex rounded-lg bg-[#1b1f27] p-0.5">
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
      <main className="min-w-0 flex-1 pb-20 md:pb-6">
        <Outlet />
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-white/10 bg-[#242934] px-1 py-1.5 md:hidden"
        aria-label="Mobile navigation"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center gap-1 rounded-xl py-1 text-[11px] font-extrabold ${
                  isActive ? 'text-white' : 'text-[#98a4b8]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icon
                    className="h-5 w-5"
                    style={{ color: isActive ? item.color : undefined }}
                    strokeWidth={2.4}
                  />
                  <span className="truncate">{item.label}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>

      <AiCoachModal />
    </div>
  );
}
