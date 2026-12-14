import type { CatalogResponse, Pt, ResolvedTrip, Vec2 } from '@vein-taxi/contracts';

// Map the original 006 illustration onto the new silhouette. Keep the shared
// simulation's time, distance, topology and control point parameters intact.
const torso = [[800,800],[1300,995],[1500,1140],[1840,1480],[2140,1590],[2600,1910],[3300,2430],[4050,3540],[4590,4550],[4750,4750]];
const arm = [[900,900],[1500,1230],[2120,1740],[2960,2520],[3215,2870],[3350,3040]];
function height(y: number, anchors: number[][]) {
  for (let i = 1; i < anchors.length; i++) {
    const [a, b] = anchors[i - 1];
    const [c, d] = anchors[i];
    if (y >= a && y <= c) return b + (y - a) * (d - b) / (c - a);
  }
  return y;
}

export function layoutPoint<T extends Vec2>(p: T): T {
  const { x, y } = p;
  const side = Math.sign(x - 540);
  const lateral = Math.abs(x - 540);
  if (y >= 900 && y < 3350 && lateral > 435) {
    const offset = Math.min(1, (lateral - 435) / 85);
    return { ...p, x: x + side * 82 * offset, y: height(y, arm) };
  }
  const waist = Math.max(0, 1 - Math.abs(y - 2460) / 550);
  return { ...p, x: x - (x - 540) * waist * 0.13, y: height(y, torso) };
}

export function layoutPair([x, y]: Pt): Pt {
  const p = layoutPoint({ x, y });
  return [p.x, p.y];
}

export function layoutCatalog(catalog: CatalogResponse): CatalogResponse {
  return {
    ...catalog,
    nodes: catalog.nodes.map(layoutPoint),
    organs: catalog.organs.map(layoutPoint),
    edges: catalog.edges.map(e => ({ ...e, pts: e.pts.map(layoutPair) })),
  };
}

export function layoutTrip(trip: ResolvedTrip): ResolvedTrip {
  return {
    ...trip,
    stations: trip.stations.map(layoutPoint),
    booking: { ...trip.booking, driverFrom: layoutPoint(trip.booking.driverFrom) },
    geometry: {
      ...trip.geometry,
      controlPoints: trip.geometry.controlPoints.map(layoutPoint),
      scatterBranches: trip.geometry.scatterBranches.map(b => ({ ...b, pts: b.pts.map(layoutPair) })),
    },
  };
}
