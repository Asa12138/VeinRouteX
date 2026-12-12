import type { Pt, RouteControlPoint, TrafficKind, Vec2 } from '@vein-taxi/contracts';

// Uniform Catmull-Rom, with the navigation heading and world-pixel arc conventions of 006 v3.
export const TRAFFIC_COLOR: Record<TrafficKind, string> = {
  smooth: '#2fc46b',
  slow: '#f5b72a',
  jam: '#ec4a3f',
  severe: '#a8232a',
  work: '#f08c2b',
  walk: '#7fb2ff',
};

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

/** Uniform Catmull-Rom through points -> cubic bezier path. */
export function smoothSvgPath(points: Pt[], closed = false): string {
  const n = points.length;
  if (n < 2) return '';
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return closed ? `${d} Z` : d;
}

/** Same spline sampled densely, with cumulative arc length (for flowing particles). */
export function sampleSpline(points: Pt[], perSeg = 18): { pts: Pt[]; arc: number[]; length: number } {
  const n = points.length;
  const at = (i: number) => points[Math.max(0, Math.min(n - 1, i))];
  if (!n || !Number.isInteger(perSeg) || perSeg < 1) throw new RangeError("Invalid spline");
  const pts: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg;
      pts.push([catmullRom(p0[0], p1[0], p2[0], p3[0], t), catmullRom(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  pts.push(points[n - 1]);
  const arc = [0];
  for (let i = 1; i < pts.length; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return { pts, arc, length: arc[arc.length - 1] };
}

export function pointAtArc(s: { pts: Pt[]; arc: number[] }, a: number): Pt {
  const { pts, arc } = s;
  if (!pts.length) throw new RangeError("Empty spline");
  a = Math.min(a, arc[arc.length - 1]);
  let lo = 0;
  let hi = arc.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arc[mid] < a) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return pts[0];
  const f = (a - arc[lo - 1]) / Math.max(1e-6, arc[lo] - arc[lo - 1]);
  return [pts[lo - 1][0] + (pts[lo][0] - pts[lo - 1][0]) * f, pts[lo - 1][1] + (pts[lo][1] - pts[lo - 1][1]) * f];
}

export function createRouteGeometry(controlPoints: RouteControlPoint[], denseCount = 900) {
  if (!Number.isInteger(denseCount) || denseCount < 1 || controlPoints[0]?.t !== 0 ||
    controlPoints.at(-1)?.t !== 1 || controlPoints.some(({ x, y, t }, i) =>
      ![x, y, t].every(Number.isFinite) || (i > 0 && t <= controlPoints[i - 1].t)))
    throw new RangeError('Expected ordered, finite route points from 0 to 1');
  function pointAtU(u: number): Vec2 {
    const c = Math.max(0, Math.min(1, u));
    for (let i = 0; i < controlPoints.length - 1; i++) {
      const a = controlPoints[i];
      const b = controlPoints[i + 1];
      if (c >= a.t && c <= b.t) {
        const local = (c - a.t) / (b.t - a.t);
        const p0 = controlPoints[Math.max(0, i - 1)];
        const p3 = controlPoints[Math.min(controlPoints.length - 1, i + 2)];
        return { x: catmullRom(p0.x, a.x, b.x, p3.x, local), y: catmullRom(p0.y, a.y, b.y, p3.y, local) };
      }
    }
    const last = controlPoints[controlPoints.length - 1];
    return { x: last.x, y: last.y };
  }

  /** Dense samples with cumulative arc length (world px). */
  const N = denseCount;
  const dense = (() => {
    const pts: Array<Vec2 & { u: number; arc: number }> = [];
    let arc = 0;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const p = pointAtU(u);
      if (i > 0) arc += Math.hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
      pts.push({ ...p, u, arc });
    }
    return pts;
  })();
  const totalArc = dense[dense.length - 1].arc;

  const arcAtU = (u: number) => {
    const f = Math.max(0, Math.min(1, u)) * N;
    const i = Math.floor(f);
    const j = Math.min(N, i + 1);
    return dense[i].arc + (dense[j].arc - dense[i].arc) * (f - i);
  };

  function uAtArc(arc: number): number {
    let lo = 0;
    let hi = N;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (dense[mid].arc < arc) lo = mid + 1;
      else hi = mid;
    }
    if (lo === 0) return 0;
    const a = dense[lo - 1];
    const b = dense[lo];
    const f = (arc - a.arc) / Math.max(1e-6, b.arc - a.arc);
    return (lo - 1 + Math.max(0, Math.min(1, f))) / N;
  }

  /** SVG path string for route between u0..u1. */
  function pathSlice(u0: number, u1: number): string {
    u0 = Math.max(0, u0);
    u1 = Math.min(1, u1);
    if (u1 <= u0) return '';
    const i0 = Math.floor(u0 * N);
    const i1 = Math.ceil(u1 * N);
    const start = pointAtU(u0);
    let d = `M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`;
    for (let i = i0 + 1; i < i1; i++) d += ` L ${dense[i].x.toFixed(1)} ${dense[i].y.toFixed(1)}`;
    const end = pointAtU(u1);
    d += ` L ${end.x.toFixed(1)} ${end.y.toFixed(1)}`;
    return d;
  }

  /** Smoothed heading (deg, 0 = up, clockwise positive) around u. */
  function headingAtU(u: number): number {
    let sx = 0;
    let sy = 0;
    for (let k = -6; k <= 8; k++) {
      const a = pointAtU(u + k * 0.006);
      const b = pointAtU(u + k * 0.006 + 0.004);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const w = Math.max(0.05, 1 - Math.abs(k - 1) / 9);
      sx += (dx / len) * w;
      sy += (dy / len) * w;
    }
    return (Math.atan2(sx, -sy) * 180) / Math.PI;
  }

  return { dense, totalArc, pointAtU, arcAtU, uAtArc, headingAtU, pathSlice };
}
