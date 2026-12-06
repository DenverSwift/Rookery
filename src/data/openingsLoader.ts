import { assetUrl } from '../utils/assetUrl';
import type { OpeningFamilyTree, OpeningsIndexPayload } from '../types/chess';

let indexPromise: Promise<OpeningsIndexPayload> | null = null;
const treeCache = new Map<string, Promise<OpeningFamilyTree>>();

export function loadOpeningsIndex(): Promise<OpeningsIndexPayload> {
  if (!indexPromise) {
    indexPromise = fetch(assetUrl('data/openings-index.json')).then((res) => {
      if (!res.ok) throw new Error(`Failed to load openings index (${res.status})`);
      return res.json() as Promise<OpeningsIndexPayload>;
    });
  }
  return indexPromise;
}

export function loadFamilyTree(familyId: string): Promise<OpeningFamilyTree> {
  const safeId = familyId.trim().toLowerCase();
  if (!treeCache.has(safeId)) {
    const p = fetch(assetUrl(`data/trees/${encodeURIComponent(safeId)}.json`)).then((res) => {
      if (!res.ok) throw new Error(`Opening "${safeId}" not found (${res.status})`);
      return res.json() as Promise<OpeningFamilyTree>;
    });
    treeCache.set(safeId, p);
  }
  return treeCache.get(safeId)!;
}
