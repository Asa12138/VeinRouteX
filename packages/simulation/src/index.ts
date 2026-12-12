import type { ResolvedTrip } from '@vein-taxi/contracts';
type Pair = [number, number];

function pchipSlopes(x: number[], y: number[]): number[] {
  const n = x.length;
  const h = x.slice(1).map((v, i) => v - x[i]);
  const d = y.slice(1).map((v, i) => (v - y[i]) / h[i]);
  const m = new Array(n).fill(0);
  m[0] = d[0];
  m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) m[i] = 0;
    else {
      const w1 = 2 * h[i] + h[i - 1];
      const w2 = h[i] + 2 * h[i - 1];
      m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
    }
  }
  return m;
}

function pchipEval(x: number[], y: number[], m: number[], q: number): number {
  const qq = Math.min(x[x.length - 1], Math.max(x[0], q));
  let i = 0;
  while (i < x.length - 2 && qq > x[i + 1]) i++;
  const h = x[i + 1] - x[i];
  const s = (qq - x[i]) / h;
  const h00 = 2 * s ** 3 - 3 * s ** 2 + 1;
  const h10 = s ** 3 - 2 * s ** 2 + s;
  const h01 = -2 * s ** 3 + 3 * s ** 2;
  const h11 = s ** 3 - s ** 2;
  return h00 * y[i] + h10 * h * m[i] + h01 * y[i + 1] + h11 * h * m[i + 1];
}

function interpolator(keys: Pair[], log = false) {
  if (keys.length < 2 || keys.some(([t, v], i) => !Number.isFinite(t) || !Number.isFinite(v) ||
    (log && v <= 0) || (i > 0 && t <= keys[i - 1][0]))) throw new RangeError('Invalid interpolation table');
  const x = keys.map(k => k[0]);
  const y = keys.map(k => log ? Math.log10(k[1]) : k[1]);
  const slopes = pchipSlopes(x, y);
  return (tau: number) => pchipEval(x, y, slopes, tau);
}

// Distance and map progress use separate clocks in the illustration. The map must hit each POI on cue.
export function createSimulationModel(sim: ResolvedTrip['simulation'], totalCm: number, totalTauS: number) {
  if (![totalCm, totalTauS].every(n => Number.isFinite(n) && n > 0)) throw new RangeError('Invalid trip totals');
  const logSpeed = interpolator(sim.speedKeys, true);
  const mapUAtTau = interpolator(sim.uKnots);
  const n = Math.max(1, Math.round(totalTauS * 600));
  const dt = totalTauS / n;
  const v = new Float64Array(n + 1);
  const s = new Float64Array(n + 1);
  let peak = 0;
  for (let i = 0; i <= n; i++) {
    v[i] = 10 ** logSpeed(i * dt);
    peak = Math.max(peak, v[i]);
    if (i) s[i] = s[i - 1] + (v[i - 1] + v[i]) * dt / 2;
  }
  const k = totalCm / s[n];
  function lookup(table: Float64Array, tau: number) {
    const f = Math.min(n, Math.max(0, tau / dt));
    const i = Math.floor(f);
    return (table[i] + (table[Math.min(n, i + 1)] - table[i]) * (f - i)) * k;
  }
  function suggestedRateAtTau(tau: number) {
    let rate = sim.ratePlan[0]?.[1] ?? 1;
    for (const [at, next] of sim.ratePlan.slice(1)) {
      const x = Math.min(1, Math.max(0, (tau - at) / 0.6 + 0.5));
      rate += (next - rate) * x * x * (3 - 2 * x);
    }
    return rate;
  }
  return {
    speedAt: (tau: number) => lookup(v, tau),
    distAt: (tau: number) => tau >= totalTauS ? totalCm : lookup(s, tau),
    mapUAtTau, suggestedRateAtTau, peakSpeedCmps: peak * k, avgSpeedCmps: totalCm / totalTauS,
  };
}

/* ---------------- Formatting helpers (Chinese nav style) ---------------- */

export function formatDistance(cm: number): { value: string; unit: string } {
  const c = Math.max(0, cm);
  if (c >= 100) return { value: (c / 100).toFixed(2), unit: '米' };
  if (c >= 10) return { value: c.toFixed(0), unit: '厘米' };
  if (c >= 1) return { value: c.toFixed(1), unit: '厘米' };
  const mm = c * 10;
  if (mm >= 1) return { value: mm.toFixed(1), unit: '毫米' };
  return { value: Math.max(0, mm * 1000).toFixed(0), unit: '微米' };
}

export function formatSpeed(cmps: number): { value: string; unit: string } {
  const v = Math.max(0, cmps);
  if (v >= 10) return { value: v.toFixed(0), unit: 'cm/s' };
  if (v >= 1) return { value: v.toFixed(1), unit: 'cm/s' };
  const mm = v * 10;
  if (mm >= 0.1) return { value: mm.toFixed(1), unit: 'mm/s' };
  return { value: (mm * 1000).toFixed(0), unit: 'μm/s' };
}
