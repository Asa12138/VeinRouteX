import type {
  CatalogResponse, ResolvedTrip, ResolveRouteRequest, ResolveRouteResponse, VesselEdge, TripStation,
  UnsupportedRouteResponse, PlanRouteRequest, CatalogPresetSummary, CatalogSubstance, CarrierId, RoadCondition
} from '@vein-taxi/contracts';
import { ANATOMICAL_NODES as nodes, ANATOMICAL_NODE_LIST, VESSEL_EDGES, outgoingEdges, GRAPH_VERSION, CATALOG_ORGANS, VCCF_VESSEL_COUNT } from '@vein-taxi/anatomy';
import { VERSIONS, DISCLAIMER, CONTENT_PACKS, SUBSTANCES, CARRIERS, ADMINISTRATIONS, TARGETS, PRESET_SUMMARIES, EVIDENCES } from '@vein-taxi/content';
import { narrate } from '@vein-taxi/storytelling';
import { buildTimeline } from './timing';

import { shortestPath, summarize } from './path';
export { searchAnatomicalNodes } from './search';

export function getCatalog(): CatalogResponse {
  return structuredClone({
    versions: VERSIONS, disclaimer: DISCLAIMER, contentPacks: CONTENT_PACKS, substances: SUBSTANCES,
    carriers: CARRIERS, administrations: ADMINISTRATIONS, targets: TARGETS, presets: PRESET_SUMMARIES, evidences: EVIDENCES, nodes: ANATOMICAL_NODE_LIST,
    edges: VESSEL_EDGES, organs: CATALOG_ORGANS, atlasStats: {
      nodeCount: ANATOMICAL_NODE_LIST.length, edgeCount: VESSEL_EDGES.length,
      organCount: CATALOG_ORGANS.length, vccfVesselCount: VCCF_VESSEL_COUNT,
    }
  });
}

const reasons: Record<UnsupportedRouteResponse['code'], [string, string, string, string]> = {
  NODE_NOT_FOUND: ['找不到这个站点','请在地图上重新选一个起点和终点。','起点或终点未收录在当前图谱中。','hra-vccf'],
  CELL_CANNOT_CROSS_EPITHELIUM: ['红细胞过不了肠壁', '红细胞个头太大，吞下去还会被消化。请从心脏站发车。', '完整红细胞不能经正常肠上皮吸收进入血液。', 'circulation'],
  BARRIER_NOT_VERIFIED: ['脑内通行证待核实', '开到脑血管和穿过血脑屏障是两件事。这条专题还没开放，试试咖啡因线。', '本模型尚未核定该物质的脑分布演示。不能据此推断其无法到达脑血管或绝对不能跨屏障。', 'bbb'],
  UNSUPPORTED_ADMINISTRATION: ['这个上车点暂未开放', '这位乘客没有这条线的车票，换个入口再试试。', '当前内容包未覆盖该物质与进入途径的组合。', 'bioavailability'],
  ROUTE_NOT_PHYSIOLOGICAL: ['这条线路接不上', '肺循环专列在左心收车。去其他器官要从左心室搭体循环线。', '肺循环观察段止于左心，体循环动脉段从左心室出发。', 'circulation'],
  CONTENT_NOT_REVIEWED: ['暂未收录这组搭配', '先试试下方的精选路线吧。', '当前载具、目标或图谱版本尚未纳入本版模型。', 'hra-vccf'],
};

function reject(req: Partial<ResolveRouteRequest>, code: UnsupportedRouteResponse['code']): UnsupportedRouteResponse {
  const sub = SUBSTANCES.find(s => s.id === req.substanceId);
  const [title, explanationStory, explanationAnatomy, source] = reasons[code];
  const allowedTargets = sub?.allowedTargets.filter(t => req.administration === 'pulmonary_circuit'
    ? t === 'left_heart' : req.administration !== 'systemic_circuit' || t !== 'left_heart');
  const suggested = PRESET_SUMMARIES.filter(p => p.substanceId === req.substanceId);
  if (code === 'BARRIER_NOT_VERIFIED') suggested.unshift(PRESET_SUMMARIES.find(p => p.id === 'caffeine-brain-v1')!);
  return {
    status: 'unsupported', code, title, explanationStory, explanationAnatomy, evidenceIds: [source],
    suggestedPresetIds: (suggested.length ? suggested : PRESET_SUMMARIES.slice(0, 2)).map(p => p.id),
    allowedAdministrations: sub?.allowedAdministrations, allowedTargets
  };
}

export function planPointToPointRoute(req: PlanRouteRequest): ResolveRouteResponse {
  const {originNodeId: from, destinationNodeId: to, substanceId = 'iv_tracer'} = req;
  if (!Object.hasOwn(nodes,from) || !Object.hasOwn(nodes,to)) return reject(req,'NODE_NOT_FOUND');
  if (substanceId === 'rbc_oxygen' && from === 'villi') return reject(req,'CELL_CANNOT_CROSS_EPITHELIUM');
  if (from === to && req.allowRoundTrip === false) return {
    ...reject(req,'ROUTE_NOT_PHYSIOLOGICAL'), title:'起终点相同', explanationStory:'换一个终点，或开启环游。',
    explanationAnatomy:'同站路线需要允许完整循环。'
  };
  const sub = SUBSTANCES.find(s => s.id === substanceId);
  if (!sub || (req.graphVersion !== undefined && req.graphVersion !== GRAPH_VERSION)) return reject(req,'CONTENT_NOT_REVIEWED');
  const carrier = req.carrierId ?? sub.defaultCarrierId;
  if (!sub.allowedCarriers.includes(carrier)) return reject(req,'CONTENT_NOT_REVIEWED');
  const edges = shortestPath(from,to);
  if (!edges) return reject(req,'ROUTE_NOT_PHYSIOLOGICAL');
  return assemble(edges, sub, carrier, 'custom_node', to);
}

export function resolveRoute(req: ResolveRouteRequest): ResolveRouteResponse {
  const { substanceId, administration, targetId } = req;
  const sub = SUBSTANCES.find(s => s.id === substanceId);
  if (!sub || (req.graphVersion !== undefined && req.graphVersion !== GRAPH_VERSION)) return reject(req, 'CONTENT_NOT_REVIEWED');
  if (substanceId === 'rbc_oxygen' && administration === 'oral') return reject(req, 'CELL_CANNOT_CROSS_EPITHELIUM');
  if (!sub.allowedAdministrations.includes(administration)) return reject(req, 'UNSUPPORTED_ADMINISTRATION');
  if ((administration === 'pulmonary_circuit') !== (targetId === 'left_heart')) return reject(req, 'ROUTE_NOT_PHYSIOLOGICAL');
  if (targetId === 'cerebral_capillary' && (!sub.allowedTargets.includes(targetId) || (substanceId === 'iv_tracer' && administration === 'iv_arm'))) return reject(req, 'BARRIER_NOT_VERIFIED');
  const carrierId = req.carrierId ?? sub.defaultCarrierId;
  if (!sub.allowedCarriers.includes(carrierId) || !sub.allowedTargets.includes(targetId)) return reject(req, 'CONTENT_NOT_REVIEWED');
  const origin = ADMINISTRATIONS.find(a => a.id === administration)!.originNodeId;
  const destination = TARGETS.find(t => t.id === targetId)!.nodeId;
  const end = substanceId === 'ibuprofen' ? destination : targetId === 'left_temple' ? 'capillary'
    : targetId === 'left_knee' ? 'left_knee_capillary' : destination;
  const edges = shortestPath(origin,end);
  if (!edges?.length) return reject(req, 'ROUTE_NOT_PHYSIOLOGICAL');
  const preset = PRESET_SUMMARIES.find(p => p.substanceId === substanceId && p.administration === administration &&
    p.targetId === targetId && p.carrierId === carrierId);
  return assemble(edges,sub,carrierId,administration,targetId,preset);
}

function assemble(edges: VesselEdge[], sub: CatalogSubstance, carrierId: CarrierId,
  administration: ResolvedTrip['administration'], targetId: string, preset?: CatalogPresetSummary, delay?: import('./timing').Delay): ResolvedTrip {
  const substanceId = sub.id;
  const carrier = CARRIERS.find(c => c.id === carrierId)!;
  const destinationNodeId = edges.at(-1)!.to;
  const routeSummary = summarize(edges);
  const { anchors, simulation, segments, geometry } = buildTimeline(edges, preset, delay);
  const stations: TripStation[] = anchors.map(anchor => {
    const n = nodes[anchor.nodeId];
    return {
      ...anchor, x: n.x, y: n.y, nameStory: n.storyNameZh, nameAnatomy: n.nameZh,
      summaryStory: n.summaryStory, summaryAnatomy: n.summaryAnatomy, physiologyNote: n.physiologyNote,
      uberonId: n.uberonId, fmaId: n.fmaId, evidenceIds: n.evidenceIds
    };
  });
  const byId = Object.fromEntries(stations.map(s => [s.nodeId, s]));
  function annotate(id: string, evidence: string, physiologyNote: string) {
    const station = byId[id];
    if (!station) return;
    station.evidenceIds = [...new Set([...station.evidenceIds, evidence])];
    station.physiologyNote = physiologyNote;
  }
  annotate('sinusoid', 'bioavailability', '首过代谢的程度因物质而异，画面中的堵车时间是剧情设定。');
  annotate('arm_iv_entry', 'bioavailability', '静脉入路绕过肝首过，此后仍可随血流到达肝脏。');
  if (substanceId === 'ibuprofen') {
    annotate('walk', 'synovial', '布洛芬能与白蛋白可逆结合，本段追踪解离后的游离分子。');
    annotate('left_knee', 'synovial', '研究在关节滑液中检测到游离与结合态布洛芬。');
    annotate('temple', 'ibuprofen', '布洛芬抑制 COX，减少前列腺素合成。这里仅举例展示一处分布位置。');
  }
  if (substanceId === 'caffeine') annotate('cerebral_capillary', 'caffeine', '咖啡因可通过血脑屏障，在中枢拮抗腺苷受体。');
  // For intravascular passengers tissue POIs denote adjacent perfusion only.
  if (substanceId !== 'ibuprofen') for (const segment of segments) {
    if (segment.kind !== 'tissue') continue;
    segment.kind = 'capillary';
    segment.traffic = 'slow';
    for (const r of geometry.trafficRanges) if (r.edgeId === segment.edgeId) r.kind = 'slow';
  }
  const alternatives = edges.map(edge => outgoingEdges(edge.from).filter(
    other => other.id !== edge.id && other.kind === 'artery' && edge.kind === 'artery'));
  const { scatterBranches, ...story } = narrate(sub, carrier, targetId, stations, segments, preset, alternatives, routeSummary);
  const gas = story.events.find(e => e.id === 'gas');
  const atTime = (tau:number) => stations.find(s => s.tau === tau)!.u;
  const refs = new Set(edges.flatMap(e => e.evidenceIds));
  refs.add('geometry');
  if (substanceId === 'nitroglycerin') refs.add('nitrates');
  if (substanceId !== 'rbc_oxygen') refs.add('bioavailability');
  if (substanceId === 'ibuprofen') { refs.add('ibuprofen'); refs.add('synovial'); }
  if (substanceId === 'caffeine') refs.add('caffeine');
  const chest = stations.filter(s => nodes[s.nodeId].chestDetail);
  const result: ResolvedTrip = {
    destinationNodeId, routeSummary, routeKind: preset ? 'preset' : administration === 'custom_node' ? 'point_to_point' : 'custom_combo',
    routeId: preset?.id ?? [substanceId, carrierId, administration, ...(administration === 'custom_node' ? [edges[0].from] : []), targetId, GRAPH_VERSION].join('-'),
    presetId: preset?.id, status: 'supported', contentPack: sub.contentPack, versions: VERSIONS, modelKind: 'illustrative',
    substanceId, carrierId, administration, originNodeId: edges[0].from, targetId, simulation, segments, stations, ...story,
    geometry: {
      ...geometry, scatterBranches, walkStartU: segments.find(e => e.kind === 'tissue')?.u0,
      turnArrows: stations.filter(s => ['portal', 'arch', 'bifurcation', 'abdominal_aorta', 'aortic_bifurcation'].includes(s.nodeId))
        .map(({ u, nodeId }) => ({ u, nodeId })),
      pulmonaryCrossing: gas ? { fromU: atTime(gas.startTau), toU: atTime(gas.endTau) } : undefined
    },
    cameraFocusHints: { chestStartTau: chest[0]?.tau, chestEndTau: chest.at(-1)?.tau, overviewCy: 2280, overviewScale: 0.16 },
    evidenceIds: [...refs],
  };
  return structuredClone(result);
}

export function getPresetTrip(presetId: string): ResolvedTrip | null {
  const p = PRESET_SUMMARIES.find(p => p.id === presetId);
  if (!p) return null;
  if (p.administration === 'custom_node') {
    const edges = shortestPath(p.originNodeId!,p.destinationNodeId!);
    return edges && assemble(edges,SUBSTANCES.find(s => s.id === p.substanceId)!,p.carrierId,p.administration,p.targetId,p);
  }
  const trip = resolveRoute({...p,administration:p.administration});
  return trip.status === 'supported' ? trip : null;
}

export function validateWholeBodyReachability() {
  const errors: string[] = [];
  for (const n of ANATOMICAL_NODE_LIST) {
    if (!shortestPath(n.id,'right_atrium')) errors.push('Cannot return: '+n.id);
    if (!shortestPath('left_ventricle',n.id)) errors.push('Cannot perfuse: '+n.id);
  }
  return {ok: errors.length === 0, errors, nodeCount: ANATOMICAL_NODE_LIST.length, edgeCount: VESSEL_EDGES.length};
}

export function validateGraphConnectivity() {
  const result = validateWholeBodyReachability();
  for (const e of VESSEL_EDGES) if (!nodes[e.from] || !nodes[e.to]) result.errors.push('Dangling: ' + e.id);
  for (const s of SUBSTANCES) for (const a of s.allowedAdministrations) for (const t of s.allowedTargets) {
    if ((a === 'pulmonary_circuit') !== (t === 'left_heart')) continue;
    const from = ADMINISTRATIONS.find(item => item.id === a)?.originNodeId;
    const to = TARGETS.find(item => item.id === t)?.nodeId;
    if (!from || !to || !shortestPath(from,to)) result.errors.push([s.id,a,t].join('/'));
  }
  return {...result,ok:result.errors.length === 0};
}

// Route an illustrative passenger through existing directed vessels. Never invent a bypass.
export function planExpressRoute(sub: CatalogSubstance, from: string, to: string, road: RoadCondition, original?: ResolvedTrip) {
  const base = shortestPath(from, to);
  if (!base) return null;
  let edges = base;
  const arteries = base.filter(e => e.kind === 'artery' && e.circulation === 'systemic');
  let affected = road === 'inflammation' ? base.slice().reverse().find(e => e.kind === 'capillary' || nodes[e.to].kind === 'capillary_bed')
    : road === 'clear' ? undefined : arteries[arteries.length - 1];
  if (road === 'thrombus') {
    // Prefer a branch with another feeding artery and the same circulation.
    for (const edge of arteries.slice().reverse()) {
      if (!['cerebral_capillary','right_cerebral_capillary','coronary_myocardium'].includes(to)) break;
      const alternate = shortestPath(from, to, edge.id);
      if (!alternate || alternate.length > base.length + 6) continue;
      const originalBeds = base.filter(e => e.kind === 'capillary').length;
      if (alternate.filter(e => e.kind === 'capillary').length > originalBeds) continue;
      edges = alternate;
      affected = edge;
      break;
    }
  }
  const detour = edges !== base;
  const delay = affected && !detour ? {
    index: edges.indexOf(affected),
    seconds: road === 'thrombus' ? 12 : road === 'plaque' ? 8 : 5,
  } : undefined;
  if (delay) edges = edges.map((e, i) => i === delay.index ?
    {...e, traffic: road === 'thrombus' ? 'severe' : 'jam'} : e);
  const preset = original?.presetId ? PRESET_SUMMARIES.find(p => p.id === original.presetId) : undefined;
  const trip = assemble(edges, sub, original?.carrierId ?? sub.defaultCarrierId,
    original?.administration ?? 'custom_node', original?.targetId ?? to, detour ? undefined : preset, delay);
  return { trip, detour, affected, delay };
}
