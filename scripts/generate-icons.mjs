// Generates Luna's PWA icons as PNGs with no dependencies (pure Node + zlib).
// Run: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');
mkdirSync(join(root, 'icons'), { recursive: true });

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgba) {
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const ROSE = hex('#d99aa4');
const LAV = hex('#ab98d2');
const CREAM = hex('#fff8f1');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/**
 * Render an icon. All geometry is in unit coordinates (0..1).
 * @param {object} o
 * @param {number} o.size
 * @param {number} o.radius   corner radius of the background (0 = full bleed)
 * @param {number} o.scale    size of the moon relative to the icon
 * @param {boolean} [o.mono]  white moon on transparent (notification badge)
 */
function render({ size, radius, scale, mono = false }) {
  const SS = 4; // supersampling
  const out = Buffer.alloc(size * size * 4);
  const R = 0.3 * scale; // moon radius
  const cx = 0.5, cy = 0.5;
  const cutX = cx + R * 0.48, cutY = cy - R * 0.32, cutR = R * 0.86;
  const inRoundRect = (x, y) => {
    if (radius === 0) return true;
    const r = radius;
    const qx = Math.max(Math.abs(x - 0.5) - (0.5 - r), 0);
    const qy = Math.max(Math.abs(y - 0.5) - (0.5 - r), 0);
    return qx * qx + qy * qy <= r * r;
  };
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let bgA = 0, moonA = 0;
      const col = [0, 0, 0];
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const x = (px + (sx + 0.5) / SS) / size;
          const y = (py + (sy + 0.5) / SS) / size;
          const inBg = !mono && inRoundRect(x, y);
          const inMoon = (x - cx) ** 2 + (y - cy) ** 2 <= R * R && (x - cutX) ** 2 + (y - cutY) ** 2 > cutR * cutR;
          if (inBg) {
            bgA++;
            const g = mix(ROSE, LAV, Math.min(1, Math.max(0, (x + y) / 2)));
            const c = inMoon ? CREAM : g;
            col[0] += c[0]; col[1] += c[1]; col[2] += c[2];
          } else if (inMoon) {
            moonA++;
          }
        }
      }
      const i = (py * size + px) * 4;
      const n = SS * SS;
      if (mono) {
        out[i] = out[i + 1] = out[i + 2] = 255;
        out[i + 3] = Math.round((moonA / n) * 255);
      } else if (bgA) {
        out[i] = Math.round(col[0] / bgA);
        out[i + 1] = Math.round(col[1] / bgA);
        out[i + 2] = Math.round(col[2] / bgA);
        out[i + 3] = Math.round((bgA / n) * 255);
      }
    }
  }
  return png(size, out);
}

const files = {
  'icons/icon-192.png': render({ size: 192, radius: 0.22, scale: 1 }),
  'icons/icon-512.png': render({ size: 512, radius: 0.22, scale: 1 }),
  // Maskable: full-bleed background, moon kept well inside the 80% safe zone.
  'icons/icon-maskable-512.png': render({ size: 512, radius: 0, scale: 0.78 }),
  'apple-touch-icon.png': render({ size: 180, radius: 0, scale: 0.9 }),
  'icons/badge-96.png': render({ size: 96, radius: 0, scale: 1.25, mono: true }),
};
for (const [name, buf] of Object.entries(files)) {
  writeFileSync(join(root, name), buf);
  console.log(`wrote public/${name} (${buf.length} bytes)`);
}

writeFileSync(
  join(root, 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d99aa4"/><stop offset="1" stop-color="#ab98d2"/></linearGradient>
  <mask id="m"><rect width="64" height="64" fill="#fff"/><circle cx="41.2" cy="25.9" r="16.5" fill="#000"/></mask></defs>
  <rect width="64" height="64" rx="14" fill="url(#g)"/>
  <circle cx="32" cy="32" r="19.2" fill="#fff8f1" mask="url(#m)"/>
</svg>
`,
);
console.log('wrote public/favicon.svg');
