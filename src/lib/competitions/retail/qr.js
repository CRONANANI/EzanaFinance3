/**
 * A small QR code maker for invitation links (ISO/IEC 18004: byte mode, error level M,
 * versions 1 to 15, up to 412 bytes). Pure, no library. qrPath() gives an SVG path.
 */
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  LOG[x] = i;
  x <<= 1;
  if (x & 256) x ^= 0x11d;
}
for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

/* Level M: [error words per block, [blocks, data words], [blocks, data words]?] */
const M = [
  null,
  [10, [1, 16]],
  [16, [1, 28]],
  [26, [1, 44]],
  [18, [2, 32]],
  [24, [2, 43]],
  [16, [4, 27]],
  [18, [4, 31]],
  [22, [2, 38], [2, 39]],
  [22, [3, 36], [2, 37]],
  [26, [4, 43], [1, 44]],
  [30, [1, 50], [4, 51]],
  [22, [6, 36], [2, 37]],
  [22, [8, 37], [1, 38]],
  [24, [4, 40], [5, 41]],
  [24, [5, 41], [5, 42]],
];
const ALIGN = [
  null,
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
];

function errorWords(data, n) {
  let g = [1];
  for (let i = 0; i < n; i += 1) {
    const next = new Array(g.length + 1).fill(0);
    g.forEach((c, j) => {
      next[j] ^= c;
      next[j + 1] ^= mul(c, EXP[i]);
    });
    g = next;
  }
  const rem = [...data, ...new Array(n).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const f = rem[i];
    if (f) g.forEach((c, j) => (rem[i + j] ^= mul(c, f)));
  }
  return rem.slice(data.length);
}

function codewords(bytes) {
  const size = (v) => M[v].slice(1).reduce((s, [n, d]) => s + n * d, 0);
  let v = 1;
  while (v <= 15 && size(v) * 8 < 4 + (v < 10 ? 8 : 16) + bytes.length * 8) v += 1;
  if (v > 15) throw new Error('Too long for a QR code.');
  const bits = [];
  const put = (value, n) => {
    for (let i = n - 1; i >= 0; i -= 1) bits.push((value >> i) & 1);
  };
  put(4, 4);
  put(bytes.length, v < 10 ? 8 : 16);
  bytes.forEach((b) => put(b, 8));
  const total = size(v) * 8;
  for (let i = 0; i < 4 && bits.length < total; i += 1) bits.push(0);
  while (bits.length % 8) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < size(v); i += 1) data.push(i % 2 ? 0x11 : 0xec);
  const blocks = [];
  let at = 0;
  for (const [n, d] of M[v].slice(1))
    for (let i = 0; i < n; i += 1) blocks.push(data.slice(at, (at += d)));
  const ecc = blocks.map((b) => errorWords(b, M[v][0]));
  const out = [];
  const longest = Math.max(...blocks.map((b) => b.length));
  for (let i = 0; i < longest; i += 1) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < M[v][0]; i += 1) for (const e of ecc) out.push(e[i]);
  return { v, out };
}

const MASKS = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
];

function bch(value, poly, bits) {
  const len = poly.toString(2).length - 1;
  let rem = value << len;
  for (let i = bits - 1; i >= 0; i -= 1) if (rem & (1 << (i + len))) rem ^= poly << i;
  return (value << len) | rem;
}

function penalty(m) {
  const n = m.length;
  let score = 0;
  let dark = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    for (let r = 0; r < n; r += 1) {
      const line = Array.from({ length: n }, (_, c) => (pass ? m[c][r] : m[r][c]));
      let run = 1;
      for (let c = 1; c <= n; c += 1) {
        if (c < n && line[c] === line[c - 1]) run += 1;
        else {
          if (run >= 5) score += run - 2;
          run = 1;
        }
      }
      const s = line.join('');
      for (const p of ['10111010000', '00001011101'])
        for (let i = s.indexOf(p); i >= 0; i = s.indexOf(p, i + 1)) score += 40;
      if (!pass) dark += line.reduce((a, b) => a + b, 0);
    }
  }
  for (let r = 1; r < n; r += 1)
    for (let c = 1; c < n; c += 1)
      if (m[r][c] === m[r - 1][c] && m[r][c] === m[r][c - 1] && m[r][c] === m[r - 1][c - 1])
        score += 3;
  return score + Math.floor(Math.abs((dark / (n * n)) * 20 - 10)) * 10;
}

/** The code as rows of 0 and 1, without the quiet border. */
export function qrMatrix(text) {
  const { v, out } = codewords([...new TextEncoder().encode(text)]);
  const n = 17 + 4 * v;
  const fixed = Array.from({ length: n }, () => new Array(n).fill(null));
  const set = (r, c, x) => {
    if (r >= 0 && c >= 0 && r < n && c < n) fixed[r][c] = x ? 1 : 0;
  };
  for (const [R, C] of [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ])
    for (let r = -1; r <= 7; r += 1)
      for (let c = -1; c <= 7; c += 1) {
        const ring = Math.max(Math.abs(r - 3), Math.abs(c - 3));
        set(R + r, C + c, ring !== 2 && ring <= 3);
      }
  for (let i = 8; i < n - 8; i += 1) {
    fixed[6][i] = i % 2 ? 0 : 1;
    fixed[i][6] = i % 2 ? 0 : 1;
  }
  const a = ALIGN[v];
  for (const R of a)
    for (const C of a) {
      if (
        (R === 6 && C === 6) ||
        (R === 6 && C === a[a.length - 1]) ||
        (C === 6 && R === a[a.length - 1])
      )
        continue;
      for (let r = -2; r <= 2; r += 1)
        for (let c = -2; c <= 2; c += 1)
          set(R + r, C + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
    }
  const info = (m, mask) => {
    const f = bch(mask, 0x537, 5) ^ 0x5412; /* level M is 00 */
    const bit = (i) => (f >> i) & 1;
    for (let i = 0; i < 15; i += 1) {
      const r = i < 6 ? i : i < 8 ? i + 1 : n - 15 + i;
      m[r][8] = bit(i);
      const c = i < 8 ? n - 1 - i : i < 9 ? 7 : 14 - i;
      m[8][c] = bit(i);
    }
    m[n - 8][8] = 1;
    if (v >= 7) {
      const w = bch(v, 0x1f25, 6);
      for (let i = 0; i < 18; i += 1) {
        const x = (w >> i) & 1;
        m[Math.floor(i / 3)][n - 11 + (i % 3)] = x;
        m[n - 11 + (i % 3)][Math.floor(i / 3)] = x;
      }
    }
  };
  info(fixed, 0);
  let best = null;
  MASKS.forEach((mask, k) => {
    const m = fixed.map((row) => [...row]);
    let i = 0;
    for (let right = n - 1, up = true; right > 0; right -= 2, up = !up) {
      if (right === 6) right -= 1;
      for (let j = 0; j < n; j += 1) {
        const r = up ? n - 1 - j : j;
        for (const c of [right, right - 1]) {
          if (fixed[r][c] !== null) continue;
          const bit = i < out.length * 8 ? (out[i >> 3] >> (7 - (i % 8))) & 1 : 0;
          i += 1;
          m[r][c] = mask(r, c) ? bit ^ 1 : bit;
        }
      }
    }
    info(m, k);
    const score = penalty(m);
    if (!best || score < best.score) best = { score, m };
  });
  return best.m;
}

/** { size, d }: an SVG path for the dark squares, with the quiet border the standard asks for. */
export function qrPath(text, border = 4) {
  const m = qrMatrix(text);
  const d = m
    .flatMap((row, r) => row.map((x, c) => (x ? `M${c + border} ${r + border}h1v1h-1z` : '')))
    .join('');
  return { size: m.length + border * 2, d };
}
