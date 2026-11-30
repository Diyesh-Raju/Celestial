// The cover display's lock screen clock, after the Liquid Glass clock of
// iOS 26 stretched tall: bold numerals of clear glass lying on the wallpaper.
//
// The numerals are drawn here rather than set in a font (SF Pro can't be
// shipped on the web), to proportions measured off that clock on an iPhone's
// lock screen: a digit is nearly four times as tall as it is wide, upright
// strokes are a third of its width and level ones a little lighter, bowls
// are capsules rounded right across, corners are eased, the 1 is narrow
// with an angled flag cut upright at its tip, and the 9's tail hooks back
// left. Everything is in digit widths, so the numerals keep their weight at
// any size.
//
// The glass itself is made by the display's shader (foldScene.ts), the one
// place that sees the wallpaper. What this file paints is each numeral's
// surface, for the shader to look through: per pixel, which way the glass
// tilts (red and green, flat inside and curving down round a narrow bevel
// to the edge), how much of the fine bright rim lies there (blue), and how
// much of the numeral covers it (alpha).

export type GlassMetrics = {
  /** A digit's width and height, CSS px (the "1" and the colon are narrower). */
  dw: number;
  dh: number;
  /** Weight of the upright strokes, CSS px (the level ones are a little lighter). */
  s: number;
};

// Proportions measured off the stretched lock screen clock on an iPhone, in
// digit widths unless they say otherwise
const LEVEL = 0.88; // level strokes, as a share of the upright ones
const CURVE = 0.465; // how far down a bowl's rounded top or bottom reaches
const COUNTER = 0.78; // how far a counter's rounded ends reach, as a share of the bowl's less the stroke
const OVER = 0.02; // how far round tops and bottoms overshoot the flat ones
const SQUARE = 0.6; // the curves' fullness (0.552 is a circle; Apple's are a touch squarer)
const ONE = 0.64; // the "1"'s width
const FOUR = 1.054; // the "4"'s, its crossbar reaching past the stem
const DOT = 0.366; // the colon's dots
const GAP = 0.16; // space between digits
const COLON_GAP = 0.107; // and either side of the colon
const ONE_KERN = -0.044; // a 1 after the colon tucks its flag in over the gap
const CORNER = 0.018; // how much the corners are eased
const BEVEL = 0.07; // the width of the glass's rounded edge

function advance(ch: string, m: GlassMetrics) {
  if (ch === ":") return DOT * m.dw;
  if (ch === "1") return ONE * m.dw;
  return ch === "4" ? FOUR * m.dw : m.dw;
}

/** Where each character of `str` starts, laid out from x = 0, and the total width. */
export function layoutGlass(str: string, m: GlassMetrics) {
  const xs: number[] = [];
  let x = 0;
  [...str].forEach((ch, i) => {
    if (i > 0) {
      const prev = str[i - 1];
      x += m.dw * (prev === ":" && ch === "1" ? ONE_KERN : ch === ":" || prev === ":" ? COLON_GAP : GAP);
    }
    xs.push(x);
    x += advance(ch, m);
  });
  return { xs, width: x };
}

/**
 * Adds a capsule to the path: a box from x0, y0 to x1, y1 whose top and
 * bottom are rounded right across, the curves reaching `kt` and `kb` in.
 */
function capsule(c: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, kt: number, kb: number) {
  const h = (x1 - x0) / 2;
  const cx = x0 + h;
  const q = SQUARE;
  c.moveTo(x0, y0 + kt);
  c.bezierCurveTo(x0, y0 + kt * (1 - q), cx - h * q, y0, cx, y0);
  c.bezierCurveTo(cx + h * q, y0, x1, y0 + kt * (1 - q), x1, y0 + kt);
  c.lineTo(x1, y1 - kb);
  c.bezierCurveTo(x1, y1 - kb * (1 - q), cx + h * q, y1, cx, y1);
  c.bezierCurveTo(cx - h * q, y1, x0, y1 - kb * (1 - q), x0, y1 - kb);
  c.closePath();
}

/**
 * Paints one character's silhouette in opaque white, its box's top left at
 * x0, y0. Counters are cut out, so characters mustn't overlap.
 */
function drawGlyph(c: CanvasRenderingContext2D, ch: string, x0: number, y0: number, m: GlassMetrics) {
  const { dw, dh: H, s } = m;
  const W = advance(ch, m);
  const L = x0;
  const R = x0 + W;
  const T = y0;
  const B = y0 + H;
  const cx = (L + R) / 2;
  const sh = s * LEVEL;
  const k = dw * CURVE;
  const o = dw * OVER;

  c.save();
  c.fillStyle = c.strokeStyle = "#fff";
  c.lineCap = "butt";
  const fill = (path: () => void) => {
    c.beginPath();
    path();
    c.fill("evenodd");
  };
  const rect = (x: number, y: number, w: number, h: number) => fill(() => c.rect(x, y, w, h));
  const poly = (pts: [number, number][]) =>
    fill(() => {
      c.moveTo(...pts[0]);
      for (const p of pts.slice(1)) c.lineTo(...p);
      c.closePath();
    });
  const cut = (x: number, y: number, w: number, h: number) => {
    c.save();
    c.globalCompositeOperation = "destination-out";
    rect(x, y, w, h);
    c.restore();
  };
  /** A bowl: a capsule ring from x0 to x1 and `top` to `bottom` (its outside). */
  const ring = (x0: number, top: number, x1: number, bottom: number, kt = k, kb = k) =>
    fill(() => {
      capsule(c, x0, top, x1, bottom, kt, kb);
      capsule(c, x0 + s, top + sh, x1 - s, bottom - sh, Math.max((kt - sh) * COUNTER, s * 0.3), Math.max((kb - sh) * COUNTER, s * 0.3));
    });
  /** Limits what follows to the union of these boxes. */
  const clip = (...boxes: [number, number, number, number][]) => {
    c.beginPath();
    for (const [x, y, w, h] of boxes) c.rect(x, y, w, h);
    c.clip();
  };
  /** The 9, also the 6 turned round: a bowl over a stem that hooks back left. */
  const nine = () => {
    const yb = T + H * 0.635; // the bowl's underside
    ring(L, T - o, R, yb, k, dw * 0.43);
    rect(R - s, T + H * 0.3, s, B - k - T - H * 0.3 + 1);
    c.save();
    clip([L - 1, T + H * 0.717, W + 2, H]);
    ring(L, T + H * 0.4, R, B + o);
    c.restore();
  };

  if (ch === ":") {
    const r = (DOT * dw) / 2;
    for (const y of [T + H * 0.297, T + H * 0.702]) fill(() => c.arc(L + r, y, r, 0, Math.PI * 2));
    c.restore();
    return;
  }
  // Flat tops and bottoms are cut there; round ones overshoot a little
  clip([L - 1, T - o, W + 2, H + 2 * o]);

  switch (ch) {
    case "0":
      ring(L, T - o, R, B + o);
      break;
    case "1": {
      const xs = R - s; // the stem's left edge
      rect(xs, T, s, H);
      // The flag, its tip cut upright
      poly([
        [xs + 0.5, T],
        [L, T + dw * 0.29],
        [L, T + dw * 0.61],
        [xs + 0.5, T + dw * 0.35],
      ]);
      break;
    }
    case "2": {
      const ya = T + H * 0.4; // where the right side turns into the diagonal
      c.save();
      clip([L - 1, T - o, W / 2 + 1, H * 0.27 + o], [cx, T - o, W / 2 + 1, ya - T + o]);
      ring(L, T - o, R, B);
      c.restore();
      c.save();
      clip([L, T, W, H]);
      // One smooth sweep from upright into a straight run to the bottom left
      const ex = L + s * 0.5;
      const ey = B - sh * 0.3;
      const sx = R - s / 2;
      c.lineWidth = s;
      c.beginPath();
      c.moveTo(sx, ya - H * 0.05);
      c.lineTo(sx, ya);
      c.bezierCurveTo(sx, ya + H * 0.13, ex + (sx - ex) * 0.55, ey - (ey - ya) * 0.55, ex, ey);
      c.stroke();
      c.restore();
      rect(L, B - sh, W, sh);
      break;
    }
    case "3": {
      const ym = T + H * 0.465; // the middle bar's centre
      const inset = W * 0.02; // the top bowl is a touch narrower
      ring(L + inset, T - o, R - inset, ym + sh / 2, k, k * 0.8);
      ring(L, ym - sh / 2, R, B + o, k * 0.8, k);
      // Open on the left, leaving the ends cut level and the bar a stub
      cut(L - W * 0.05, T + H * 0.27, W * 0.05 + W * 0.36, H * 0.46);
      break;
    }
    case "4": {
      const xs = L + W * 0.601; // the stem's left edge
      const st = s * 0.95;
      const yb = T + H * 0.722; // top of the crossbar
      const d = W * 0.234; // the diagonal's width across
      rect(xs, T, st, H);
      rect(L, yb, W, sh * 0.94);
      poly([
        [L + W * 0.46, T],
        [L + W * 0.46 + d, T],
        [L + d, yb + 1],
        [L, yb + 1],
      ]);
      break;
    }
    case "5": {
      const yb = T + H * 0.37; // top of the bowl
      rect(L, T, W * 0.94, sh);
      rect(L, T, s, H * 0.47);
      ring(L, yb, R, B + o, k * 0.9, k);
      // The bowl opens on the left between the upright and the cut-off tail
      cut(L - W * 0.05, T + H * 0.47, s + W * 0.13, H * 0.25);
      break;
    }
    case "6":
      c.translate(cx, (T + B) / 2);
      c.rotate(Math.PI);
      c.translate(-cx, -(T + B) / 2);
      nine();
      break;
    case "7": {
      rect(L, T, W, sh);
      clip([L, T, W, H]);
      // The stem: a straight stroke from the bar's right end to the bottom,
      // run on past both and cut flat
      const xt = R - s * 0.53;
      const xb = L + W * 0.29;
      const ux = (xb - xt) / H;
      c.lineWidth = s * 1.02;
      c.beginPath();
      c.moveTo(xt - ux * sh, T - sh);
      c.lineTo(xb + ux * sh, B + sh);
      c.stroke();
      break;
    }
    case "8": {
      const yj = T + H * 0.473; // the middle bar's centre
      const inset = W * 0.015; // the top bowl is a touch narrower
      ring(L + inset, T - o, R - inset, yj + sh / 2, k, k * 0.8);
      ring(L, yj - sh / 2, R, B + o, k * 0.8, k);
      break;
    }
    case "9":
      nine();
      break;
  }
  c.restore();
}

/* ── Surface ── */

const FAR = 1e20;

/**
 * Squared distance from each of the w × h pixels to the nearest one in
 * `near` (Felzenszwalb & Huttenlocher's transform, down the columns and
 * then along the rows).
 */
function sqDistance(near: (i: number) => boolean, w: number, h: number) {
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) out[i] = near(i) ? 0 : FAR;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  const pass = (start: number, step: number, len: number) => {
    for (let q = 0; q < len; q++) f[q] = out[start + q * step];
    let k = 0;
    v[0] = 0;
    z[0] = -FAR;
    z[1] = FAR;
    for (let q = 1; q < len; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * (q - v[k]));
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = FAR;
    }
    k = 0;
    for (let q = 0; q < len; q++) {
      while (z[k + 1] < q) k++;
      out[start + q * step] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) pass(x, w, h);
  for (let y = 0; y < h; y++) pass(y * w, 1, w);
  return out;
}

/** A blur over the 3 × 3 pixels round each, in place. */
function soften(d: Float32Array, w: number, h: number) {
  const t = new Float32Array(d.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      t[i] = (d[x > 0 ? i - 1 : i] + d[i] + d[x < w - 1 ? i + 1 : i]) / 3;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      d[i] = (t[y > 0 ? i - w : i] + t[i] + t[y < h - 1 ? i + w : i]) / 3;
    }
}

let silhouette: CanvasRenderingContext2D | null = null;

/**
 * Paints one character's surface onto a canvas of its own, `pad` CSS px
 * clear all round, at `k` device px per CSS px (see the top of the file).
 */
function surface(ch: string, m: GlassMetrics, k: number, pad: number) {
  const w = Math.ceil((advance(ch, m) + 2 * pad) * k);
  const h = Math.ceil((m.dh + 2 * pad) * k);
  silhouette ??= document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const sc = silhouette;
  if (sc.canvas.width !== w) sc.canvas.width = w;
  if (sc.canvas.height !== h) sc.canvas.height = h;
  sc.setTransform(1, 0, 0, 1, 0, 0);
  sc.clearRect(0, 0, w, h);
  sc.setTransform(k, 0, 0, k, 0, 0);
  drawGlyph(sc, ch, pad, pad, m);
  const img = sc.getImageData(0, 0, w, h);
  const px = img.data;
  const N = w * h;
  const cover = new Float32Array(N);
  for (let i = 0; i < N; i++) cover[i] = px[i * 4 + 3] / 255;

  // How far in from the edge each pixel lies (device px; negative outside)
  const d = sqDistance((i) => cover[i] < 0.5, w, h);
  for (let i = 0; i < N; i++) d[i] = Math.sqrt(d[i]) - 0.5;
  // Corners eased: only what lies within r of the silhouette shrunk by r
  // stays, which rounds every outward corner to radius r
  const r = Math.max(1, CORNER * m.dw * k);
  const core = sqDistance((i) => d[i] > r, w, h);
  for (let i = 0; i < N; i++) {
    if (d[i] > r) continue;
    const e = r + 0.5 - Math.sqrt(core[i]);
    if (e < d[i] - 0.35) {
      d[i] = e;
      cover[i] = Math.min(cover[i], Math.max(0, Math.min(1, e + 0.5)));
    }
  }
  // The bright line round the edge: solid for its first part, then fading
  const rim = Math.max(2, 0.018 * m.dw * k);
  const rimAt = new Float32Array(N);
  for (let i = 0; i < N; i++) rimAt[i] = Math.max(0, Math.min(1, (rim - d[i]) / (rim * 0.5)));
  // The bevel: the surface tilts outwards over its last few pixels, flat
  // beyond (a quarter circle across, so the tilt's sine falls straight off)
  soften(d, w, h);
  soften(d, w, h);
  const bevel = BEVEL * m.dw * k;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const o = i * 4;
      if (cover[i] <= 0) {
        px[o + 3] = 0;
        continue;
      }
      const gx = d[x < w - 1 ? i + 1 : i] - d[x > 0 ? i - 1 : i];
      const gy = d[y < h - 1 ? i + w : i] - d[y > 0 ? i - w : i];
      const len = Math.hypot(gx, gy) || 1;
      const tilt = Math.max(0, Math.min(1, 1 - Math.max(0, d[i]) / bevel));
      // Outwards is down the distance's slope
      px[o] = Math.round(127.5 - (gx / len) * tilt * 127.5);
      px[o + 1] = Math.round(127.5 - (gy / len) * tilt * 127.5);
      px[o + 2] = Math.round(rimAt[i] * 255);
      px[o + 3] = Math.round(cover[i] * 255);
    }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  canvas.getContext("2d")!.putImageData(img, 0, 0);
  return canvas;
}

/* ── Kept numerals ── */

// A character's surface takes a few passes over its pixels in script, some
// milliseconds each. So each is built once at the current size and kept,
// and the clock just places them; the rest of the set is built in idle time
// ahead of need.

type Sprite = { canvas: HTMLCanvasElement; pad: number };
const sprites = new Map<string, Sprite>();
let spriteSize = "";
let warming = false;

function sprite(ch: string, m: GlassMetrics, k: number) {
  const size = `${m.dw}|${m.dh}|${m.s}|${k}`;
  if (size !== spriteSize) {
    sprites.clear();
    spriteSize = size;
  }
  let sp = sprites.get(ch);
  if (!sp) {
    const pad = 2; // CSS px round the character, for its antialiased edge
    sp = { canvas: surface(ch, m, k, pad), pad };
    sprites.set(ch, sp);
  }
  return sp;
}

const idle = (fn: () => void) =>
  typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(fn, { timeout: 2000 }) : window.setTimeout(fn, 60);

/** Builds the characters not yet kept, one per idle moment. */
function warm(m: GlassMetrics, k: number) {
  if (warming) return;
  warming = true;
  const size = spriteSize;
  const next = () => {
    const ch = [..."0123456789:"].find((x) => !sprites.has(x));
    if (!ch || spriteSize !== size) {
      warming = false;
      return;
    }
    sprite(ch, m, k);
    idle(next);
  };
  idle(next);
}

/**
 * Paints numerals' surfaces (see the top of the file) onto `c`, which is
 * cleared and set to draw in CSS px at `k` device px each. `items` are
 * characters with their left edges; `top` is the top of the numerals.
 */
export function paintGlass(c: CanvasRenderingContext2D, items: { ch: string; x: number }[], top: number, m: GlassMetrics, k: number) {
  const t = c.getTransform();
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  for (const it of items) {
    const sp = sprite(it.ch, m, k);
    // On whole device pixels, so the kept image isn't resampled
    c.drawImage(sp.canvas, Math.round(t.a * (it.x - sp.pad) + t.e), Math.round(t.d * (top - sp.pad) + t.f));
  }
  c.restore();
  warm(m, k);
}
