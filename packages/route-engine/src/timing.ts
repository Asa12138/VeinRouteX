import type { ResolvedTrip, RouteControlPoint, VesselEdge, CatalogPresetSummary, TrafficRange } from '@vein-taxi/contracts';
import { createSimulationModel } from '@vein-taxi/simulation';
import { travelTime } from './path';
import { originalPoints, originalSimulation } from './temple-v3';

function cumulative(weights: number[], total: number) {
  const sum = weights.reduce((a, b) => a + b, 0);
  let pos = 0;
  return [0, ...weights.map(w => ((pos += w) / sum) * total)];
}

function dynamicTimeline(edges: VesselEdge[], totalTauS: number, delay?: Delay) {
  const distances = edges.map(e => e.pts.slice(1).map(([x, y], i) => Math.hypot(x - e.pts[i][0], y - e.pts[i][1])));
  // Short capillary/tissue segments still need visible map progress.
  const us = cumulative(distances.map(ds => Math.max(65, ds.reduce((a, b) => a + b, 0))), 1);
  const times = cumulative(edges.map(travelTime), totalTauS);
  if (delay) for (let i = delay.index + 1; i < times.length; i++) times[i] += delay.seconds;
  const controlPoints: RouteControlPoint[] = [];
  const simulation: ResolvedTrip['simulation'] = { speedKeys: [], uKnots: [], landmarksTau: { arrive: times[times.length - 1] }, ratePlan: [[0, 1]] };
  for (const [i, e] of edges.entries()) {
    const local = cumulative(distances[i], 1);
    for (const [j, [x, y]] of e.pts.slice(0, -1).entries()) {
      controlPoints.push({ x, y, t: us[i] + (us[i + 1] - us[i]) * local[j], nodeId: j === 0 ? e.from : undefined });
    }
    const duration = times[i + 1] - times[i];
    const speed = delay?.index === i ? e.nominalSpeedCmps * (duration - delay.seconds) / duration : e.nominalSpeedCmps;
    if (delay?.index === i) {
      simulation.speedKeys.push([times[i] + duration * 0.06, speed], [times[i] + duration * 0.94, speed]);
    } else simulation.speedKeys.push([(times[i] + times[i + 1]) / 2, speed]);
  }
  const last = edges.at(-1)!;
  const [x, y] = last.pts.at(-1)!;
  controlPoints.push({ x, y, t: 1, nodeId: last.to });
  simulation.speedKeys.unshift([0, edges[0].nominalSpeedCmps]);
  simulation.speedKeys.push([times[times.length - 1], last.nominalSpeedCmps]);
  us.forEach((u, i) => {
    simulation.uKnots.push([times[i], u]);
    simulation.landmarksTau[edges[i]?.from ?? last.to] ??= times[i];
  });
  return { controlPoints, simulation };
}

export interface Delay { index: number; seconds: number }
export function buildTimeline(edges: VesselEdge[], preset?: CatalogPresetSummary, delay?: Delay) {
  const legacy = preset?.id.endsWith('-v1') ? preset : undefined;
  const totalCm = legacy?.totalCm ?? Number(edges.reduce((s, e) => s + e.physiologicalLengthCm, 0).toFixed(6));
  const baseTime = legacy?.totalTauS ?? Math.min(52, Math.max(10, Math.ceil(edges.reduce((s, e) => s + travelTime(e), 0))));
  const totalTauS = baseTime + (delay?.seconds ?? 0);
  const classic = !delay && preset?.id === 'ibu-temple-v1';
  const { controlPoints, simulation } = classic ? { controlPoints: originalPoints, simulation: originalSimulation }
    : dynamicTimeline(edges, baseTime, delay);
  const model = createSimulationModel(simulation, totalCm, totalTauS);
  function tauAt(u: number) {
    if (u === 0 || u === 1) return u * totalTauS;
    // v3 omits two intermediate station times (ivc and ascending). Invert the original spline.
    let lo = 0, hi = totalTauS;
    for (let i = 0; i < 48; i++) {
      const mid = (lo + hi) / 2;
      if (model.mapUAtTau(mid) < u) lo = mid;
      else hi = mid;
    }
    return hi;
  }
  const anchors = controlPoints.filter(p => p.nodeId).map(({ t: u, nodeId }, i) =>
    ({ nodeId: nodeId!, u, tau: classic ? simulation.landmarksTau[nodeId!] ?? tauAt(u) : simulation.uKnots[i][0] }));
  const segments: ResolvedTrip['segments'] = edges.map((e, i) => {
    const { u: u0, tau: tau0 } = anchors[i], { u: u1, tau: tau1 } = anchors[i + 1];
    const traffic = !classic && e.traffic === 'work' ? 'smooth' : e.traffic;
    return {
      edgeId: e.id, fromNodeId: e.from, toNodeId: e.to, nameZh: e.nameZh, storyNameZh: e.storyNameZh,
      kind: e.kind, circulation: e.circulation, oxygenated: e.oxygenated, traffic, u0, u1, tau0, tau1,
      durationMs: Math.round(tau1 * 1000) - Math.round(tau0 * 1000), lengthCm: legacy ? model.distAt(tau1) - model.distAt(tau0) : e.physiologicalLengthCm,
      diameterMm: e.diameterMm,
      uberonId: e.uberonId, fmaId: e.fmaId
    };
  });
  const trafficRanges: TrafficRange[] = [];
  const cuts: Record<string, [number, TrafficRange['kind']]> = {
    villi: [0.04, 'smooth'], pulmonary_trunk: [0.409, 'slow'], lung_capillary: [0.44, 'smooth'], bifurcation: [0.733, 'smooth'],
  };
  for (const { u0, u1, traffic: kind, edgeId, fromNodeId } of segments) {
    const cut = classic && cuts[fromNodeId];
    if (cut) trafficRanges.push({ u0, u1: cut[0], kind, edgeId }, { u0: cut[0], u1, kind: cut[1], edgeId });
    else trafficRanges.push({ u0, u1, kind, edgeId });
  }
  return {
    anchors, simulation, segments, geometry: {
      controlPoints, totalCm, totalTauS, trafficRanges,
      peakSpeedCmps: model.peakSpeedCmps, avgSpeedCmps: model.avgSpeedCmps
    }
  };
}
