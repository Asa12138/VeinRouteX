import type { RoutePhysiologySummary, VesselEdge } from '@vein-taxi/contracts';
import { ANATOMICAL_NODES, CATALOG_ORGANS, VESSEL_EDGES } from '@vein-taxi/anatomy';

const outgoing = new Map<string,VesselEdge[]>();
for (const edge of VESSEL_EDGES) {
  if (!outgoing.has(edge.from)) outgoing.set(edge.from, []);
  outgoing.get(edge.from)!.push(edge);
}

export const travelTime = (edge: VesselEdge) => Math.max(0.25, edge.physiologicalLengthCm / edge.nominalSpeedCmps);

// Seed the frontier with the first hop. For A → A this excludes the empty path.
// All directed cycles in the atlas traverse both ventricles and a pulmonary bed.
export function shortestPath(origin: string, destination: string, closed?: string): VesselEdge[] | null {
  const frontier = new Map<string,number>();
  const previous = new Map<string,VesselEdge>();
  const settled = new Set<string>();
  function expand(id: string, cost: number) {
    for (const edge of outgoing.get(id) ?? []) {
      if (edge.id === closed || settled.has(edge.to)) continue;
      const next = cost + travelTime(edge) + 0.00001;
      if (next >= (frontier.get(edge.to) ?? Infinity)) continue;
      frontier.set(edge.to, next);
      previous.set(edge.to, edge);
    }
  }
  if (origin !== destination) settled.add(origin);
  expand(origin, 0);
  while (frontier.size) {
    let best = Infinity, id = '';
    for (const [node, cost] of frontier) if (cost < best) { best = cost; id = node; }
    if (id === destination) {
      const path: VesselEdge[] = [];
      do {
        const edge = previous.get(id)!;
        path.push(edge);
        id = edge.from;
      } while (id !== origin);
      return path.reverse();
    }
    frontier.delete(id);
    settled.add(id);
    expand(id, best);
  }
  return null;
}

export function summarize(edges: VesselEdge[]): RoutePhysiologySummary {
  const ids = [edges[0].from, ...edges.map(e => e.to)];
  const has = (...choices: string[]) => choices.some(id => ids.includes(id));
  const portal = ids.indexOf('portal'), liver = ids.indexOf('sinusoid',portal);
  const organStops = ids.flatMap(id => {
    const organ = CATALOG_ORGANS.find(o => o.primaryNodeId === id);
    if (organ) return [organ.id];
    const node = ANATOMICAL_NODES[id];
    return node.organId && ['chamber','capillary_bed','target'].includes(node.kind) ? [node.organId] : [];
  });
  return {
    passesLiverFirstPass: portal >= 0 && liver > portal && !ids.slice(0,portal).includes('left_ventricle'),
    passesPulmonaryLoop: has('lung_capillary','right_lung_capillary'),
    passesHeart: ids.some(id => ANATOMICAL_NODES[id].kind === 'chamber'),
    passesCoronary: has('left_coronary_artery','right_coronary_artery','coronary_myocardium','coronary_sinus'),
    passesBrainBBB: has('cerebral_capillary','right_cerebral_capillary','cerebellum'),
    passesKidney: has('right_kidney','left_kidney'), isRoundTrip: ids[0] === ids.at(-1),
    vesselCount: edges.filter(e => e.kind !== 'heart' && e.kind !== 'tissue').length,
    organStops: [...new Set(organStops)]
  };
}
