#!/usr/bin/env node
/**
 * Generates crisp anti-aliased RGBA PNG icons for the Rookery PWA
 * (192x192, 512x512, and 180x180 Apple Touch Icon) matching public/favicon.svg.
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'public', 'icons');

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
  if (x >= 17 && x <= 47 && y >= 42 && y <= 48) return true;
  if (y >= 24 && y <= 39) {
    const t = (y - 24) / 15;
    const left = 23 - 2 * t;
    const right = 41 + 2 * t;
    if (x >= left && x <= right) return true;
  }
  if (x >= 19 && x <= 45 && y >= 16 && y <= 21) return true;
  if (y >= 12 && y <= 16) {
    if ((x >= 19 && x <= 25) || (x >= 29 && x <= 35) || (x >= 39 && x <= 45)) {
      return true;
    }
  }
  return false;
}

function samplePixel(x64, y64, opaqueBg) {
  if (!opaqueBg && !insideRoundedRect(x64, y64, 64, 64, 16)) {
    return [0, 0, 0, 0];
  }
  if (opaqueBg && !insideRoundedRect(x64, y64, 64, 64, 16)) {
    return [27, 31, 39, 255]; // #1b1f27 safe backdrop for iOS Apple Touch Icon
  }
  if (insideRookGlyph(x64, y64)) {
    return [255, 255, 255, 255];
  }
  if (insideRoundedRect(x64, y64, 64, 58, 14)) {
    return [129, 182, 76, 255]; // #81b64c
  }
  return [92, 138, 49, 255]; // #5c8a31
}

function renderPng(size, opaqueBg = false) {
  const ss = size >= 512 ? 2 : 4;
  const stride = 1 + size * 4;
  const raw = Buffer.alloc(stride * size);

  for (let py = 0; py < size; py++) {
    const rowOff = py * stride;
    raw[rowOff] = 0;
    for (let px = 0; px < size; px++) {
      let rAcc = 0;
      let gAcc = 0;
      let bAcc = 0;
      let aAcc = 0;

      for (let sy = 0; sy < ss; sy++) {
        const y64 = ((py + (sy + 0.5) / ss) / size) * 64;
        for (let sx = 0; sx < ss; sx++) {
          const x64 = ((px + (sx + 0.5) / ss) / size) * 64;
          const [r, g, b, a] = samplePixel(x64, y64, opaqueBg);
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
  ihdr[8] = 8;
  ihdr[9] = 6;
  const idat = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'icon-192.png'), renderPng(192, false));
fs.writeFileSync(path.join(OUT_DIR, 'icon-512.png'), renderPng(512, false));
fs.writeFileSync(path.join(OUT_DIR, 'apple-touch-icon.png'), renderPng(180, true));
console.log('[build:pwa-icons] Generated icon-192.png, icon-512.png, and apple-touch-icon.png');
