import { describe, expect, it } from 'vitest';
import { ANATOMICAL_NODES, VESSEL_EDGES, VESSEL_EDGE_MAP } from '@vein-taxi/anatomy';
import { createRouteGeometry, smoothSvgPath, pointAtArc, sampleSpline } from '@vein-taxi/geometry';
import { createSimulationModel, formatDistance, formatSpeed } from '@vein-taxi/simulation';
import type { ResolveRouteRequest, ResolvedTrip } from '@vein-taxi/contracts';
import { getCatalog, getPresetTrip, resolveRoute, planPointToPointRoute, searchAnatomicalNodes, validateWholeBodyReachability, validateGraphConnectivity } from './index';

const catalog = getCatalog();
const trip = (id: string) => getPresetTrip(id)!;
const ids = (t: ResolvedTrip) => t.stations.map(s => s.nodeId);
const lung = ['right_atrium', 'right_ventricle', 'pulmonary_trunk', 'lung_capillary', 'pulmonary_vein', 'left_atrium', 'left_ventricle'];

describe('directed anatomical graph', () => {
  it('connects every node, with real anchors, directional edges and resolvable evidence', () => {
    expect(validateGraphConnectivity()).toEqual({ ok: true, errors: [], nodeCount: 136, edgeCount: 177 });
    expect(Object.keys(VESSEL_EDGE_MAP)).toHaveLength(VESSEL_EDGES.length);
    for (const item of [...catalog.nodes, ...VESSEL_EDGES]) {
      expect(item.uberonId ?? item.fmaId).toMatch(/^(UBERON|FMA):\d+$/);
      expect(item.evidenceIds.length).toBeGreaterThan(0);
      for (const key of item.evidenceIds) expect(catalog.evidences[key]?.url).toMatch(/^https:/);
    }
    for (const e of VESSEL_EDGES) {
      const a = ANATOMICAL_NODES[e.from], b = ANATOMICAL_NODES[e.to];
      expect(e.pts[0]).toEqual([a.x, a.y]);
      expect(e.pts.at(-1)).toEqual([b.x, b.y]);
    }
    expect(ANATOMICAL_NODES.arm_iv_entry).toMatchObject({ x: -102, y: 2400, side: 'right' });
    expect(ANATOMICAL_NODES.ascending.uberonId).toBe('UBERON:0001496');
    expect(ANATOMICAL_NODES.right_kidney.x).toBeLessThan(540);
    expect(ANATOMICAL_NODES.left_knee.x).toBeGreaterThan(540);
  });

  it('preserves 006 v3 control points, log-speed integral, landmark times and story', () => {
    const t = trip('ibu-temple-v1');
    expect(t.geometry).toMatchObject({ totalCm: 126, totalTauS: 36, walkStartU: 0.94 });
    expect(t.geometry.controlPoints).toHaveLength(40);
    expect(t.booking).toMatchObject({ driverName: '阿白师傅', atpCost: 38 });
    expect(t.booking.arrivalMechanismAnatomy).toContain('COX');
    expect(t.simulation.landmarksTau).toMatchObject({ sinusoid: 5.8, hepatic_vein: 14.4, eject: 24.04, walk: 29.2, arrive: 36 });
    expect(t.simulation.speedKeys).toContainEqual([24.83, 145]);
    expect(t.geometry.peakSpeedCmps).toBeCloseTo(131.00736857, 6);
    expect(t.geometry.controlPoints).toContainEqual({ x: 764, y: 1538, t: 0.398, nodeId: undefined });
    expect(t.events.map(e => e.id)).toEqual(['first-pass', 'gas', 'scatter', 'plaque', 'walk']);
    expect(t.geometry.trafficRanges.find(r => r.kind === 'work')).toMatchObject({ u0: 0.69, u1: 0.733 });
    const sim = createSimulationModel(t.simulation, 126, 36);
    expect(sim.suggestedRateAtTau(25)).toBeCloseTo(0.2);
    expect(sim.suggestedRateAtTau(31)).toBe(2);
  });

  it('uses the correct side of the heart and the correct arterial branch', () => {
    const pulmonary = trip('rbc-pulmonary-v1');
    expect(ids(pulmonary)).toEqual(lung);
    expect(pulmonary.segments.map(s => s.oxygenated)).toEqual([false, false, false, true, true, true]);
    expect(ids(trip('rbc-renal-v1'))).toEqual(['left_ventricle', 'eject', 'ascending', 'arch', 'descending_aorta', 'abdominal_aorta', 'right_renal_artery', 'right_kidney']);
    expect(ids(trip('ibu-knee-v1')).slice(-6)).toEqual(['aortic_bifurcation', 'left_common_iliac_artery', 'left_femoral', 'left_popliteal', 'left_knee_capillary', 'left_knee']);
    expect(ids(trip('caffeine-brain-v1')).slice(-4)).toEqual(['bifurcation', 'left_ica', 'cerebral_artery', 'cerebral_capillary']);
    expect(ids(trip('iv-arm-head-v1')).slice(-3)).toEqual(['bifurcation', 'temporal', 'head_vessels']);
  });

  it.each(catalog.presets)('$id has consistent geometry, clock, events and evidence', p => {
    const t = trip(p.id);
    expect(t.presetId).toBe(p.id);
    const g = createRouteGeometry(t.geometry.controlPoints);
    const sim = createSimulationModel(t.simulation, p.totalCm, p.totalTauS);
    expect(t.segments.reduce((v, s) => v + s.lengthCm, 0)).toBeCloseTo(p.totalCm, 7);
    expect(t.segments.reduce((v, s) => v + s.durationMs, 0)).toBeCloseTo(p.totalTauS * 1000);
    expect(sim.distAt(-2)).toBe(0);
    expect(sim.distAt(p.totalTauS)).toBe(p.totalCm);
    expect(t.stations.length).toBe(t.segments.length + 1);
    for (const s of t.stations) {
      expect(sim.mapUAtTau(s.tau)).toBeCloseTo(s.u, 9);
      expect(g.pointAtU(s.u)).toEqual({ x: s.x, y: s.y });
      expect(g.uAtArc(g.arcAtU(s.u))).toBeCloseTo(s.u, 8);
    }
    for (const s of t.segments) {
      expect(s.u1).toBeGreaterThan(s.u0);
      expect(s.tau1).toBeGreaterThan(s.tau0);
      expect(s.lengthCm).toBeGreaterThan(0);
    }
    let last = 0;
    for (let i = 1; i <= 200; i++) {
      const u = sim.mapUAtTau(p.totalTauS * i / 200);
      expect(u).toBeGreaterThanOrEqual(last);
      last = u;
    }
    for (const e of t.events) {
      expect(e.startTau).toBeGreaterThanOrEqual(0);
      expect(e.endTau).toBeGreaterThan(e.startTau);
      expect(e.endTau).toBeLessThanOrEqual(p.totalTauS);
    }
    for (const id of t.evidenceIds) expect(catalog.evidences[id]).toBeDefined();
    for (const b of t.geometry.scatterBranches) {
      const pos = g.pointAtU(b.splitU);
      expect(b.pts[0]).toEqual([pos.x, pos.y]);
      expect(sim.mapUAtTau(b.splitTau)).toBeCloseTo(b.splitU);
    }
  });

  it('checks all 468 combinations against the physiological entry and destination rules', () => {
    let supported = 0, custom = 0;
    for (const s of catalog.substances) for (const a of catalog.administrations) for (const target of catalog.targets) {
      const t = resolveRoute({ substanceId: s.id, administration: a.id, targetId: target.id });
      const validAdmin = s.allowedAdministrations.includes(a.id) && (a.id === 'pulmonary_circuit') === (target.id === 'left_heart');
      const validTarget = s.allowedTargets.includes(target.id) && !(s.id === 'iv_tracer' && a.id === 'iv_arm' && target.id === 'cerebral_capillary');
      expect(t.status === 'supported').toBe(validTarget && validAdmin);
      if (t.status === 'unsupported') {
        expect(t.suggestedPresetIds.length).toBeGreaterThan(0);
        continue;
      }
      supported++;
      if (!t.presetId) custom++;
      const path = ids(t);
      expect(path[0]).toBe(a.originNodeId);
      if (a.id === 'oral') expect(path.slice(0, 7)).toEqual(['villi', 'portal', 'liver_in', 'sinusoid', 'hepatic_vein', 'liver_out', 'ivc']);
      if (a.id === 'iv_arm') expect(path.slice(0, 5)).toEqual(['arm_iv_entry','right_cubital_vein','right_subclavian','right_brachiocephalic_vein','svc']);
      if (a.id !== 'systemic_circuit' && a.id !== 'inhaled') expect(path.slice(path.indexOf('right_atrium'), path.indexOf('left_ventricle') + 1)).toEqual(lung);
      if (path.includes('arch')) expect(t.geometry.scatterBranches.length).toBeGreaterThan(0);
      expect(t.geometry.walkStartU !== undefined).toBe(s.id === 'ibuprofen' && ['left_temple', 'left_knee'].includes(target.id));
    }
    expect([supported, custom]).toEqual([49, 41]);
  });

  it('explains rejections and handles mismatched versions and carrier choices', () => {
    const req: ResolveRouteRequest = { substanceId: 'ibuprofen', administration: 'oral', targetId: 'left_temple' };
    for (const [changes, code] of [
      [{ substanceId: 'rbc_oxygen' }, 'CELL_CANNOT_CROSS_EPITHELIUM'],
      [{ targetId: 'cerebral_capillary' }, 'BARRIER_NOT_VERIFIED'],
      [{ administration: 'iv_arm' }, 'UNSUPPORTED_ADMINISTRATION'],
      [{ substanceId: 'rbc_oxygen', administration: 'pulmonary_circuit' }, 'ROUTE_NOT_PHYSIOLOGICAL'],
      [{ graphVersion: '0' }, 'CONTENT_NOT_REVIEWED'],
      [{ carrierId: 'erythrocyte' }, 'CONTENT_NOT_REVIEWED'],
    ] as const) expect(resolveRoute({ ...req, ...changes })).toMatchObject({ status: 'unsupported', code });
    expect(getPresetTrip('unknown')).toBeNull();
  });

  it('clamps spline and path samples and keeps Chinese display units', () => {
    const g = createRouteGeometry([{ x: 0, y: 10, t: 0 }, { x: 0, y: 0, t: 1 }]);
    expect(g.headingAtU(0.5)).toBeCloseTo(0);
    expect(g.pathSlice(-1, 2)).toMatch(/^M .* L 0.0 0.0$/);
    expect(g.pathSlice(1, 1)).toBe('');
    const points = sampleSpline([[0, 0], [3, 4]]);
    expect(pointAtArc(points, 10)).toEqual([3, 4]);
    expect(smoothSvgPath([[1, 0], [3, 4], [5, 6]], true)).toMatch(/Z$/);
    expect(formatDistance(126)).toEqual({ value: '1.26', unit: '米' });
    expect(formatDistance(0.003)).toEqual({ value: '30', unit: '微米' });
    expect(formatSpeed(0.003)).toEqual({ value: '30', unit: 'μm/s' });
  });
});

function plan(originNodeId: string, destinationNodeId: string) {
  const r = planPointToPointRoute({ originNodeId, destinationNodeId });
  if (r.status !== 'supported') throw new Error(r.code);
  return r;
}

describe('whole-body navigation', () => {
  it('closes a directed loop through both ventricles and lungs at every landmark', () => {
    expect(validateWholeBodyReachability()).toMatchObject({ ok:true,errors:[] });
    expect(catalog.atlasStats).toEqual({ nodeCount:catalog.nodes.length, edgeCount:catalog.edges.length,
      organCount:catalog.organs.length, vccfVesselCount:1082 });
    expect(catalog.presets).toHaveLength(10);
    expect(catalog.organs.length).toBeGreaterThanOrEqual(18);
    for (const o of catalog.organs) {
      expect(ANATOMICAL_NODES[o.primaryNodeId]).toMatchObject({x:o.x, y:o.y});
      expect(searchAnatomicalNodes(o.uberonId).results.map(r => r.nodeId)).toContain(o.primaryNodeId);
    }
    for (const {id,diameterMm,region,aliases} of catalog.nodes) {
      expect(diameterMm).toBeGreaterThan(0);
      expect(region).toBeTruthy();
      expect(aliases!.length).toBeGreaterThan(1);
      const r = plan(id,id);
      expect(r.routeSummary).toMatchObject({ isRoundTrip:true, passesPulmonaryLoop:true, passesHeart:true });
      expect(ids(r)).toEqual(expect.arrayContaining(['right_atrium','left_ventricle','right_ventricle']));
      expect(ids(r).filter(n => n === id)).toHaveLength(2);
      expect(new Set(ids(r)).size).toBe(r.segments.length);
      expect(r.stations[0].tau).toBe(0);
      expect(r.stations.at(-1)!.tau).toBe(r.geometry.totalTauS);
      expect(r.segments.every(s => s.tau1 > s.tau0 && s.diameterMm! > 0)).toBe(true);
      expect(r.events.every(e => e.startTau >= 0 && e.endTau > e.startTau && e.endTau <= r.geometry.totalTauS)).toBe(true);
      expect(r.geometry.totalTauS).toBeLessThanOrEqual(52);
      expect(r.geometry.totalCm).toBeCloseTo(r.segments.reduce((sum,s) => sum+VESSEL_EDGE_MAP[s.edgeId].physiologicalLengthCm,0),6);
    }
  });
  it('travels from toe to finger by venous return, pulmonary circulation and arterial supply', () => {
    const r = plan('left_big_toe','right_index_finger');
    expect(r).toMatchObject({routeKind:'point_to_point', substanceId:'iv_tracer', carrierId:'free_plasma'});
    expect(ids(r)).toEqual(['left_big_toe','left_saphenous_vein','left_popliteal_vein','left_femoral_vein',
      'left_common_iliac_vein','ivc_bifurcation','ivc_renal','ivc',...lung,'eject','ascending','arch','brachiocephalic_trunk',
      'right_subclavian_artery','right_axillary_artery','right_brachial_artery','right_elbow','right_radial_artery',
      'right_wrist','right_palm','right_index_finger']);
    expect(r.events.map(e=>e.id)).toContain('leg-return');
    expect(r.geometry.scatterBranches.every(b=>!r.segments.some(s=>s.edgeId===b.id))).toBe(true);
  });
  it('distinguishes portal, sublingual and pulmonary origins', () => {
    expect(ids(plan('left_vertebral_artery','cerebellum'))).toEqual(['left_vertebral_artery','basilar_artery','cerebellum']);
    expect(ids(plan('basilar_artery','cerebral_capillary'))).toEqual(['basilar_artery','left_pca','cerebral_capillary']);
    expect(plan('left_ica','left_pca').segments[0].nameZh).toContain('后交通动脉');
    const gastric = plan('stomach','left_eye');
    expect(gastric.routeSummary.passesLiverFirstPass).toBe(true);
    expect(ids(gastric)).toEqual(expect.arrayContaining(['portal','sinusoid',...lung,'carotid','left_ica','left_eye']));
    const nitro = plan('sublingual_mucosa','coronary_myocardium');
    expect(nitro.routeSummary).toMatchObject({passesCoronary:true,passesLiverFirstPass:false});
    expect(ids(nitro)).toContain('left_coronary_artery');
    for (const id of ['portal','sinusoid','arch']) expect(ids(nitro)).not.toContain(id);
    const brain = plan('right_lung_capillary','cerebral_capillary');
    expect(ids(brain)).not.toContain('right_atrium');
    expect(brain.routeSummary.passesBrainBBB).toBe(true);
    expect(brain.pulmonaryWindow?.startTau).toBe(0);
    expect(brain.pulmonaryWindow?.stages.map(s=>s.name)).toEqual(['肺泡','左心']);
    expect(plan('left_kidney','left_kidney').routeSummary.passesKidney).toBe(true);
    expect(plan('hepatic_artery','sinusoid').routeSummary.passesLiverFirstPass).toBe(false);
    expect(plan('right_atrium','right_ventricle').geometry.totalTauS).toBe(10);
    expect(plan('temple','right_kidney').routeSummary.passesKidney).toBe(true);
  });
  it('rejects unknown IDs, disabled loops and intestinal red-cell entry', () => {
    const req = {originNodeId:'villi',destinationNodeId:'villi'};
    expect(planPointToPointRoute({...req,substanceId:'rbc_oxygen'})).toMatchObject({code:'CELL_CANNOT_CROSS_EPITHELIUM'});
    expect(planPointToPointRoute({...req,allowRoundTrip:false})).toMatchObject({status:'unsupported'});
    for (const originNodeId of ['','constructor','__proto__','unknown'])
      expect(planPointToPointRoute({...req,originNodeId})).toMatchObject({code:'NODE_NOT_FOUND'});
    expect(searchAnatomicalNodes('BIG Left Toe',1).results[0].nodeId).toBe('left_big_toe');
    expect(searchAnatomicalNodes('FMA:7088').results[0].nodeId).toBe('coronary_myocardium');
  });
});
