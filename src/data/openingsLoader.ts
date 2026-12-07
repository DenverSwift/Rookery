import { assetUrl } from '../utils/assetUrl';
import type { OpeningFamilyTree, OpeningsIndexPayload } from '../types/chess';

let indexPromise: Promise<OpeningsIndexPayload> | null = null;
const treeCache = new Map<string, Promise<OpeningFamilyTree>>();
const resolvedTreeCache = new Map<string, OpeningFamilyTree>();

export function loadOpeningsIndex(): Promise<OpeningsIndexPayload> {
  if (!indexPromise) {
    indexPromise = fetch(assetUrl('data/openings-index.json')).then((res) => {
      if (!res.ok) throw new Error(`Failed to load openings index (${res.status})`);
      return res.json() as Promise<OpeningsIndexPayload>;
    });
  }
  return indexPromise;
}

export function getCachedFamilyTree(familyId: string): OpeningFamilyTree | null {
  const safeId = familyId.trim().toLowerCase();
  return resolvedTreeCache.get(safeId) ?? null;
}

export function loadFamilyTree(familyId: string): Promise<OpeningFamilyTree> {
  const safeId = familyId.trim().toLowerCase();
  const resolved = resolvedTreeCache.get(safeId);
  if (resolved) return Promise.resolve(resolved);

  if (!treeCache.has(safeId)) {
    const p = fetch(assetUrl(`data/trees/${encodeURIComponent(safeId)}.json`))
      .then((res) => {
        if (!res.ok) throw new Error(`Opening "${safeId}" not found (${res.status})`);
        return res.json() as Promise<OpeningFamilyTree>;
      })
      .then((data) => {
        resolvedTreeCache.set(safeId, data);
        return data;
      })
      .catch((err) => {
        treeCache.delete(safeId);
        throw err;
      });
    treeCache.set(safeId, p);
  }
  return treeCache.get(safeId)!;
}

export function prefetchFamilyTree(familyId: string): void {
  const safeId = familyId.trim().toLowerCase();
  if (!safeId || resolvedTreeCache.has(safeId) || treeCache.has(safeId)) return;
  void loadFamilyTree(safeId).catch(() => {
    // Ignore background prefetch errors
  });
}
