// Original geometric icon for dictation-box: warm paper card, deep slate-green
// Tianzige (cross-grid writing box) frame, dashed crosshairs, and a vermilion check/ring mark.
import { deflateSync, crc32 } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

function number(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n);
  return b;
}
function chunk(type, data) {
  const input = Buffer.concat([Buffer.from(type), data]);
  return Buffer.concat([number(data.length), input, number(crc32(input))]);
}
function blend(bg, fg, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  const r = Math.round(((bg >> 16) & 255) * (1 - a) + ((fg >> 16) & 255) * a);
  const g = Math.round(((bg >> 8) & 255) * (1 - a) + ((fg >> 8) & 255) * a);
  const b = Math.round((bg & 255) * (1 - a) + (fg & 255) * a);
  return (r << 16) | (g << 8) | b;
}
function roundRectSdf(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ox = Math.max(qx, 0);
  const oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderIcon(n) {
  const bg = 0x2f5b4a;       // Classic blackboard forest green
  const paper = 0xfaf7ef;    // Warm Xuan paper card
  const ink = 0x24302a;      // Deep pine ink
  const grid = 0xc9beaa;     // Soft calligraphy grid line
  const vermilion = 0xb85233; // Red grading pen mark

  const data = Buffer.alloc((n * 3 + 1) * n);
  const c = n / 2;
  const cardHalf = n * 0.34;
  const cardR = n * 0.065;
  const boxHalf = n * 0.245;
  const strokeW = Math.max(1.2, n * 0.014);
  const dashLen = n * 0.04;
  const dashPeriod = n * 0.072;

  for (let y = 0; y < n; y++) {
    const row = y * (n * 3 + 1);
    data[row] = 0;
    for (let x = 0; x < n; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let col = bg;

      // Subtle inner warm paper sheet
      const cardD = roundRectSdf(px, py, c, c, cardHalf, cardHalf, cardR);
      if (cardD < 1.0) {
        col = blend(col, paper, 0.5 - cardD);
      }

      // Outer Tianzige border
      const boxD = Math.abs(roundRectSdf(px, py, c, c, boxHalf, boxHalf, n * 0.02));
      if (boxD < strokeW + 0.7 && cardD < 0) {
        const a = Math.max(0, Math.min(1, strokeW + 0.5 - boxD));
        col = blend(col, ink, a * 0.85);
      }

      // Dashed crosshairs inside box
      const inside = Math.abs(px - c) < boxHalf - strokeW && Math.abs(py - c) < boxHalf - strokeW;
      if (inside) {
        const dx = Math.abs(px - c);
        const dy = Math.abs(py - c);
        const hLine = dy < strokeW * 0.55 && ((px - (c - boxHalf)) % dashPeriod) < dashLen;
        const vLine = dx < strokeW * 0.55 && ((py - (c - boxHalf)) % dashPeriod) < dashLen;
        if (hLine || vLine) {
          col = blend(col, grid, 0.85);
        }
      }

      // Minimalist sound wave arcs (right/top-right feel) + vermilion ring accent in lower-left/center
      // Red pen grading circle around a crisp dark dot (represents marking dictation)
      const ringCx = c - n * 0.04;
      const ringCy = c + n * 0.03;
      const ringR = n * 0.115;
      const ringDist = Math.abs(Math.hypot(px - ringCx, py - ringCy) - ringR);
      if (ringDist < strokeW * 1.15) {
        col = blend(col, vermilion, Math.max(0, Math.min(1, strokeW * 1.1 - ringDist)));
      }

      // Minimalist speech broadcast arcs on top-right inside paper
      const waveCx = c + n * 0.02;
      const waveCy = c - n * 0.03;
      const wx = px - waveCx;
      const wy = py - waveCy;
      if (wx > -n * 0.01 && wy < n * 0.01 && wx >= -wy * 0.15) {
        const wr = Math.hypot(wx, wy);
        for (const targetR of [n * 0.105, n * 0.165]) {
          const wd = Math.abs(wr - targetR);
          if (wd < strokeW * 0.95 && wx > 0 && wy < 0) {
            col = blend(col, bg, Math.max(0, Math.min(1, strokeW * 0.95 - wd)));
          }
        }
      }

      // Clean center acoustic dot
      const dotD = Math.hypot(px - (c - n * 0.04), py - (c + n * 0.03)) - n * 0.028;
      if (dotD < 1.0) {
        col = blend(col, ink, 0.5 - dotD);
      }

      data.writeUIntBE(col, row + 1 + x * 3, 3);
    }
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([number(n), number(n), Buffer.from([8, 2, 0, 0, 0])])),
    chunk('IDAT', deflateSync(data)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}

mkdirSync('icons', { recursive: true });
for (const n of [180, 192, 512]) {
  writeFileSync(`icons/app-${n}.png`, renderIcon(n));
}
console.log('Generated dictation-box icons (180, 192, 512).');
