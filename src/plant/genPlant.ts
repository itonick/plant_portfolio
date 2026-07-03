export type Vec3 = [number, number, number];

export interface Segment {
  a: Vec3;
  b: Vec3;
  t0: number;
  t1: number;
  depth: number;
  kind: 'shoot' | 'root';
}

/** Bud/flower sprite anchored to a branch node. */
export interface Tip {
  p: Vec3;
  /** birth time on the 0..1 growth axis */
  t: number;
  /** sprite size (world units) */
  s: number;
  /** hue seed for the iridescent palette */
  h: number;
}

export interface PlantSkeleton {
  segs: Segment[];
  tips: Tip[];
}

/** mulberry32 — deterministic PRNG so the plant is identical on every visit. */
function mulberry32(seed: number): () => number {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Deterministic plant skeleton (handoff: 3D Plant Engine Spec).
 * Recursive branch walk: each branch is split into n = round(len * 9) steps;
 * every step jitters the direction (±0.4) with a vertical bias
 * (shoot +0.17 / root −0.16) and assigns birth times t0..t1 linearly.
 */
export function genPlant(seed = 20260702): PlantSkeleton {
  const rnd = mulberry32(seed);

  const rv = (): Vec3 => {
    const th = rnd() * 6.283;
    const z = rnd() * 2 - 1;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    return [r * Math.cos(th), z, r * Math.sin(th)];
  };
  const norm = (v: Vec3): Vec3 => {
    const m = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / m, v[1] / m, v[2] / m];
  };

  const segs: Segment[] = [];
  const tips: Tip[] = [];

  const add = (
    p0: Vec3,
    dir: Vec3,
    len: number,
    depth: number,
    t0: number,
    t1: number,
    kind: 'shoot' | 'root',
  ): void => {
    if (depth > 3 || len < 0.15 || t0 >= 0.99) return;
    const n = Math.max(3, Math.round(len * 9));
    const dt = (t1 - t0) / n;
    let p: Vec3 = [...p0];
    let d: Vec3 = [...dir];
    for (let i = 0; i < n; i++) {
      const j = rv();
      const bias = kind === 'root' ? -0.16 : 0.17;
      d = norm([d[0] + j[0] * 0.4, d[1] + j[1] * 0.4 + bias, d[2] + j[2] * 0.4]);
      const sl = (len / n) * (0.85 + rnd() * 0.3);
      const q: Vec3 = [p[0] + d[0] * sl, p[1] + d[1] * sl, p[2] + d[2] * sl];
      segs.push({ a: p, b: q, t0: t0 + dt * i, t1: t0 + dt * (i + 1), depth, kind });
      const tn = t0 + dt * i;
      if (i > 0 && i < n - 1 && depth < 3) {
        if (kind === 'shoot' && tn > 0.26 && rnd() < (depth === 0 ? 0.6 : 0.3)) {
          const c = rv();
          add(
            q,
            norm([d[0] * 0.5 + c[0], d[1] * 0.3 + 0.35, d[2] * 0.5 + c[2]]),
            len * (0.45 + rnd() * 0.15),
            depth + 1,
            tn + 0.04,
            Math.min(tn + 0.3, 0.93),
            'shoot',
          );
        }
        if (kind === 'root' && rnd() < 0.3) {
          const c = rv();
          add(
            q,
            norm([d[0] * 0.6 + c[0], d[1] * 0.5 - 0.3, d[2] * 0.6 + c[2]]),
            len * 0.5,
            depth + 1,
            tn + 0.03,
            Math.min(tn + 0.22, 0.85),
            'root',
          );
        }
        if (kind === 'shoot' && depth >= 1 && rnd() < 0.35) {
          tips.push({ p: q, t: tn + 0.06, s: 0.09 + rnd() * 0.07, h: rnd() });
        }
      }
      p = q;
    }
    if (kind === 'shoot' && depth >= 1) tips.push({ p, t: 0.8 + rnd() * 0.15, s: 0.28 + rnd() * 0.2, h: rnd() });
    if (kind === 'shoot' && depth === 0) tips.push({ p, t: 0.85, s: 0.55, h: 0.3 });
  };

  // main stem: upward from the origin, grows over p 0.09→0.5
  add([0, 0, 0], [0, 1, 0], 2.5, 0, 0.09, 0.5, 'shoot');
  // five roots fanning downward, p 0.06→~0.44
  for (let k = 0; k < 5; k++) {
    const ka = (k / 5) * 6.283 + rnd() * 0.6;
    add(
      [0, -0.02, 0],
      norm([Math.cos(ka) * 0.65, -0.85, Math.sin(ka) * 0.65]),
      1.3 + rnd() * 0.5,
      1,
      0.06 + k * 0.012,
      0.36 + rnd() * 0.08,
      'root',
    );
  }

  return { segs, tips };
}
