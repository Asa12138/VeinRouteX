import type {
  CatalogResponse, ResolvedTrip, ResolveRouteRequest, ResolveRouteResponse, VesselEdge, TripStation,
  UnsupportedRouteResponse, CarrierId, TargetRegionId, AdministrationId, CirculationKind
} from '@vein-taxi/contracts';
import { ANATOMICAL_NODES as nodes, ANATOMICAL_NODE_LIST, VESSEL_EDGES, outgoingEdges, GRAPH_VERSION } from '@vein-taxi/anatomy';
import { VERSIONS, DISCLAIMER, CONTENT_PACKS, SUBSTANCES, CARRIERS, ADMINISTRATIONS, TARGETS, PRESET_SUMMARIES, EVIDENCES } from '@vein-taxi/content';
import { narrate } from '@vein-taxi/storytelling';
import { buildTimeline } from './timing';

export function getCatalog(): CatalogResponse {
  return structuredClone({
    versions: VERSIONS, disclaimer: DISCLAIMER, contentPacks: CONTENT_PACKS, substances: SUBSTANCES,
    carriers: CARRIERS, administrations: ADMINISTRATIONS, targets: TARGETS, presets: PRESET_SUMMARIES, evidences: EVIDENCES, nodes: ANATOMICAL_NODE_LIST
  });
}

const reasons: Record<UnsupportedRouteResponse['code'], [string, string, string, string]> = {
  CELL_CANNOT_CROSS_EPITHELIUM: ['红细胞过不了肠壁', '红细胞个头太大，吞下去还会被消化。请从心脏站发车。', '完整红细胞不能经正常肠上皮吸收进入血液。', 'circulation'],
  BARRIER_NOT_VERIFIED: ['脑内通行证待核实', '开到脑血管和穿过血脑屏障是两件事。这条专题还没开放，试试咖啡因线。', '本模型尚未核定该物质的脑分布演示。不能据此推断其无法到达脑血管或绝对不能跨屏障。', 'bbb'],
  UNSUPPORTED_ADMINISTRATION: ['这个上车点暂未开放', '这位乘客没有这条线的车票，换个入口再试试。', '当前内容包未覆盖该物质与进入途径的组合。', 'bioavailability'],
  ROUTE_NOT_PHYSIOLOGICAL: ['这条线路接不上', '肺循环专列在左心收车。去其他器官要从左心室搭体循环线。', '肺循环观察段止于左心，体循环动脉段从左心室出发。', 'circulation'],
  CONTENT_NOT_REVIEWED: ['暂未收录这组搭配', '先试试下方的精选路线吧。', '当前载具、目标或图谱版本尚未纳入本版模型。', 'hra-vccf'],
};

function reject(req: ResolveRouteRequest, code: UnsupportedRouteResponse['code']): UnsupportedRouteResponse {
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

type Stage = [CirculationKind, string];
// Each stage is solved independently, so adding a shortcut edge cannot bypass a required organ.
function stages(admin: AdministrationId, end: string): Stage[] {
  const plan: Stage[] = [];
  if (admin === 'oral') plan.push(['portal', 'portal'], ['portal', 'sinusoid'], ['portal', 'hepatic_vein'], ['systemic', 'ivc'], ['systemic', 'right_atrium']);
  if (admin === 'iv_arm') plan.push(['systemic', 'svc'], ['systemic', 'right_atrium']);
  if (admin !== 'systemic_circuit') {
    for (const id of ['right_ventricle', 'pulmonary_trunk', 'lung_capillary', 'pulmonary_vein', 'left_atrium', 'left_ventricle']) plan.push(['pulmonary', id]);
  }
  if (admin !== 'pulmonary_circuit') plan.push(['systemic', 'arch'], ['systemic', end]);
  return plan;
}

function findStage(from: string, [phase, end]: Stage, carrier: CarrierId, seen = new Set<string>()): VesselEdge[] | null {
  if (from === end) return [];
  if (seen.has(from)) return null;
  seen.add(from);
  for (const e of outgoingEdges(from)) {
    if (e.circulation !== phase && !(phase === 'systemic' && e.circulation === 'microcirculation')) continue;
    // At the wall the tracked molecule dissociates. Albumin never traverses the tissue edge.
    const riding = e.kind === 'tissue' && carrier === 'albumin' ? 'free_plasma' : carrier;
    if (!e.allowedCarriers.includes(riding)) continue;
    const rest = findStage(e.to, [phase, end], carrier, seen);
    if (rest) return [e, ...rest];
  }
  return null;
}

function solve(admin: AdministrationId, target: TargetRegionId, carrier: CarrierId, walk: boolean) {
  let current = ADMINISTRATIONS.find(a => a.id === admin)!.originNodeId;
  let end = TARGETS.find(t => t.id === target)!.nodeId;
  if (!walk && target === 'left_temple') end = 'capillary';
  if (!walk && target === 'left_knee') end = 'left_knee_capillary';
  const path: VesselEdge[] = [];
  for (const stage of stages(admin, end)) {
    const leg = findStage(current, stage, carrier);
    if (!leg) return null;
    path.push(...leg);
    current = stage[1];
  }
  return path;
}

export function resolveRoute(req: ResolveRouteRequest): ResolveRouteResponse {
  const { substanceId, administration, targetId } = req;
  const sub = SUBSTANCES.find(s => s.id === substanceId);
  if (!sub || (req.graphVersion !== undefined && req.graphVersion !== GRAPH_VERSION)) return reject(req, 'CONTENT_NOT_REVIEWED');
  if (substanceId === 'rbc_oxygen' && administration === 'oral') return reject(req, 'CELL_CANNOT_CROSS_EPITHELIUM');
  if (!sub.allowedAdministrations.includes(administration)) return reject(req, 'UNSUPPORTED_ADMINISTRATION');
  if ((administration === 'pulmonary_circuit') !== (targetId === 'left_heart')) return reject(req, 'ROUTE_NOT_PHYSIOLOGICAL');
  if (targetId === 'cerebral_capillary' && !sub.allowedTargets.includes(targetId)) return reject(req, 'BARRIER_NOT_VERIFIED');
  const carrierId = req.carrierId ?? sub.defaultCarrierId;
  if (!sub.allowedCarriers.includes(carrierId) || !sub.allowedTargets.includes(targetId)) return reject(req, 'CONTENT_NOT_REVIEWED');
  const carrier = CARRIERS.find(c => c.id === carrierId)!;
  const edges = solve(administration, targetId, carrierId, substanceId === 'ibuprofen');
  if (!edges?.length) return reject(req, 'ROUTE_NOT_PHYSIOLOGICAL');
  const preset = PRESET_SUMMARIES.find(p => p.substanceId === substanceId && p.administration === administration &&
    p.targetId === targetId && p.carrierId === carrierId);
  const { anchors, simulation, segments, geometry } = buildTimeline(edges, preset);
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
  const { scatterBranches, ...story } = narrate(sub, carrier, targetId, stations, segments, preset);
  const refs = new Set(edges.flatMap(e => e.evidenceIds));
  if (substanceId !== 'rbc_oxygen') refs.add('bioavailability');
  if (substanceId === 'ibuprofen') { refs.add('ibuprofen'); refs.add('synovial'); }
  if (substanceId === 'caffeine') refs.add('caffeine');
  const chest = stations.filter(s => nodes[s.nodeId].chestDetail);
  const result: ResolvedTrip = {
    routeId: preset?.id ?? [substanceId, carrierId, administration, targetId, GRAPH_VERSION].join('-'),
    presetId: preset?.id, status: 'supported', contentPack: sub.contentPack, versions: VERSIONS, modelKind: 'illustrative',
    substanceId, carrierId, administration, originNodeId: edges[0].from, targetId, simulation, segments, stations, ...story,
    geometry: {
      ...geometry, scatterBranches, walkStartU: segments.find(e => e.kind === 'tissue')?.u0,
      turnArrows: stations.filter(s => ['portal', 'arch', 'bifurcation', 'abdominal_aorta', 'aortic_bifurcation'].includes(s.nodeId))
        .map(({ u, nodeId }) => ({ u, nodeId })),
      pulmonaryCrossing: byId.lung_capillary ? { fromU: byId.pulmonary_trunk.u, toU: byId.pulmonary_vein.u } : undefined
    },
    cameraFocusHints: { chestStartTau: chest[0]?.tau, chestEndTau: chest.at(-1)?.tau, overviewCy: 2280, overviewScale: 0.16 },
    evidenceIds: [...refs],
  };
  return structuredClone(result);
}

export function getPresetTrip(presetId: string): ResolvedTrip | null {
  const p = PRESET_SUMMARIES.find(p => p.id === presetId);
  if (!p) return null;
  const trip = resolveRoute(p);
  return trip.status === 'supported' ? trip : null;
}

export function validateGraphConnectivity() {
  const errors: string[] = [];
  const visited = new Set<string>();
  function visit(id: string) {
    if (visited.has(id)) return;
    visited.add(id);
    for (const e of outgoingEdges(id)) visit(e.to);
  }
  for (const a of ADMINISTRATIONS) visit(a.originNodeId);
  for (const n of ANATOMICAL_NODE_LIST) if (!visited.has(n.id)) errors.push('Unreachable: ' + n.id);
  for (const e of VESSEL_EDGES) if (!nodes[e.from] || !nodes[e.to]) errors.push('Dangling: ' + e.id);
  for (const s of SUBSTANCES) for (const a of s.allowedAdministrations) for (const t of s.allowedTargets) {
    if ((a === 'pulmonary_circuit') !== (t === 'left_heart')) continue;
    if (!solve(a, t, s.defaultCarrierId, s.id === 'ibuprofen')) errors.push([s.id, a, t].join('/'));
  }
  return { ok: errors.length === 0, errors, nodeCount: ANATOMICAL_NODE_LIST.length, edgeCount: VESSEL_EDGES.length };
}
