import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export interface CustomSelectOption {
  value: string;
  label: string;
  badge?: string;
  searchText?: string;
  disabled?: boolean;
}

export type CustomSelectAccent = 'green' | 'blue' | 'amber' | 'red' | 'purple';

interface CustomSelectProps {
  value: string;
  options: CustomSelectOption[];
  onChange: (value: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  searchPlaceholder?: string;
  searchable?: boolean;
  hideTriggerBadge?: boolean;
  accent?: CustomSelectAccent;
  className?: string;
}

export function CustomSelect({
  value,
  options,
  onChange,
  ariaLabel,
  placeholder = '',
  searchPlaceholder = 'Поиск...',
  searchable,
  hideTriggerBadge = false,
  accent = 'green',
  className = '',
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const showSearch = searchable ?? options.length > 10;
  const selected = useMemo(() => options.find((o) => o.value === value) ?? null, [options, value]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => {
      const hay = `${o.label} ${o.badge ?? ''} ${o.searchText ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [options, query]);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // Focus search input and scroll selected option into view when opened
  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const selIndex = options.findIndex((o) => o.value === value);
    setHighlightedIdx(selIndex >= 0 ? selIndex : 0);

    window.setTimeout(() => {
      if (showSearch) {
        inputRef.current?.focus();
      }
      const activeEl = listRef.current?.querySelector('[data-selected="true"]') as HTMLElement | null;
      activeEl?.scrollIntoView({ block: 'nearest' });
    }, 0);
  }, [open, options, showSearch, value]);

  const handleSelect = (opt: CustomSelectOption) => {
    if (opt.disabled) return;
    onChange(opt.value);
    setOpen(false);
  };

  const handleKeyNav = (e: React.KeyboardEvent) => {
    if (!open) {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown') {
        e.preventDefault();
        setOpen(true);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIdx((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filtered[highlightedIdx];
      if (target) handleSelect(target);
    }
  };

  const ACCENT_STYLES: Record<
    CustomSelectAccent,
    { border: string; selectedBg: string; check: string; badge: string; focusRing: string }
  > = {
    green: {
      border: 'border-[#81b64c]',
      selectedBg: 'bg-[#81b64c]/18 text-white',
      check: 'text-[#81b64c]',
      badge: 'bg-[#81b64c]/20 text-[#b0ec74]',
      focusRing: 'focus:ring-[#81b64c]',
    },
    blue: {
      border: 'border-[#4aa3ff]',
      selectedBg: 'bg-[#4aa3ff]/18 text-white',
      check: 'text-[#4aa3ff]',
      badge: 'bg-[#4aa3ff]/18 text-[#8dc7ff]',
      focusRing: 'focus:ring-[#4aa3ff]',
    },
    amber: {
      border: 'border-[#f7c631]',
      selectedBg: 'bg-[#f7c631]/18 text-white',
      check: 'text-[#f7c631]',
      badge: 'bg-[#f7c631]/18 text-[#fad864]',
      focusRing: 'focus:ring-[#f7c631]',
    },
    red: {
      border: 'border-[#fa412d]',
      selectedBg: 'bg-[#fa412d]/18 text-white',
      check: 'text-[#fa412d]',
      badge: 'bg-[#fa412d]/18 text-[#ff8a7d]',
      focusRing: 'focus:ring-[#fa412d]',
    },
    purple: {
      border: 'border-[#a855f7]',
      selectedBg: 'bg-[#a855f7]/20 text-white',
      check: 'text-[#a855f7]',
      badge: 'bg-[#a855f7]/20 text-[#cf9eff]',
      focusRing: 'focus:ring-[#a855f7]',
    },
  };

  const accentStyle = ACCENT_STYLES[accent];
  const accentBorder = accentStyle.border;
  const accentSelectedBg = accentStyle.selectedBg;
  const accentCheck = accentStyle.check;
  const accentBadge = accentStyle.badge;
  const accentFocusRing = accentStyle.focusRing;

  return (
    <div ref={rootRef} className={`relative ${className}`} onKeyDown={handleKeyNav}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-xl border-2 bg-[#2e3442] px-3.5 py-2.5 text-left text-[15px] font-black text-white shadow-[0_3px_0_rgba(0,0,0,0.28)] transition hover:bg-[#353d4e] focus:outline-none ${
          open ? accentBorder : 'border-transparent'
        }`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <span className="min-w-0 truncate">{selected?.label || placeholder}</span>
          {!hideTriggerBadge && selected?.badge && (
            <span
              className={`max-w-[42%] shrink-0 truncate rounded-md px-2 py-0.5 font-mono text-xs font-extrabold ${accentBadge}`}
            >
              {selected.badge}
            </span>
          )}
        </span>
        <ChevronDown
          className={`h-4.5 w-4.5 shrink-0 text-[#98a4b8] transition-transform duration-150 ${
            open ? 'rotate-180 text-white' : ''
          }`}
          strokeWidth={2.8}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl bg-[#202530] shadow-[0_18px_44px_rgba(0,0,0,0.68)]"
        >
          {showSearch && (
            <div className="border-b border-white/8 p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#8894aa]" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIdx(0);
                  }}
                  placeholder={searchPlaceholder}
                  className={`w-full rounded-xl bg-[#161921] py-2 pr-8 pl-9 text-sm font-bold text-white placeholder:text-[#748096] focus:outline-none focus:ring-2 ${accentFocusRing}`}
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-md p-0.5 text-[#8894aa] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div ref={listRef} className="max-h-72 overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs font-extrabold text-[#7d889e]">—</div>
            ) : (
              filtered.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIdx;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    disabled={opt.disabled}
                    aria-selected={isSelected}
                    data-selected={isSelected ? 'true' : undefined}
                    onMouseEnter={() => {
                      if (!opt.disabled) setHighlightedIdx(idx);
                    }}
                    onClick={() => handleSelect(opt)}
                    className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-left text-[14.5px] font-extrabold transition ${
                      opt.disabled
                        ? 'cursor-not-allowed text-[#606b7f] opacity-55'
                        : isSelected
                          ? `${accentSelectedBg} cursor-pointer`
                          : isHighlighted
                            ? 'cursor-pointer bg-[#2e3442] text-white'
                            : 'cursor-pointer text-[#d3dce9] hover:bg-[#2e3442] hover:text-white'
                    }`}
                  >
                    <span className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="truncate">{opt.label}</span>
                      {opt.badge && (
                        <span
                          className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11.5px] font-extrabold ${
                            isSelected ? accentBadge : 'bg-black/25 text-[#98a4b8]'
                          }`}
                        >
                          {opt.badge}
                        </span>
                      )}
                    </span>
                    {isSelected && <Check className={`h-4.5 w-4.5 shrink-0 ${accentCheck}`} strokeWidth={3} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
