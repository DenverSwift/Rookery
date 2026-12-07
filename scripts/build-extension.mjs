#!/usr/bin/env node
/**
 * Builds and packages the Rookery MV3 browser extension:
 * 1. Generates crisp 4x-supersampled PNG icons (16, 48, 128) matching public/favicon.svg
 * 2. Validates extension/manifest.json and all referenced assets
 * 3. Copies the unpacked extension to dist-extension/unpacked/
 * 4. Packages a cross-platform store-ready dist-extension/rookery-extension.zip
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EXT_DIR = path.join(ROOT, 'extension');
const ICONS_DIR = path.join(EXT_DIR, 'icons');
const DIST_DIR = path.join(ROOT, 'dist-extension');
const UNPACKED_DIR = path.join(DIST_DIR, 'unpacked');

// Precompute IEEE 802.3 CRC-32 table (shared by PNG chunks & ZIP headers)
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function insideRoundedRect(x, y, w, h, r) {
  if (x < 0 || y < 0 || x > w || y > h) return false;
  const cx = x < r ? r : x > w - r ? w - r : x;
  const cy = y < r ? r : y > h - r ? h - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function insideRookGlyph(x, y) {
  // Base bar: M17 48h30v-6H17v6z -> x:[17,47], y:[42,48]
  if (x >= 17 && x <= 47 && y >= 42 && y <= 48) return true;

  // Tapered tower body: M21 39h22l-2-15H23l-2 15z -> y:[24,39]
  if (y >= 24 && y <= 39) {
    const t = (y - 24) / 15; // 0 at top (y=24), 1 at bottom (y=39)
    const left = 23 - 2 * t;
    const right = 41 + 2 * t;
    if (x >= left && x <= right) return true;
  }

  // Crown lower band: y:[16,21], x:[19,45]
  if (x >= 19 && x <= 45 && y >= 16 && y <= 21) return true;

  // Three crenellation merlons: y:[12,16], x in [19,25], [29,35], [39,45]
  if (y >= 12 && y <= 16) {
    if ((x >= 19 && x <= 25) || (x >= 29 && x <= 35) || (x >= 39 && x <= 45)) {
      return true;
    }
  }

  return false;
}

function sampleIconPixel(x64, y64) {
  if (!insideRoundedRect(x64, y64, 64, 64, 16)) {
    return [0, 0, 0, 0];
  }
  if (insideRookGlyph(x64, y64)) {
    return [255, 255, 255, 255];
  }
  if (insideRoundedRect(x64, y64, 64, 58, 14)) {
    return [129, 182, 76, 255]; // #81b64c
  }
  return [92, 138, 49, 255]; // #5c8a31
}

function renderRookeryPng(size) {
  const ss = 4; // 4x4 supersampling for crisp anti-aliased rounded corners & slopes
  const stride = 1 + size * 4;
  const raw = Buffer.alloc(stride * size);

  for (let py = 0; py < size; py++) {
    const rowOff = py * stride;
    raw[rowOff] = 0; // filter type None
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < ss; sy++) {
        const y64 = ((py + (sy + 0.5) / ss) / size) * 64;
        for (let sx = 0; sx < ss; sx++) {
          const x64 = ((px + (sx + 0.5) / ss) / size) * 64;
          const [r, g, b, a] = sampleIconPixel(x64, y64);
          const alpha = a / 255;
          rAcc += r * alpha;
          gAcc += g * alpha;
          bAcc += b * alpha;
          aAcc += alpha;
        }
      }

      const samples = ss * ss;
      const outA = Math.round((aAcc / samples) * 255);
      const outR = aAcc > 0 ? Math.round(rAcc / aAcc) : 0;
      const outG = aAcc > 0 ? Math.round(gAcc / aAcc) : 0;
      const outB = aAcc > 0 ? Math.round(bAcc / aAcc) : 0;

      const idx = rowOff + 1 + px * 4;
      raw[idx] = outR;
      raw[idx + 1] = outG;
      raw[idx + 2] = outB;
      raw[idx + 3] = outA;
    }
  }

  function makeChunk(type, data) {
    const typeBuf = Buffer.from(type, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(data.length, 0);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
    return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createZipBuffer(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name.replace(/\\/g, '/'), 'utf8');
    const rawData = entry.data;
    const compressed = zlib.deflateRawSync(rawData, { level: 9 });
    const checksum = crc32(rawData);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); // local file header signature
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0, 6); // flags
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(0, 10); // mod time
    local.writeUInt16LE(0, 12); // mod date
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(rawData.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28); // extra len

    localParts.push(local, nameBuf, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); // central dir signature
    central.writeUInt16LE(20, 4); // version made by
    central.writeUInt16LE(20, 6); // version needed
    central.writeUInt16LE(0, 8); // flags
    central.writeUInt16LE(8, 10); // deflate
    central.writeUInt16LE(0, 12); // mod time
    central.writeUInt16LE(0, 14); // mod date
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(rawData.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30); // extra len
    central.writeUInt16LE(0, 32); // comment len
    central.writeUInt16LE(0, 34); // disk number
    central.writeUInt16LE(0, 36); // internal attrs
    central.writeUInt32LE(0, 38); // external attrs
    central.writeUInt32LE(offset, 42); // relative offset

    centralParts.push(central, nameBuf);
    offset += local.length + nameBuf.length + compressed.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0); // EOCD signature
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

function main() {
  // 1. Generate icons
  fs.mkdirSync(ICONS_DIR, { recursive: true });
  for (const size of [16, 48, 128]) {
    const png = renderRookeryPng(size);
    fs.writeFileSync(path.join(ICONS_DIR, `icon-${size}.png`), png);
  }

  // 2. Validate manifest.json & collect all runtime files
  const manifestPath = path.join(EXT_DIR, 'manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.manifest_version !== 3) {
    throw new Error('manifest_version must be 3');
  }

  const requiredFiles = new Set([
    'manifest.json',
    'shared.js',
    'popup.html',
    'popup.css',
    'popup.js',
  ]);
  for (const iconPath of Object.values(manifest.icons || {})) {
    requiredFiles.add(iconPath);
  }
  for (const cs of manifest.content_scripts || []) {
    for (const f of cs.js || []) requiredFiles.add(f);
    for (const f of cs.css || []) requiredFiles.add(f);
  }

  for (const rel of requiredFiles) {
    const abs = path.join(EXT_DIR, rel);
    if (!fs.existsSync(abs)) {
      throw new Error(`Missing required extension asset: ${rel}`);
    }
  }

  // 3. Copy unpacked package into dist-extension/unpacked
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(UNPACKED_DIR, { recursive: true });

  const zipEntries = [];
  for (const rel of Array.from(requiredFiles).sort()) {
    const src = path.join(EXT_DIR, rel);
    const dst = path.join(UNPACKED_DIR, rel);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    const data = fs.readFileSync(src);
    fs.writeFileSync(dst, data);
    zipEntries.push({ name: rel, data });
  }

  // 4. Write distributable zip archive
  const zipPath = path.join(DIST_DIR, 'rookery-extension.zip');
  const zipBuf = createZipBuffer(zipEntries);
  fs.writeFileSync(zipPath, zipBuf);

  console.log(
    `[build:extension] Built v${manifest.version} (${zipEntries.length} files, ${(zipBuf.length / 1024).toFixed(1)} KB) -> ${path.relative(ROOT, zipPath)}`,
  );
}

main();
