/**
 * Resolves a public static asset path relative to Vite's BASE_URL so every JSON file,
 * piece SVG, coach avatar, and Stockfish WASM worker loads identically on localhost (`/`)
 * and GitHub Pages (`/Rookery/`).
 */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const cleanPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}${cleanPath}`;
}
