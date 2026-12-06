import type { Side } from '../types/chess';

const LESSON_STORAGE_PREFIX = 'rookery:lesson-progress:v1:';
const TRAINER_STORAGE_PREFIX = 'rookery:trainer-progress:v1:';

export interface LessonCheckpoint {
  stepIdx: number;
  maxStepIdx: number;
  totalSteps: number;
  cleanCount: number;
  quizCount: number;
  updatedAt: number;
}

export interface TrainerCheckpoint {
  lineId: string;
  stepIdx: number;
  recallPass: boolean;
  updatedAt: number;
}

function safeGetStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    /* ignore storage restrictions */
  }
  return null;
}

export function makeLessonCheckpointKey(
  kind: 'idea' | 'traps',
  familyId: string,
  variationId: string,
  side: Side,
): string {
  return `${kind}::${familyId}::${variationId}::${side}`;
}

export function loadLessonCheckpoint(key: string | undefined): LessonCheckpoint | null {
  if (!key) return null;
  const storage = safeGetStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(`${LESSON_STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LessonCheckpoint>;
    if (
      typeof parsed.stepIdx !== 'number' ||
      !Number.isFinite(parsed.stepIdx) ||
      parsed.stepIdx < 0
    ) {
      return null;
    }
    return {
      stepIdx: Math.floor(parsed.stepIdx),
      maxStepIdx:
        typeof parsed.maxStepIdx === 'number' && Number.isFinite(parsed.maxStepIdx)
          ? Math.max(Math.floor(parsed.stepIdx), Math.floor(parsed.maxStepIdx))
          : Math.floor(parsed.stepIdx),
      totalSteps:
        typeof parsed.totalSteps === 'number' && parsed.totalSteps > 0
          ? Math.floor(parsed.totalSteps)
          : 0,
      cleanCount: typeof parsed.cleanCount === 'number' && parsed.cleanCount >= 0 ? Math.floor(parsed.cleanCount) : 0,
      quizCount: typeof parsed.quizCount === 'number' && parsed.quizCount >= 0 ? Math.floor(parsed.quizCount) : 0,
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveLessonCheckpoint(
  key: string | undefined,
  data: Omit<LessonCheckpoint, 'updatedAt'>,
): void {
  if (!key) return;
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    const payload: LessonCheckpoint = {
      stepIdx: Math.max(0, Math.floor(data.stepIdx)),
      maxStepIdx: Math.max(Math.floor(data.stepIdx), Math.floor(data.maxStepIdx)),
      totalSteps: Math.max(1, Math.floor(data.totalSteps)),
      cleanCount: Math.max(0, Math.floor(data.cleanCount)),
      quizCount: Math.max(0, Math.floor(data.quizCount)),
      updatedAt: Date.now(),
    };
    storage.setItem(`${LESSON_STORAGE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    /* ignore quota errors */
  }
}

export function clearLessonCheckpoint(key: string | undefined): void {
  if (!key) return;
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.removeItem(`${LESSON_STORAGE_PREFIX}${key}`);
  } catch {
    /* ignore */
  }
}

export function makeTrainerCheckpointKey(
  scope: string,
  familyId: string,
  variationId: string,
  side: Side,
): string {
  return `${scope || 'learn'}::${familyId}::${variationId}::${side}`;
}

export function loadTrainerCheckpoint(key: string | undefined): TrainerCheckpoint | null {
  if (!key) return null;
  const storage = safeGetStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(`${TRAINER_STORAGE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TrainerCheckpoint>;
    if (
      typeof parsed.lineId !== 'string' ||
      !parsed.lineId ||
      typeof parsed.stepIdx !== 'number' ||
      !Number.isFinite(parsed.stepIdx) ||
      parsed.stepIdx < 0
    ) {
      return null;
    }
    return {
      lineId: parsed.lineId,
      stepIdx: Math.floor(parsed.stepIdx),
      recallPass: Boolean(parsed.recallPass),
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveTrainerCheckpoint(
  key: string | undefined,
  data: Omit<TrainerCheckpoint, 'updatedAt'>,
): void {
  if (!key || !data.lineId) return;
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    const payload: TrainerCheckpoint = {
      lineId: data.lineId,
      stepIdx: Math.max(0, Math.floor(data.stepIdx)),
      recallPass: Boolean(data.recallPass),
      updatedAt: Date.now(),
    };
    storage.setItem(`${TRAINER_STORAGE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    /* ignore quota errors */
  }
}

export function clearTrainerCheckpoint(key: string | undefined): void {
  if (!key) return;
  const storage = safeGetStorage();
  if (!storage) return;
  try {
    storage.removeItem(`${TRAINER_STORAGE_PREFIX}${key}`);
  } catch {
    /* ignore */
  }
}
