// Kleiner QR-Code-Erzeuger ohne Abhängigkeiten: Byte-Modus, Fehlerkorrektur M, Version 1 bis 10 (bis 213 Zeichen).

const EC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]; // Prüfwörter je Block
const BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5];
const TOTAL = [0, 26, 44, 70, 100, 134, 172, 196, 242, 292, 346];
const ALIGN = [[], [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

function gmul(a, b) {
  let r = 0;
  for (let i = 7; i >= 0; i--) {
    r = (r << 1) ^ ((r >>> 7) * 0x11d);
    r ^= ((b >>> i) & 1) * a;
  }
  return r;
}

function divisor(n) {
  const d = new Array(n).fill(0);
  d[n - 1] = 1;
  let root = 1;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      d[j] = gmul(d[j], root);
      if (j + 1 < n) d[j] ^= d[j + 1];
    }
    root = gmul(root, 2);
  }
  return d;
}

function remainder(data, div) {
  const r = div.map(() => 0);
  for (const b of data) {
    const f = b ^ r.shift();
    r.push(0);
    div.forEach((c, i) => { r[i] ^= gmul(c, f); });
  }
  return r;
}

const MASKS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

function penalty(m) {
  const n = m.length;
  let p = 0;
  let dark = 0;
  for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]]) {
    for (let a = 0; a < n; a++) {
      let run = 1;
      let line = get(a, 0) ? '1' : '0';
      for (let b = 1; b < n; b++) {
        const v = get(a, b);
        line += v ? '1' : '0';
        if (v === get(a, b - 1)) {
          run++;
          if (run === 5) p += 3;
          else if (run > 5) p++;
        } else run = 1;
      }
      for (let b = 0; b + 11 <= n; b++) {
        const s = line.slice(b, b + 11);
        if (s === '10111010000' || s === '00001011101') p += 40;
      }
    }
  }
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x + 1 < n && y + 1 < n && m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) p += 3;
    }
  }
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10;
}

/** Text → Matrix aus true (dunkel) und false. */
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(String(text))];
  let v = 1;
  const cap = (k) => TOTAL[k] - EC[k] * BLOCKS[k];
  while (v <= 10 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > cap(v) * 8) v++;
  if (v > 10) throw new Error('Text ist zu lang für den QR-Code');

  const bits = [];
  const put = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  put(0, Math.min(4, cap(v) * 8 - bits.length));
  put(0, (8 - (bits.length % 8)) % 8);
  for (let pad = 0xec; bits.length < cap(v) * 8; pad ^= 0xec ^ 0x11) put(pad, 8);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // In Blöcke teilen, Prüfwörter anhängen, verschränken
  const nb = BLOCKS[v];
  const short = nb - (TOTAL[v] % nb);
  const len = Math.floor(TOTAL[v] / nb) - EC[v];
  const div = divisor(EC[v]);
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const part = data.slice(k, k + len + (i < short ? 0 : 1));
    k += part.length;
    blocks.push([part, remainder(part, div)]);
  }
  const words = [];
  for (let i = 0; i <= len; i++) blocks.forEach(([d]) => { if (i < d.length) words.push(d[i]); });
  for (let i = 0; i < EC[v]; i++) blocks.forEach(([, e]) => words.push(e[i]));

  const n = v * 4 + 17;
  const m = Array.from({ length: n }, () => new Array(n).fill(false));
  const fix = Array.from({ length: n }, () => new Array(n).fill(false));
  const set = (x, y, on) => { m[y][x] = on; fix[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        const x = cx + dx;
        const y = cy + dy;
        if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const al = ALIGN[v];
  al.forEach((ax, i) => al.forEach((ay, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = (mask) => {
    let r = mask; // Stufe M = 00
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const b = ((mask << 10) | r) ^ 0x5412;
    const bit = (i) => ((b >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, bit(i));
    set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
    set(8, n - 8, true);
  };
  format(0);
  if (v >= 7) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const b = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const on = ((b >>> i) & 1) === 1;
      const x = n - 11 + (i % 3);
      const y = Math.floor(i / 3);
      set(x, y, on);
      set(y, x, on);
    }
  }
  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < n; vert++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const y = ((right + 1) & 2) === 0 ? n - 1 - vert : vert;
        if (!fix[y][x] && i < words.length * 8) {
          m[y][x] = ((words[i >>> 3] >>> (7 - (i & 7))) & 1) === 1;
          i++;
        }
      }
    }
  }
  const flip = (k) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fix[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x]; };
  let best = 0;
  let low = Infinity;
  for (let k = 0; k < 8; k++) {
    flip(k);
    format(k);
    const p = penalty(m);
    if (p < low) { low = p; best = k; }
    flip(k);
  }
  flip(best);
  format(best);
  return m;
}

/** QR-Code als SVG mit weißem Rand, damit er auch auf dunklem Grund lesbar bleibt. */
export function qrSvg(text, quiet = 2) {
  const m = qrMatrix(text);
  const n = m.length + quiet * 2;
  let d = '';
  m.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (!row[x]) continue;
      let w = 1;
      while (row[x + w]) w++;
      d += `M${x + quiet} ${y + quiet}h${w}v1h-${w}z`;
      x += w;
    }
  });
  return `<svg class="qr" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" role="img" aria-label="QR-Code"><path fill="#fff" d="M0 0h${n}v${n}H0z"/><path fill="#000" d="${d}"/></svg>`;
}
