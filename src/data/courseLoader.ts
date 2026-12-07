import { assetUrl } from '../utils/assetUrl';
import type { CourseManifestJson, CoursePackageJson } from '../types/course';

let manifestPromise: Promise<CourseManifestJson> | null = null;
let resolvedManifest: CourseManifestJson | null = null;
const coursePromiseCache = new Map<string, Promise<CoursePackageJson | null>>();
const resolvedCourseCache = new Map<string, CoursePackageJson | null>();

const EMPTY_MANIFEST: CourseManifestJson = {
  schemaVersion: 1,
  updatedAt: '',
  families: {},
};

export function loadCoursesManifest(): Promise<CourseManifestJson> {
  if (resolvedManifest) return Promise.resolve(resolvedManifest);
  if (!manifestPromise) {
    manifestPromise = fetch(assetUrl('data/courses/manifest.json'))
      .then((res) => {
        if (!res.ok) return EMPTY_MANIFEST;
        return res.json() as Promise<CourseManifestJson>;
      })
      .then((data) => {
        resolvedManifest = data;
        return data;
      })
      .catch(() => {
        resolvedManifest = EMPTY_MANIFEST;
        return EMPTY_MANIFEST;
      });
  }
  return manifestPromise;
}

export function getCachedOpeningCourse(familyId: string): CoursePackageJson | null | undefined {
  return resolvedCourseCache.get(familyId.trim().toLowerCase());
}

/**
 * Lazily loads `public/data/courses/<familyId>.json` ONLY when present in `manifest.json`
 * so unbuilt openings never trigger redundant HTTP 404 console noise.
 */
export async function loadOpeningCourse(familyId: string): Promise<CoursePackageJson | null> {
  const safeId = familyId.trim().toLowerCase();
  if (!safeId) return null;
  if (resolvedCourseCache.has(safeId)) {
    return resolvedCourseCache.get(safeId) ?? null;
  }
  if (!coursePromiseCache.has(safeId)) {
    const p = loadCoursesManifest()
      .then((manifest) => {
        if (!manifest.families[safeId]) {
          resolvedCourseCache.set(safeId, null);
          return null;
        }
        return fetch(assetUrl(`data/courses/${encodeURIComponent(safeId)}.json`))
          .then((res) => {
            if (!res.ok) return null;
            return res.json() as Promise<CoursePackageJson>;
          })
          .then((data) => {
            resolvedCourseCache.set(safeId, data);
            return data;
          });
      })
      .catch(() => {
        resolvedCourseCache.set(safeId, null);
        return null;
      });
    coursePromiseCache.set(safeId, p);
  }
  return coursePromiseCache.get(safeId)!;
}
