import { create } from 'zustand';
import { ENABLED_COACH_IDS } from '../data/coaches';
import type { ActiveCourseTrack, CoachId, CoachMode, Lang, TreeViewMode } from '../types/chess';

const LANG_KEY = 'rookery_lang';
const COACH_ID_KEY = 'rookery_coach_id';
const COACH_MODE_KEY = 'rookery_coach_mode';
const BYOK_PROVIDER_KEY = 'rookery_byok_provider';
const BYOK_KEY_STORAGE = 'rookery_byok_key';
const TREE_MODE_KEY = 'rookery_tree_mode_v4';
const ACTIVE_TRACK_KEY = 'rookery_active_track_v1';

function readTrackStorage(): ActiveCourseTrack | null {
  try {
    const raw = localStorage.getItem(ACTIVE_TRACK_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ActiveCourseTrack>;
    if (
      typeof parsed.familyId === 'string' &&
      (parsed.side === 'white' || parsed.side === 'black') &&
      typeof parsed.variationId === 'string'
    ) {
      return {
        familyId: parsed.familyId,
        side: parsed.side,
        variationId: parsed.variationId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function readStorage<T extends string>(key: string, fallback: T, allowed?: readonly T[]): T {
  try {
    const raw = localStorage.getItem(key) as T | null;
    if (!raw) return fallback;
    if (allowed && !allowed.includes(raw)) return fallback;
    return raw;
  } catch {
    return fallback;
  }
}

export type ByokProvider = 'gemini' | 'openai' | 'claude' | 'ollama';

interface PromptContext {
  openingName: string;
  fen: string;
  pgn: string;
  bestSan?: string;
  evalText?: string;
}

interface AppState {
  lang: Lang;
  coachId: CoachId;
  coachMode: CoachMode;
  byokProvider: ByokProvider;
  byokKey: string;
  treeViewMode: TreeViewMode;
  coachModalOpen: boolean;
  coachPickerOpen: boolean;
  lastFamilyId: string;
  activeTrack: ActiveCourseTrack | null;
  promptContext: PromptContext | null;

  setLang: (lang: Lang) => void;
  setCoachId: (coachId: CoachId) => void;
  setCoachMode: (mode: CoachMode) => void;
  setByokProvider: (provider: ByokProvider) => void;
  setByokKey: (key: string) => void;
  setTreeViewMode: (mode: TreeViewMode) => void;
  setCoachModalOpen: (open: boolean) => void;
  setCoachPickerOpen: (open: boolean) => void;
  setLastFamilyId: (familyId: string) => void;
  setActiveTrack: (track: ActiveCourseTrack) => void;
  setPromptContext: (ctx: PromptContext | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  lang: readStorage<Lang>(LANG_KEY, 'ru', ['en', 'uk', 'ru']),
  coachId: readStorage<CoachId>(COACH_ID_KEY, 'mikhail', ENABLED_COACH_IDS),
  coachMode: readStorage<CoachMode>(COACH_MODE_KEY, 'builtin', ['builtin', 'byok', 'chat']),
  byokProvider: readStorage<ByokProvider>(BYOK_PROVIDER_KEY, 'gemini', ['gemini', 'openai', 'claude', 'ollama']),
  byokKey: readStorage<string>(BYOK_KEY_STORAGE, ''),
  treeViewMode: readStorage<TreeViewMode>(TREE_MODE_KEY, 'list', ['list', 'graph']),
  coachModalOpen: false,
  coachPickerOpen: false,
  lastFamilyId: readStorage<string>('rookery_last_family', 'sicilian-defense'),
  activeTrack: readTrackStorage(),
  promptContext: null,

  setLang: (lang) => {
    try { localStorage.setItem(LANG_KEY, lang); } catch { /* ignore */ }
    set({ lang });
  },
  setCoachId: (coachId) => {
    const safeCoachId: CoachId = ENABLED_COACH_IDS.includes(coachId) ? coachId : 'mikhail';
    try { localStorage.setItem(COACH_ID_KEY, safeCoachId); } catch { /* ignore */ }
    set({ coachId: safeCoachId });
  },
  setCoachMode: (coachMode) => {
    try { localStorage.setItem(COACH_MODE_KEY, coachMode); } catch { /* ignore */ }
    set({ coachMode });
  },
  setByokProvider: (byokProvider) => {
    try { localStorage.setItem(BYOK_PROVIDER_KEY, byokProvider); } catch { /* ignore */ }
    set({ byokProvider });
  },
  setByokKey: (byokKey) => {
    try { localStorage.setItem(BYOK_KEY_STORAGE, byokKey.trim()); } catch { /* ignore */ }
    set({ byokKey: byokKey.trim() });
  },
  setTreeViewMode: (treeViewMode) => {
    try { localStorage.setItem(TREE_MODE_KEY, treeViewMode); } catch { /* ignore */ }
    set({ treeViewMode });
  },
  setCoachModalOpen: (coachModalOpen) => set({ coachModalOpen }),
  setCoachPickerOpen: (coachPickerOpen) => set({ coachPickerOpen }),
  setLastFamilyId: (lastFamilyId) => {
    try { localStorage.setItem('rookery_last_family', lastFamilyId); } catch { /* ignore */ }
    set({ lastFamilyId });
  },
  setActiveTrack: (track) => {
    try {
      localStorage.setItem(ACTIVE_TRACK_KEY, JSON.stringify(track));
      localStorage.setItem('rookery_last_family', track.familyId);
    } catch { /* ignore */ }
    set({ activeTrack: track, lastFamilyId: track.familyId });
  },
  setPromptContext: (promptContext) => set({ promptContext }),
}));
