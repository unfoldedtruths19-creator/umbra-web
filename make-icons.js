// Generates PWA icons (192, 512) — pure Node, no deps.
// Dark rounded-square tile + cyan "U" monogram.
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

function crc32(buf) {
  let table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function makePng(size) {
  const px = Buffer.alloc(size * size * 4); // RGBA
  const cx = size / 2;
  const cy = size / 2;

  // Rounded-rect tile (maskable safe zone ~80% radius)
  const rad = size * 0.22;
  const half = size * 0.5;
  const inset = size * 0.04;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      // Distance to rounded rect (tile) — full-bleed dark
      const nx = Math.max(Math.abs(x - cx) - (half - rad - inset), 0);
      const ny = Math.max(Math.abs(y - cy) - (half - rad - inset), 0);
      const d = Math.sqrt(nx * nx + ny * ny);
      const a = Math.max(0, Math.min(1, rad - d + 0.5));

      // Background: dark #0B0E14 with subtle violet tint
      px[i] = 0x0b;
      px[i + 1] = 0x0e;
      px[i + 2] = 0x14;
      px[i + 3] = Math.round(a * 255);
    }
  }

  // Cyan ring
  const ringR = size * 0.36;
  const ringW = size * 0.045;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (Math.abs(dist - ringR) <= ringW) {
        const i = (y * size + x) * 4;
        const t = (dist - (ringR - ringW)) / (2 * ringW);
        const r = Math.round(0 + (123 - 0) * t);
        const g = Math.round(212 + (97 - 212) * t);
        const b = Math.round(255 + (255 - 255) * t);
        px[i] = r;
        px[i + 1] = g;
        px[i + 2] = b;
        px[i + 3] = 255;
      }
    }
  }

  // "U" monogram
  const uW = size * 0.20;   // bar thickness
  const uH = size * 0.34;   // total height
  const uTop = cy - uH / 2;
  const uLeft = cx - uW / 2 - uW;
  const uRight = cx + uW / 2;
  const uBottom = uTop + uH;
  const uInset = uW * 0.9; // inner width of the U

  for (let y = Math.floor(uTop); y < uBottom; y++) {
    for (let x = 0; x < size; x++) {
      const inLeft = x >= uLeft && x < uLeft + uW;
      const inRight = x >= uRight && x < uRight + uW;
      const inBottom = y >= uBottom - uW && x >= uLeft + uInset && x < uRight - uInset;
      if (inLeft || inRight || inBottom) {
        const i = (y * size + x) * 4;
        px[i] = 0xe8;
        px[i + 1] = 0xfb;
        px[i + 2] = 0xff;
        px[i + 3] = 255;
      }
    }
  }

  // Encode PNG
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // color type RGBA
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter none
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

const outDir = path.join(__dirname, 'icons');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

for (const size of [192, 512]) {
  const p = path.join(outDir, `icon-${size}.png`);
  fs.writeFileSync(p, makePng(size));
  console.log(`Wrote ${p}`);
}
