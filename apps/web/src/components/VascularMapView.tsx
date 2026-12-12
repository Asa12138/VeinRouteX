import React, { useMemo, useRef } from 'react';
import type {
  AnatomicalNode,
  CatalogOrgan,
  DisplayMode,
  ResolvedTrip,
  TripStation,
  VesselEdge,
} from '@vein-taxi/contracts';
import { TRAFFIC_COLOR, createRouteGeometry } from '@vein-taxi/geometry';
import {
  ADRENAL_LEFT_PATH,
  ADRENAL_RIGHT_PATH,
  AIRWAY,
  AMBIENT_MOTES,
  ANKLE,
  ARM_PATH,
  BLADDER_PATH,
  BRAIN_GYRI_LEFT,
  BRAIN_PATH,
  BRONCHI,
  CAPILLARIES,
  CEREBELLUM_PATH,
  COLON_PATH,
  CORONARY_TREE_PATHS,
  DETAIL_CENTER,
  DETAIL_LEFT,
  EAR_L,
  FOOT_PATH,
  GALLBLADDER_PATH,
  GUT_PATH,
  HAND_PATH,
  HEAD_PATH,
  HEART_CENTER,
  HEART_PATH,
  KIDNEYS,
  KIDNEY_PATH,
  LEFT_EYE_POS,
  LEG_PATH,
  LIMB_CAPILLARIES,
  LIMB_DETAIL_LEFT,
  LIVER_CENTER,
  LIVER_PATH,
  LUNG_FISSURE_L,
  LUNG_FISSURE_R_1,
  LUNG_FISSURE_R_2,
  LUNG_LEFT_PERSON,
  LUNG_RIGHT_PERSON,
  MIRROR_X,
  NECK_PATH,
  PANCREAS_PATH,
  RIGHT_EYE_POS,
  SPLEEN_PATH,
  STOMACH_PATH,
  SUBLINGUAL_PATH,
  THYROID_PATH,
  TORSO_PATH,
  URETER_PATHS,
  WILLIS_RING_PATH,
  WRIST,
  pointAtArc,
  sampleSpline,
  seeded,
  smoothPath,
} from '../data/bodyShapes';
import { type CameraState, clamp, project, screenDeltaToWorldDelta } from '../utils/camera';

const PW = 3000;
const PH_UP = 3300;
const PH_DOWN = 1600;
const PH = PH_UP + PH_DOWN;
const MIRROR = `matrix(-1 0 0 1 ${MIRROR_X} 0)`;

export type AppPhase = 'booking' | 'paying' | 'dispatching' | 'navigating' | 'arrived';

export interface MapLayers {
  arteries: boolean;
  veins: boolean;
  portal: boolean;
  organs: boolean;
  labels: boolean;
  skeleton: boolean;
}

export const DEFAULT_MAP_LAYERS: MapLayers = {
  arteries: true,
  veins: true,
  portal: true,
  organs: true,
  labels: true,
  skeleton: true,
};

interface VascularMapViewProps {
  trip: ResolvedTrip;
  nodes: AnatomicalNode[];
  edges: VesselEdge[];
  organs: CatalogOrgan[];
  layers: MapLayers;
  pickMode: 'origin' | 'destination' | null;
  mode: DisplayMode;
  phase: AppPhase;
  cam: CameraState;
  clockSec: number;
  tau: number;
  u: number;
  dispatchProgress: number;
  showScatter: boolean;
  showTrafficColors: boolean;
  selectedOrganId: string | null;
  selectedNodeId: string | null;
  selectedStationId: string | null;
  viewport: { w: number; h: number };
  onSelectOrgan: (organId: string) => void;
  onSelectNode: (node: AnatomicalNode) => void;
  onSelectStation: (station: TripStation) => void;
  onPanZoom: (dxWorld: number, dyWorld: number, scaleFactor?: number) => void;
}

const LeftLimbs: React.FC<{ fill: string; stroke?: string; sw?: number }> = ({ fill, stroke, sw }) => (
  <>
    <path d={ARM_PATH} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
    <path
      d={HAND_PATH}
      transform={`translate(${WRIST.x} ${WRIST.y}) rotate(${WRIST.rot})`}
      fill={fill}
      stroke={stroke}
      strokeWidth={sw}
      strokeLinejoin="round"
    />
    <path d={LEG_PATH} fill={fill} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
    <path
      d={FOOT_PATH}
      transform={`translate(${ANKLE.x} ${ANKLE.y}) rotate(${ANKLE.rot})`}
      fill={fill}
      stroke={stroke}
      strokeWidth={sw}
      strokeLinejoin="round"
    />
    <path d={EAR_L} fill={fill} stroke={stroke} strokeWidth={sw} />
  </>
);

const Silhouette: React.FC<{ fill: string; stroke?: string; sw?: number }> = ({ fill, stroke, sw }) => (
  <>
    <LeftLimbs fill={fill} stroke={stroke} sw={sw} />
    <g transform={MIRROR}>
      <LeftLimbs fill={fill} stroke={stroke} sw={sw} />
    </g>
    <path d={NECK_PATH} fill={fill} stroke={stroke} strokeWidth={sw} />
    <path d={TORSO_PATH} fill={fill} stroke={stroke} strokeWidth={sw} />
    <path d={HEAD_PATH} fill={fill} stroke={stroke} strokeWidth={sw} />
  </>
);

const PinBadge: React.FC<{ color: string; text: string; scale?: number }> = ({ color, text, scale = 1 }) => (
  <svg width={44 * scale} height={54 * scale} viewBox="-32 -76 64 80" style={{ overflow: 'visible' }}>
    <ellipse cx={0} cy={2} rx={12} ry={4} fill="rgba(0,0,0,0.45)" />
    <path
      d="M 0 0 C -16 -18 -26 -32 -26 -46 A 26 26 0 1 1 26 -46 C 26 -32 16 -18 0 0 Z"
      fill={color}
      stroke="#ffffff"
      strokeWidth={3.5}
    />
    <text x={0} y={-38} textAnchor="middle" fill="#ffffff" fontSize={24} fontWeight={800}>
      {text}
    </text>
  </svg>
);

function edgeStrokeColor(edge: VesselEdge): string {
  if (edge.circulation === 'portal') return edge.major ? '#a875e8' : '#7c56b8';
  if (edge.id.includes('coronary') || edge.from.includes('coronary') || edge.to.includes('coronary')) {
    return edge.oxygenated ? '#f59e0b' : '#6366f1';
  }
  if (edge.kind === 'capillary' || edge.kind === 'tissue') {
    return edge.oxygenated ? '#9d5168' : '#4a6499';
  }
  if (edge.oxygenated) return edge.major ? '#c4566e' : '#854255';
  return edge.major ? '#5582c4' : '#3a5588';
}

function edgeVisualThickness(edge: VesselEdge): number {
  if (edge.diameterMm !== undefined) {
    // Map physiological diameter (0.5mm..25mm) smoothly onto visual stroke width (2.4..8.2)
    return clamp(2.2 + Math.sqrt(Math.max(0.2, edge.diameterMm)) * 1.18, 2.4, 8.4);
  }
  if (edge.kind === 'heart') return 6.2;
  if (edge.kind === 'capillary' || edge.kind === 'tissue') return 2.6;
  return edge.major ? 5.8 : 3.4;
}

export const VascularMapView: React.FC<VascularMapViewProps> = ({
  trip,
  nodes,
  edges,
  organs,
  layers,
  pickMode,
  mode,
  phase,
  cam,
  clockSec,
  tau,
  u,
  dispatchProgress,
  showScatter,
  showTrafficColors,
  selectedOrganId,
  selectedNodeId,
  selectedStationId,
  viewport,
  onSelectOrgan,
  onSelectNode,
  onSelectStation,
  onPanZoom,
}) => {
  const dragRef = useRef<{ active: boolean; x: number; y: number; moved: boolean }>({
    active: false,
    x: 0,
    y: 0,
    moved: false,
  });

  const routeGeom = useMemo(() => createRouteGeometry(trip.geometry.controlPoints, 720), [trip]);

  // Precompute SVG paths & animated flow motes for the ENTIRE whole-body vascular graph!
  const graphVisuals = useMemo(() => {
    return edges.map((edge, idx) => {
      const d = smoothPath(edge.pts);
      const sampled = sampleSpline(edge.pts, 8);
      const isPortal = edge.circulation === 'portal';
      const isArteryLayer = edge.kind === 'artery' || (edge.kind === 'heart' && edge.oxygenated);
      const isVeinLayer = edge.kind === 'vein' || (edge.kind === 'heart' && !edge.oxygenated);
      const count = edge.kind === 'tissue' ? 0 : Math.max(1, Math.min(6, Math.round(sampled.length / (edge.major ? 165 : 230))));
      const motes = Array.from({ length: count }, (_, k) => ({
        off: (k + seeded(idx * 37 + k * 5 + 1) * 0.72) / Math.max(1, count),
        size: 0.65 + seeded(idx * 37 + k * 5 + 2) * 0.48,
        tw: seeded(idx * 37 + k * 5 + 3) * Math.PI * 2,
      }));
      return {
        edge,
        d,
        sampled,
        isPortal,
        isArteryLayer,
        isVeinLayer,
        color: edgeStrokeColor(edge),
        baseWidth: edgeVisualThickness(edge),
        speed: clamp(edge.nominalSpeedCmps * 6.5, 42, 185),
        motes,
      };
    });
  }, [edges]);

  const scatterSampled = useMemo(
    () =>
      trip.geometry.scatterBranches.map((br) => ({
        ...br,
        d: smoothPath(br.pts),
        sampled: sampleSpline(br.pts, 12),
      })),
    [trip],
  );

  const visibleEdges = useMemo(
    () =>
      graphVisuals.filter((item) => {
        if (item.isPortal) return layers.portal;
        if (item.isArteryLayer) return layers.arteries;
        if (item.isVeinLayer) return layers.veins;
        return layers.arteries || layers.veins;
      }),
    [graphVisuals, layers.arteries, layers.portal, layers.veins],
  );

  const s = cam.scale;
  const wW = (px: number) => px / Math.max(0.06, s);
  const isNav = phase === 'navigating' || phase === 'arrived';
  const navU = isNav ? u : 0;
  const crossing = trip.geometry.pulmonaryCrossing;
  const carArc = routeGeom.arcAtU(navU);
  const walkU = trip.geometry.walkStartU ?? 1.01;
  const inWalk = isNav && navU >= walkU - 0.005;

  // Heartbeat + breathing
  const beat = ((clockSec / 0.82) % 1 + 1) % 1;
  const lub = Math.exp(-Math.pow((beat - 0.04) / 0.07, 2));
  const dub = Math.exp(-Math.pow((beat - 0.35) / 0.07, 2));
  const heartPulse = 1 + 0.026 * lub + 0.015 * dub;
  const breathe = 0.5 + 0.5 * Math.sin(clockSec * 1.35);
  const zoomedOut = clamp((0.55 - s) / 0.35, 0, 1);

  // Flowing blood-cell particles along EVERY visible vessel in true physiological direction
  const moteAlpha = 0.86 - 0.36 * zoomedOut;
  const motes: Array<{ x: number; y: number; r: number; o: number; tone: 'art' | 'vein' | 'portal' }> = [];
  for (const item of visibleEdges) {
    if (item.motes.length === 0) continue;
    const cyc = (clockSec * item.speed) / Math.max(1, item.sampled.length);
    const tone: 'art' | 'vein' | 'portal' = item.isPortal
      ? 'portal'
      : item.edge.oxygenated
        ? 'art'
        : 'vein';
    for (const m of item.motes) {
      const fr = (((m.off + cyc) % 1) + 1) % 1;
      const [x, y] = pointAtArc(item.sampled, fr * item.sampled.length);
      const edgeFade = Math.pow(Math.sin(Math.PI * fr), 0.55);
      const tw = 0.78 + 0.22 * Math.sin(clockSec * 3 + m.tw);
      motes.push({
        x,
        y,
        r: m.size * (item.edge.major ? 0.92 : 0.68),
        o: edgeFade * tw * moteAlpha,
        tone,
      });
    }
  }

  // Chevrons along remaining active route
  const spacing = wW(58);
  const chevrons: Array<{ x: number; y: number; a: number; o: number }> = [];
  const maxRouteArc = routeGeom.totalArc;
  for (let arc = spacing * 0.5; arc < maxRouteArc - spacing * 0.25; arc += spacing) {
    if (isNav && arc < carArc + wW(20)) continue;
    const cu = routeGeom.uAtArc(arc);
    if (cu > walkU) break;
    const p = routeGeom.pointAtU(cu);
    const p2 = routeGeom.pointAtU(Math.min(1, cu + 0.002));
    const a = (Math.atan2(p2.x - p.x, -(p2.y - p.y)) * 180) / Math.PI;
    const o = isNav ? clamp((arc - carArc - wW(20)) / wW(54), 0, 1) : 0.78;
    chevrons.push({ x: p.x, y: p.y, a, o });
  }

  // Systemic scatter sibling molecules
  const scatterMotes: Array<{ x: number; y: number; color: string; o: number }> = [];
  if (showScatter && isNav) {
    for (const br of scatterSampled) {
      if (tau < br.splitTau) continue;
      const elapsed = tau - br.splitTau;
      const count = 4;
      for (let k = 0; k < count; k++) {
        const phaseFrac = ((elapsed * 0.22 + k / count) % 1 + 1) % 1;
        const [bx, by] = pointAtArc(br.sampled, phaseFrac * br.sampled.length);
        const fade = Math.sin(Math.PI * phaseFrac) * clamp(elapsed / 0.8, 0, 1);
        scatterMotes.push({ x: bx, y: by, color: br.color, o: fade * 0.9 });
      }
    }
  }

  const overview = !isNav && s < 0.28;
  const ink = overview ? clamp(s * 2.6, 0.24, 0.68) : 1;
  const pinScale = overview ? 0.58 : isNav ? 0.85 : 1;
  const routeW = wW(isNav ? 15 : overview ? 4.5 : 10.5);
  const casingW = routeW + wW(6 * ink);
  const routeFlowOffset = -((clockSec * 240) % 600);
  const transform = `translate(${PW / 2} ${PH_UP}) scale(${s.toFixed(5)}) rotate(${cam.rot.toFixed(3)}) translate(${(-cam.cx).toFixed(2)} ${(-cam.cy).toFixed(2)})`;

  // Projected vehicle & start/end markers
  const startPt = routeGeom.pointAtU(0);
  const endPt = routeGeom.pointAtU(1);
  const startProj = project(cam, startPt.x, startPt.y);
  const endProj = project(cam, endPt.x, endPt.y);

  const carPt = routeGeom.pointAtU(navU);
  const carBefore = routeGeom.pointAtU(Math.max(0, navU - 0.004));
  const carAfter = routeGeom.pointAtU(Math.min(1, navU + 0.004));
  const carProj = project(cam, carPt.x, carPt.y);
  const nextProj = project(cam, carAfter.x, carAfter.y);
  const prevProj = project(cam, carBefore.x, carBefore.y);
  const carScreenHeading = (Math.atan2(nextProj.x - prevProj.x, prevProj.y - nextProj.y) * 180) / Math.PI;

  const drvFrom = trip.booking.driverFrom;
  const dq = clamp(dispatchProgress, 0, 1);
  const drvX = drvFrom.x + (startPt.x - drvFrom.x) * dq + Math.sin(dq * Math.PI) * -38;
  const drvY = drvFrom.y + (startPt.y - drvFrom.y) * dq + Math.sin(dq * Math.PI) * 26;
  const drvProj = project(cam, drvX, drvY);

  const chestStart = trip.cameraFocusHints.chestStartTau ?? -1;
  const chestEnd = trip.cameraFocusHints.chestEndTau ?? -1;
  const inChest = chestStart >= 0 && tau >= chestStart && tau <= chestEnd;

  const heartProj = project(cam, HEART_CENTER.x, HEART_CENTER.y);
  const heartDist = Math.hypot(cam.cx - HEART_CENTER.x, cam.cy - HEART_CENTER.y);
  const heartNear = Math.exp(-Math.pow(heartDist / 700, 2));
  const heartGlowAlpha = (0.04 + 0.1 * heartNear) * (0.7 + 0.55 * lub + 0.25 * dub);

  const routeNodeSet = useMemo(() => new Set(trip.stations.map((st) => st.nodeId)), [trip.stations]);

  // Pointer pan & wheel zoom handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-interactive-pin="true"]')) return;
    dragRef.current = { active: true, x: e.clientX, y: e.clientY, moved: false };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    // Preserve taps on SVG organs. Capture only once a drag actually begins.
    if (!dragRef.current.moved) {
      if (Math.hypot(dx, dy) <= 3) return;
      dragRef.current.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    const worldDelta = screenDeltaToWorldDelta(cam, -dx, -dy);
    onPanZoom(worldDelta.x, worldDelta.y);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    onPanZoom(0, 0, factor);
  };

  const organClick = (organId: string) => (e: React.MouseEvent) => {
    if (dragRef.current.moved) return;
    e.stopPropagation();
    onSelectOrgan(organId);
  };

  const organStroke = (organId: string, base: string, active: string) =>
    selectedOrganId === organId ? active : pickMode ? active : base;

  const organWidth = (organId: string, base = 1.6) =>
    wW(selectedOrganId === organId ? 3.2 : pickMode ? 2.2 : base);

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onWheel={handleWheel}
      style={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden',
        backgroundColor: '#090d16',
        cursor: pickMode ? 'crosshair' : dragRef.current.active ? 'grabbing' : 'grab',
        touchAction: 'none',
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          perspective: `${cam.persp}px`,
          perspectiveOrigin: `${cam.ax}px ${cam.ay}px`,
        }}
      >
        <div
          style={{
            position: 'absolute',
            left: cam.ax - PW / 2,
            top: cam.ay - PH_UP,
            width: PW,
            height: PH,
            transformOrigin: `${PW / 2}px ${PH_UP}px`,
            transform: `rotateX(${cam.tilt.toFixed(3)}deg)`,
          }}
        >
          <svg width={PW} height={PH} viewBox={`0 0 ${PW} ${PH}`} style={{ display: 'block' }}>
            <defs>
              <clipPath id="vtHeadNeckClip">
                <path d={HEAD_PATH} />
                <path d={EAR_L} />
                <path d={EAR_L} transform={MIRROR} />
                <path d={NECK_PATH} />
                <path d={TORSO_PATH} />
                <rect x={-2000} y={800} width={5000} height={6000} />
              </clipPath>
              <radialGradient id="vtBodyFill" gradientUnits="userSpaceOnUse" cx="540" cy="1800" r="2700">
                <stop offset="0%" stopColor="#192440" />
                <stop offset="60%" stopColor="#131b2f" />
                <stop offset="100%" stopColor="#0d1322" />
              </radialGradient>
              <radialGradient id="vtGlowRed">
                <stop offset="0%" stopColor="#ff4f78" stopOpacity="0.9" />
                <stop offset="45%" stopColor="#ff4f78" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#ff4f78" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtGlowViolet">
                <stop offset="0%" stopColor="#b07cff" stopOpacity="0.82" />
                <stop offset="50%" stopColor="#b07cff" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#b07cff" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtGlowCyan">
                <stop offset="0%" stopColor="#5fe0f0" stopOpacity="0.72" />
                <stop offset="50%" stopColor="#5fe0f0" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#5fe0f0" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtMoteArt">
                <stop offset="0%" stopColor="#ffd8e2" stopOpacity="1" />
                <stop offset="30%" stopColor="#ff5a82" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#ff3a6a" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtMoteVein">
                <stop offset="0%" stopColor="#e2eeff" stopOpacity="1" />
                <stop offset="30%" stopColor="#6f9dff" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#4f7dff" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtMotePortal">
                <stop offset="0%" stopColor="#f5e1ff" stopOpacity="1" />
                <stop offset="32%" stopColor="#c084fc" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#9333ea" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtMoteGold">
                <stop offset="0%" stopColor="#fff8df" stopOpacity="1" />
                <stop offset="35%" stopColor="#ffc857" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#ff9e2c" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g transform={transform}>
              {/* Full-body silhouette */}
              <Silhouette fill="#273659" stroke="#54739a" sw={wW(overview ? 2.6 : 4.5)} />
              <Silhouette fill="url(#vtBodyFill)" />

              {/* Skeletal & musculoskeletal guide lines */}
              {layers.skeleton && (
                <g fill="none" stroke="rgba(155, 178, 228, 0.1)" strokeWidth={wW(1.5)} strokeLinecap="round">
                  {DETAIL_LEFT.map((d, i) => (
                    <path key={`dl${i}`} d={d} />
                  ))}
                  <g transform={MIRROR}>
                    {DETAIL_LEFT.map((d, i) => (
                      <path key={`dr${i}`} d={d} />
                    ))}
                    {LIMB_DETAIL_LEFT.map((d, i) => (
                      <path key={`lr${i}`} d={d} />
                    ))}
                  </g>
                  {LIMB_DETAIL_LEFT.map((d, i) => (
                    <path key={`ll${i}`} d={d} />
                  ))}
                  {DETAIL_CENTER.map((d, i) => (
                    <path key={`dc${i}`} d={d} />
                  ))}
                </g>
              )}

              {/* Organ ambient glows */}
              {layers.organs && (
                <>
                  <circle cx={HEART_CENTER.x} cy={HEART_CENTER.y} r={300} fill="url(#vtGlowRed)" opacity={0.14 + 0.08 * lub + 0.04 * dub} />
                  <circle cx={LIVER_CENTER.x} cy={LIVER_CENTER.y} r={250} fill="url(#vtGlowViolet)" opacity={0.22} />
                  <circle cx={265} cy={1275} r={210} fill="url(#vtGlowCyan)" opacity={0.12 + 0.06 * breathe} />
                  <circle cx={815} cy={1275} r={210} fill="url(#vtGlowCyan)" opacity={0.12 + 0.06 * breathe} />
                  <circle cx={540} cy={300} r={280} fill="url(#vtGlowViolet)" opacity={0.12} />
                </>
              )}

              {/* Full Multi-Organ Interactive Layer (18+ Clickable Organs) */}
              {layers.organs && (
                <>
                  {/* Ureters & Bladder */}
                  <g fill="none" stroke="rgba(250, 204, 21, 0.22)" strokeWidth={wW(2.4)} strokeLinecap="round">
                    {URETER_PATHS.map((d, i) => (
                      <path key={`ur${i}`} d={d} />
                    ))}
                  </g>
                  <g onClick={organClick('bladder')} style={{ cursor: 'pointer' }}>
                    <path
                      d={BLADDER_PATH}
                      fill={selectedOrganId === 'bladder' ? 'rgba(250, 204, 21, 0.34)' : 'rgba(234, 179, 8, 0.16)'}
                      stroke={organStroke('bladder', 'rgba(250, 204, 21, 0.42)', '#fde047')}
                      strokeWidth={organWidth('bladder')}
                    />
                  </g>

                  {/* Large Intestine / Colon */}
                  <g onClick={organClick('colon')} style={{ cursor: 'pointer' }}>
                    <path
                      d={COLON_PATH}
                      fill="none"
                      stroke={selectedOrganId === 'colon' ? 'rgba(134, 239, 172, 0.34)' : 'rgba(130, 175, 115, 0.18)'}
                      strokeWidth={46}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={COLON_PATH}
                      fill="none"
                      stroke={organStroke('colon', 'rgba(148, 205, 130, 0.36)', '#86efac')}
                      strokeWidth={wW(selectedOrganId === 'colon' ? 2.6 : 1.3)}
                      strokeDasharray={`${wW(12)} ${wW(10)}`}
                    />
                  </g>

                  {/* Small Intestine */}
                  <g onClick={organClick('intestine')} style={{ cursor: 'pointer' }}>
                    <path
                      d={GUT_PATH}
                      fill={selectedOrganId === 'intestine' ? 'rgba(130, 195, 110, 0.32)' : 'rgba(120, 155, 92, 0.17)'}
                      stroke={organStroke('intestine', 'rgba(150, 195, 115, 0.36)', '#a3e635')}
                      strokeWidth={organWidth('intestine')}
                    />
                    {[0, 1, 2, 3].map((i) => (
                      <path
                        key={i}
                        d={`M ${414 + i * 8} ${2074 + i * 39} C 470 ${2048 + i * 39}, 596 ${2100 + i * 39}, ${644 - i * 10} ${2068 + i * 39}`}
                        fill="none"
                        stroke="rgba(170, 215, 130, 0.22)"
                        strokeWidth={wW(1.8)}
                      />
                    ))}
                  </g>

                  {/* Kidneys + Adrenal Glands */}
                  {KIDNEYS.map((k, i) => (
                    <g
                      key={k.organId}
                      onClick={organClick(k.organId)}
                      style={{ cursor: 'pointer' }}
                      transform={`translate(${k.x} ${k.y}) rotate(${k.rot})${i === 1 ? ' scale(-1 1)' : ''}`}
                    >
                      <path
                        d={KIDNEY_PATH}
                        fill={selectedOrganId === k.organId ? 'rgba(244, 148, 108, 0.36)' : 'rgba(215, 120, 90, 0.18)'}
                        stroke={organStroke(k.organId, 'rgba(240, 155, 125, 0.42)', '#ffab85')}
                        strokeWidth={organWidth(k.organId)}
                      />
                    </g>
                  ))}
                  <g onClick={organClick('adrenal')} style={{ cursor: 'pointer' }}>
                    <path
                      d={ADRENAL_RIGHT_PATH}
                      fill={selectedOrganId === 'adrenal' ? 'rgba(251, 191, 36, 0.4)' : 'rgba(245, 158, 11, 0.22)'}
                      stroke={organStroke('adrenal', 'rgba(251, 191, 36, 0.45)', '#fcd34d')}
                      strokeWidth={organWidth('adrenal', 1.3)}
                    />
                    <path
                      d={ADRENAL_LEFT_PATH}
                      fill={selectedOrganId === 'adrenal' ? 'rgba(251, 191, 36, 0.4)' : 'rgba(245, 158, 11, 0.22)'}
                      stroke={organStroke('adrenal', 'rgba(251, 191, 36, 0.45)', '#fcd34d')}
                      strokeWidth={organWidth('adrenal', 1.3)}
                    />
                  </g>

                  {/* Pancreas (retroperitoneal) */}
                  <g onClick={organClick('pancreas')} style={{ cursor: 'pointer' }}>
                    <path
                      d={PANCREAS_PATH}
                      fill={selectedOrganId === 'pancreas' ? 'rgba(253, 224, 71, 0.34)' : 'rgba(234, 179, 8, 0.17)'}
                      stroke={organStroke('pancreas', 'rgba(250, 204, 21, 0.42)', '#fef08a')}
                      strokeWidth={organWidth('pancreas')}
                    />
                  </g>

                  {/* Spleen (anatomical left upper quadrant / viewer right) */}
                  <g onClick={organClick('spleen')} style={{ cursor: 'pointer' }}>
                    <path
                      d={SPLEEN_PATH}
                      fill={selectedOrganId === 'spleen' ? 'rgba(217, 70, 239, 0.34)' : 'rgba(180, 75, 145, 0.22)'}
                      stroke={organStroke('spleen', 'rgba(232, 121, 249, 0.45)', '#f0abfc')}
                      strokeWidth={organWidth('spleen')}
                    />
                  </g>

                  {/* Stomach (anatomical left / viewer right) */}
                  <g onClick={organClick('stomach')} style={{ cursor: 'pointer' }}>
                    <path
                      d={STOMACH_PATH}
                      fill={selectedOrganId === 'stomach' ? 'rgba(251, 146, 60, 0.34)' : 'rgba(235, 155, 102, 0.17)'}
                      stroke={organStroke('stomach', 'rgba(251, 176, 124, 0.4)', '#fdba74')}
                      strokeWidth={organWidth('stomach')}
                    />
                  </g>

                  {/* Gallbladder */}
                  <g onClick={organClick('gallbladder')} style={{ cursor: 'pointer' }}>
                    <path
                      d={GALLBLADDER_PATH}
                      fill={selectedOrganId === 'gallbladder' ? 'rgba(52, 211, 153, 0.42)' : 'rgba(16, 185, 129, 0.24)'}
                      stroke={organStroke('gallbladder', 'rgba(52, 211, 153, 0.5)', '#6ee7b7')}
                      strokeWidth={organWidth('gallbladder', 1.4)}
                    />
                  </g>

                  {/* Liver + CYP450 Scanner Pulse */}
                  <g onClick={organClick('liver')} style={{ cursor: 'pointer' }}>
                    <path
                      d={LIVER_PATH}
                      fill={selectedOrganId === 'liver' ? 'rgba(180, 125, 255, 0.34)' : 'rgba(150, 100, 220, 0.19)'}
                      stroke={organStroke('liver', 'rgba(180, 130, 240, 0.44)', '#d8b4fe')}
                      strokeWidth={organWidth('liver')}
                    />
                    {[0, 0.5].map((off, i) => {
                      const p = (((clockSec * 0.45 + off) % 1) + 1) % 1;
                      return (
                        <circle
                          key={i}
                          cx={LIVER_CENTER.x}
                          cy={LIVER_CENTER.y}
                          r={48 + p * 135}
                          fill="none"
                          stroke="#c690ff"
                          strokeOpacity={(1 - p) * 0.3}
                          strokeWidth={wW(2)}
                        />
                      );
                    })}
                  </g>

                  {/* Trachea, Bronchi & Bilateral Lungs */}
                  <path d={AIRWAY} fill="none" stroke="rgba(140, 200, 225, 0.14)" strokeWidth={24} strokeLinecap="round" />
                  <g fill="none" stroke="rgba(140, 200, 225, 0.14)" strokeWidth={13} strokeLinecap="round">
                    {BRONCHI.map((d, i) => (
                      <path key={i} d={d} />
                    ))}
                  </g>
                  <g onClick={organClick('right_lung')} style={{ cursor: 'pointer' }}>
                    <path
                      d={LUNG_RIGHT_PERSON}
                      fill={selectedOrganId === 'right_lung' ? 'rgba(85, 225, 235, 0.28)' : 'rgba(70, 200, 210, 0.14)'}
                      stroke={organStroke('right_lung', 'rgba(110, 220, 230, 0.36)', '#67e8f9')}
                      strokeWidth={organWidth('right_lung')}
                    />
                    <path d={LUNG_FISSURE_R_1} fill="none" stroke="rgba(110, 220, 230, 0.2)" strokeWidth={wW(1.2)} />
                    <path d={LUNG_FISSURE_R_2} fill="none" stroke="rgba(110, 220, 230, 0.16)" strokeWidth={wW(1.1)} />
                  </g>
                  <g onClick={organClick('left_lung')} style={{ cursor: 'pointer' }}>
                    <path
                      d={LUNG_LEFT_PERSON}
                      fill={selectedOrganId === 'left_lung' ? 'rgba(85, 225, 235, 0.28)' : 'rgba(70, 200, 210, 0.14)'}
                      stroke={organStroke('left_lung', 'rgba(110, 220, 230, 0.36)', '#67e8f9')}
                      strokeWidth={organWidth('left_lung')}
                    />
                    <path d={LUNG_FISSURE_L} fill="none" stroke="rgba(110, 220, 230, 0.2)" strokeWidth={wW(1.2)} />
                  </g>

                  {/* Beating 4-Chamber Heart + Surface Coronary Artery Tree */}
                  <g
                    onClick={organClick('heart')}
                    style={{ cursor: 'pointer' }}
                    transform={`translate(${HEART_CENTER.x} ${HEART_CENTER.y}) scale(${heartPulse.toFixed(4)}) translate(${-HEART_CENTER.x} ${-HEART_CENTER.y})`}
                  >
                    <path
                      d={HEART_PATH}
                      fill={selectedOrganId === 'heart' ? 'rgba(255, 85, 118, 0.38)' : 'rgba(230, 70, 100, 0.24)'}
                      stroke={organStroke('heart', 'rgba(255, 110, 140, 0.52)', '#ff8fa8')}
                      strokeWidth={organWidth('heart', 1.9)}
                    />
                    <path
                      d="M 546 1221 C 536 1299 552 1404 604 1473 M 412 1336 C 456 1328 514 1325 545 1337 C 587 1322 635 1302 687 1295"
                      fill="none"
                      stroke="rgba(255, 180, 195, 0.38)"
                      strokeWidth={wW(1.5)}
                    />
                    <g fill="none" stroke="rgba(251, 191, 36, 0.62)" strokeWidth={wW(2.2)} strokeLinecap="round">
                      {CORONARY_TREE_PATHS.map((d, i) => (
                        <path key={`cor${i}`} d={d} />
                      ))}
                    </g>
                  </g>

                  {/* Thyroid Gland */}
                  <g onClick={organClick('thyroid')} style={{ cursor: 'pointer' }}>
                    <path
                      d={THYROID_PATH}
                      fill={selectedOrganId === 'thyroid' ? 'rgba(244, 114, 182, 0.38)' : 'rgba(236, 72, 153, 0.2)'}
                      stroke={organStroke('thyroid', 'rgba(244, 114, 182, 0.48)', '#f9a8d4')}
                      strokeWidth={organWidth('thyroid', 1.4)}
                    />
                  </g>

                  {/* Brain + Cerebellum + Circle of Willis */}
                  <g onClick={organClick('brain')} style={{ cursor: 'pointer' }}>
                    <path
                      d={BRAIN_PATH}
                      fill={selectedOrganId === 'brain' ? 'rgba(165, 140, 245, 0.28)' : 'rgba(140, 120, 210, 0.13)'}
                      stroke={organStroke('brain', 'rgba(170, 150, 240, 0.3)', '#cbb8ff')}
                      strokeWidth={organWidth('brain')}
                    />
                    <g fill="none" stroke="rgba(170, 150, 240, 0.18)" strokeWidth={wW(1.2)} strokeLinecap="round">
                      <path d="M 540 98 C 534 200 546 400 540 494" />
                      {BRAIN_GYRI_LEFT.map((d, i) => (
                        <path key={`bl${i}`} d={d} />
                      ))}
                      <g transform={MIRROR}>
                        {BRAIN_GYRI_LEFT.map((d, i) => (
                          <path key={`br${i}`} d={d} />
                        ))}
                      </g>
                    </g>
                    {/* Circle of Willis accent */}
                    <path
                      d={WILLIS_RING_PATH}
                      fill="none"
                      stroke="rgba(255, 130, 165, 0.48)"
                      strokeWidth={wW(2)}
                      strokeLinejoin="round"
                    />
                  </g>
                  <g onClick={organClick('cerebellum')} style={{ cursor: 'pointer' }}>
                    <path
                      d={CEREBELLUM_PATH}
                      fill={selectedOrganId === 'cerebellum' ? 'rgba(192, 132, 252, 0.35)' : 'rgba(147, 112, 219, 0.18)'}
                      stroke={organStroke('cerebellum', 'rgba(192, 132, 252, 0.38)', '#d8b4fe')}
                      strokeWidth={organWidth('cerebellum', 1.3)}
                    />
                  </g>

                  {/* Left & Right Eyes */}
                  {[
                    { id: 'right_eye', pos: RIGHT_EYE_POS },
                    { id: 'left_eye', pos: LEFT_EYE_POS },
                  ].map((eye) => (
                    <g key={eye.id} onClick={organClick(eye.id)} style={{ cursor: 'pointer' }}>
                      <circle
                        cx={eye.pos.x}
                        cy={eye.pos.y}
                        r={24}
                        fill={selectedOrganId === eye.id ? 'rgba(56, 189, 248, 0.42)' : 'rgba(56, 189, 248, 0.16)'}
                        stroke={organStroke(eye.id, 'rgba(125, 211, 252, 0.5)', '#7dd3fc')}
                        strokeWidth={organWidth(eye.id, 1.5)}
                      />
                      <circle cx={eye.pos.x} cy={eye.pos.y} r={9} fill="rgba(186, 230, 253, 0.55)" />
                    </g>
                  ))}

                  {/* Oral / Sublingual Mucosa */}
                  <g onClick={organClick('sublingual')} style={{ cursor: 'pointer' }}>
                    <path
                      d={SUBLINGUAL_PATH}
                      fill={selectedOrganId === 'sublingual' ? 'rgba(251, 113, 133, 0.38)' : 'rgba(244, 63, 94, 0.16)'}
                      stroke={organStroke('sublingual', 'rgba(251, 113, 133, 0.45)', '#fda4af')}
                      strokeWidth={organWidth('sublingual', 1.4)}
                    />
                  </g>
                </>
              )}

              {/* Background Microvascular Capillaries */}
              {(layers.arteries || layers.veins) && (
                <g fill="none" stroke="rgba(120, 138, 178, 0.1)" strokeWidth={wW(1.05)} strokeLinecap="round">
                  {CAPILLARIES.map((d, i) => (
                    <path key={`c${i}`} d={d} />
                  ))}
                  {LIMB_CAPILLARIES.map((d, i) => (
                    <path key={`cl${i}`} d={d} />
                  ))}
                  <g transform={MIRROR}>
                    {LIMB_CAPILLARIES.map((d, i) => (
                      <path key={`cr${i}`} d={d} />
                    ))}
                  </g>
                </g>
              )}

              {/* Authoritative Whole-Body Vascular Network (140+ Directed HRA-VCCF Vessels!) */}
              <g clipPath="url(#vtHeadNeckClip)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {visibleEdges.map((item) => (
                  <path
                    key={`ec-${item.edge.id}`}
                    d={item.d}
                    stroke="#0b101b"
                    strokeOpacity={0.85}
                    strokeWidth={wW((item.baseWidth + 3) * ink)}
                  />
                ))}
                {visibleEdges.map((item) => (
                  <path
                    key={`ef-${item.edge.id}`}
                    d={item.d}
                    stroke={item.color}
                    strokeOpacity={item.edge.major ? 0.9 : 0.72}
                    strokeWidth={wW(item.baseWidth * ink)}
                    strokeDasharray={item.edge.kind === 'tissue' ? `${wW(4)} ${wW(6)}` : undefined}
                  />
                ))}
              </g>

              {/* Live Flowing Blood-Cell Motes along ALL Visible Vessels */}
              <g clipPath="url(#vtHeadNeckClip)">
                {motes.map((m, i) => (
                  <circle
                    key={i}
                    cx={m.x.toFixed(1)}
                    cy={m.y.toFixed(1)}
                    r={wW(6.8 * m.r * ink)}
                    fill={
                      m.tone === 'portal'
                        ? 'url(#vtMotePortal)'
                        : m.tone === 'art'
                          ? 'url(#vtMoteArt)'
                          : 'url(#vtMoteVein)'
                    }
                    opacity={m.o}
                  />
                ))}
              </g>

              {/* Ambient tissue plasma motes */}
              <g>
                {AMBIENT_MOTES.map((m, i) => {
                  const p = (((clockSec * m.speed) / 320 + m.phase / (Math.PI * 2)) % 1 + 1) % 1;
                  const x = m.x + Math.sin(clockSec * 1.1 + m.phase) * 10;
                  const y = m.y + 160 - p * 320;
                  const o = Math.sin(Math.PI * p) * (m.rbc ? 0.24 : 0.18);
                  return (
                    <circle
                      key={i}
                      cx={x.toFixed(1)}
                      cy={y.toFixed(1)}
                      r={m.r}
                      fill={m.rbc ? '#ff5c7e' : '#b8d4ff'}
                      opacity={o}
                    />
                  );
                })}
              </g>

              {/* Systemic Scatter Branches */}
              {showScatter && isNav && (
                <g clipPath="url(#vtHeadNeckClip)">
                  {scatterSampled.map((br) =>
                    tau >= br.splitTau ? (
                      <path
                        key={br.id}
                        d={br.d}
                        fill="none"
                        stroke={br.color}
                        strokeOpacity={0.34 * clamp((tau - br.splitTau) / 0.8, 0, 1)}
                        strokeWidth={wW(4)}
                        strokeDasharray={`${wW(9)} ${wW(11)}`}
                        strokeLinecap="round"
                      />
                    ) : null,
                  )}
                  {scatterMotes.map((sm, idx) => (
                    <circle
                      key={idx}
                      cx={sm.x.toFixed(1)}
                      cy={sm.y.toFixed(1)}
                      r={wW(9)}
                      fill="url(#vtMoteGold)"
                      opacity={sm.o}
                    />
                  ))}
                </g>
              )}

              {/* Active Highlighted Route (Gaode Neon Navigation Path) */}
              <g clipPath="url(#vtHeadNeckClip)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {trip.geometry.trafficRanges
                  .filter((r) => r.kind !== 'walk' && r.u1 > navU)
                  .map((r, i) => {
                    const segD = routeGeom.pathSlice(Math.max(r.u0, navU), r.u1);
                    const col = showTrafficColors ? TRAFFIC_COLOR[r.kind] : '#38bdf8';
                    return (
                      <g key={`gl${i}`}>
                        <path d={segD} stroke={col} strokeOpacity={0.11} strokeWidth={routeW * 3.8} />
                        <path d={segD} stroke={col} strokeOpacity={0.2} strokeWidth={routeW * 2.0} />
                      </g>
                    );
                  })}

                <path
                  d={routeGeom.pathSlice(0, Math.min(1, walkU))}
                  stroke="#09130f"
                  strokeOpacity={0.9}
                  strokeWidth={casingW}
                />

                {trip.geometry.trafficRanges
                  .filter((r) => r.kind !== 'walk')
                  .map((r, i) => (
                    <path
                      key={`tr${i}`}
                      d={routeGeom.pathSlice(r.u0, r.u1)}
                      stroke={showTrafficColors ? TRAFFIC_COLOR[r.kind] : '#38bdf8'}
                      strokeWidth={routeW}
                      strokeLinecap={i === 0 ? 'round' : 'butt'}
                    />
                  ))}

                <path
                  d={routeGeom.pathSlice(0, Math.min(1, walkU))}
                  stroke="#f4fff6"
                  strokeOpacity={0.5}
                  strokeWidth={routeW * 0.42}
                  strokeDasharray="65 535"
                  strokeDashoffset={routeFlowOffset}
                />

                {walkU < 0.999 && (
                  <path
                    d={routeGeom.pathSlice(walkU, 1)}
                    stroke={TRAFFIC_COLOR.walk}
                    strokeWidth={wW(8 * ink)}
                    strokeDasharray={`0 ${wW(15)}`}
                    strokeLinecap="round"
                  />
                )}

                {isNav && navU > 0.001 && (
                  <path
                    d={routeGeom.pathSlice(0, Math.min(walkU, navU))}
                    stroke="#7b8599"
                    strokeWidth={routeW + wW(0.8)}
                  />
                )}
                {isNav && navU > walkU && (
                  <path
                    d={routeGeom.pathSlice(walkU, navU)}
                    stroke="#7b8599"
                    strokeWidth={wW(8 * ink)}
                    strokeDasharray={`0 ${wW(15)}`}
                  />
                )}

                {crossing && (
                  <g strokeLinecap="butt">
                    <path d={routeGeom.pathSlice(crossing.fromU, crossing.toU)}
                      stroke="#0e1927" strokeWidth={routeW + wW(8 * ink)} />
                    {navU > crossing.fromU && (
                      <path d={routeGeom.pathSlice(crossing.fromU, Math.min(navU, crossing.toU))}
                        stroke="#7b8599" strokeWidth={routeW} />
                    )}
                    {trip.geometry.trafficRanges.map((range, i) => {
                      const start = Math.max(range.u0, crossing.fromU, navU);
                      const end = Math.min(range.u1, crossing.toU);
                      if (start >= end) return null;
                      return <path key={i} d={routeGeom.pathSlice(start, end)}
                        stroke={showTrafficColors ? TRAFFIC_COLOR[range.kind] : '#38bdf8'} strokeWidth={routeW} />;
                    })}
                  </g>
                )}
              </g>

              {/* Route directional chevrons */}
              <g clipPath="url(#vtHeadNeckClip)">
                {chevrons.map((c, i) => (
                  <path
                    key={i}
                    transform={`translate(${c.x.toFixed(1)} ${c.y.toFixed(1)}) rotate(${c.a.toFixed(1)}) scale(${(1 / Math.max(0.08, s)).toFixed(4)})`}
                    d="M -5 3.5 L 0 -2.5 L 5 3.5"
                    fill="none"
                    stroke="#ffffff"
                    strokeOpacity={0.9 * c.o}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}
              </g>

              {/* Arrival pulse */}
              {phase === 'arrived' && (
                <g transform={`translate(${endPt.x} ${endPt.y})`}>
                  {[0, 0.5].map((off, idx) => {
                    const p = (((clockSec * 0.7 + off) % 1) + 1) % 1;
                    return (
                      <circle
                        key={idx}
                        r={24 + p * 180}
                        fill="none"
                        stroke="#7fe8ff"
                        strokeOpacity={(1 - p) * 0.75}
                        strokeWidth={wW(3)}
                      />
                    );
                  })}
                </g>
              )}
            </g>
          </svg>
        </div>
      </div>

      {/* Heartbeat ambient light */}
      {heartProj.visible && (
        <div
          style={{
            position: 'absolute',
            left: heartProj.x - 360,
            top: heartProj.y - 360,
            width: 720,
            height: 720,
            borderRadius: '50%',
            background:
              'radial-gradient(circle, rgba(255,60,100,1) 0%, rgba(255,60,100,0.32) 38%, rgba(255,60,100,0) 70%)',
            opacity: Math.min(0.4, heartGlowAlpha),
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Horizon fog when tilted */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 0,
          height: Math.min(340, viewport.h * 0.35),
          opacity: clamp(cam.tilt / 32, 0, 1),
          background: 'linear-gradient(180deg, #090d16 0%, rgba(9,13,22,0.72) 48%, rgba(9,13,22,0) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Screen-space interactive organ labels, vascular landmarks & route markers */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 15 }}>
        {/* Zoom-adaptive Organ Labels (visible when zoomed out or in pick mode) */}
        {layers.labels &&
          !isNav &&
          cam.scale < 0.44 &&
          organs.map((org) => {
            const q = project(cam, org.x, org.y);
            if (!q.visible || q.y < 16 || q.y > viewport.h - 16 || q.x < 18 || q.x > viewport.w - 18) return null;
            const isSelected = selectedOrganId === org.id;
            if (overview) {
              const left = ['brain', 'right_lung', 'liver', 'intestine', 'right_hand', 'right_foot'];
              const right = ['thyroid', 'heart', 'stomach', 'bladder', 'left_hand', 'left_foot'];
              const side = left.includes(org.id) ? -1 : right.includes(org.id) ? 1 : 0;
              if (!side || (s < 0.085 && !['brain','right_lung','stomach','left_hand','right_foot'].includes(org.id))) return null;
              const axis = project(cam, 540, org.y).x;
              const x = axis + side * Math.min((viewport.w - (viewport.w >= 900 ? 484 : 0)) / 2 - 42, 910 * s + 61);
              const y = q.y + (org.id === 'left_hand' ? 16 : org.id === 'heart' ? -8 : 0);
              return (
                <React.Fragment key={org.id}>
                  <svg width="1" height="1" style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible' }}>
                    <line x1={q.x} y1={q.y} x2={x} y2={y} stroke="#8cadd3" opacity=".55" />
                    <circle cx={q.x} cy={q.y} r="2.5" fill={org.color} />
                  </svg>
                  <button data-interactive-pin="true" className="organ-callout"
                    style={{ left: x, top: y, borderColor: isSelected ? org.color : undefined }}
                    onClick={() => onSelectOrgan(org.id)}>{org.nameZh}</button>
                </React.Fragment>
              );
            }
            return (
              <button
                key={`orglbl-${org.id}`}
                data-interactive-pin="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectOrgan(org.id);
                }}
                style={{
                  position: 'absolute',
                  left: q.x,
                  top: q.y,
                  transform: 'translate(-50%, -50%)',
                  pointerEvents: 'auto',
                  background: isSelected
                    ? 'rgba(47, 123, 255, 0.92)'
                    : pickMode === 'origin'
                      ? 'rgba(16, 120, 62, 0.88)'
                      : pickMode === 'destination'
                        ? 'rgba(185, 28, 28, 0.88)'
                        : 'rgba(12, 18, 32, 0.72)',
                  border: isSelected
                    ? '1.5px solid #ffffff'
                    : pickMode
                      ? `1.5px solid ${pickMode === 'origin' ? '#4ade80' : '#f87171'}`
                      : '1px solid rgba(148, 175, 228, 0.28)',
                  borderRadius: 999,
                  padding: '2px 7px',
                  color: '#f1f5ff',
                  fontSize: 10.5,
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  boxShadow: '0 3px 10px rgba(0,0,0,0.42)',
                }}
              >
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: org.color, flexShrink: 0 }} />
                <span>{org.nameZh}</span>
              </button>
            );
          })}

        {/* Zoomed-in All-Body Searchable Node Pins (explore all ~100+ landmarks!) */}
        {layers.labels &&
          (cam.scale >= 0.34 || (!overview && pickMode !== null)) &&
          nodes.map((nd) => {
            if (nd.searchable === false) return null;
            if (routeNodeSet.has(nd.id) && !pickMode) return null;
            // Filter minor junctions when moderately zoomed out
            if (cam.scale < 0.56 && (nd.popularity ?? 50) < 62 && !pickMode) return null;
            const q = project(cam, nd.x, nd.y);
            if (!q.visible || q.y < 76 || q.y > viewport.h - 76 || q.x < 16 || q.x > viewport.w - 16) return null;
            const isSelected = selectedNodeId === nd.id;
            const label = mode === 'story' ? nd.storyNameZh : nd.nameZh;
            return (
              <button
                key={`nd-${nd.id}`}
                data-interactive-pin="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectNode(nd);
                }}
                style={{
                  position: 'absolute',
                  left: q.x,
                  top: q.y,
                  transform: 'translate(-50%, -50%)',
                  pointerEvents: 'auto',
                  background: isSelected
                    ? 'rgba(47, 123, 255, 0.94)'
                    : pickMode === 'origin'
                      ? 'rgba(15, 90, 48, 0.88)'
                      : pickMode === 'destination'
                        ? 'rgba(145, 25, 36, 0.88)'
                        : 'rgba(14, 21, 36, 0.78)',
                  border: isSelected
                    ? '1.5px solid #ffffff'
                    : pickMode
                      ? `1px solid ${pickMode === 'origin' ? '#4ade80' : '#f87171'}`
                      : '1px solid rgba(148, 175, 228, 0.3)',
                  borderRadius: 999,
                  padding: '2px 7px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                  color: '#e2ecff',
                  fontSize: 10.5,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  boxShadow: '0 3px 10px rgba(0,0,0,0.4)',
                }}
              >
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background:
                      nd.kind === 'capillary_bed' || nd.kind === 'target'
                        ? '#f472b6'
                        : nd.kind === 'chamber'
                          ? '#fb7185'
                          : nd.kind === 'entry'
                            ? '#34d399'
                            : '#60a5fa',
                  }}
                />
                <span>{label}</span>
              </button>
            );
          })}

        {/* Active Route Station Pins */}
        {!overview && trip.stations.map((st, idx) => {
          if (idx === 0 || idx === trip.stations.length - 1) return null;
          const q = project(cam, st.x, st.y);
          if (!q.visible || q.y < 52 || q.y > viewport.h - 48 || q.x < -30 || q.x > viewport.w + 30) return null;
          const isImportant = Boolean(st.highlightBadge) || inChest || cam.scale >= 0.4;
          if (!isImportant) return null;
          const isSelected = selectedStationId === st.nodeId;
          const isPassed = isNav && tau >= st.tau;
          const label = mode === 'story' ? st.nameStory : st.nameAnatomy;
          return (
            <button
              key={`st-${st.nodeId}-${idx}`}
              data-interactive-pin="true"
              onClick={(e) => {
                e.stopPropagation();
                onSelectStation(st);
              }}
              style={{
                position: 'absolute',
                left: q.x,
                top: q.y,
                transform: 'translate(-50%, -50%)',
                pointerEvents: 'auto',
                background: isSelected ? 'rgba(47, 123, 255, 0.92)' : 'rgba(15, 22, 38, 0.88)',
                border: isSelected
                  ? '1.5px solid #ffffff'
                  : isPassed
                    ? '1px solid rgba(148, 175, 228, 0.38)'
                    : '1px solid rgba(76, 201, 240, 0.62)',
                borderRadius: 999,
                padding: '3px 9px',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                color: isSelected ? '#ffffff' : isPassed ? '#b3c2de' : '#eef4ff',
                fontSize: 11.5,
                fontWeight: 700,
                whiteSpace: 'nowrap',
                boxShadow: '0 4px 14px rgba(0,0,0,0.45)',
              }}
            >
              <span
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: isSelected ? '#ffffff' : isPassed ? '#8a96ad' : '#4cc9f0',
                  flexShrink: 0,
                }}
              />
              <span>{label}</span>
            </button>
          );
        })}

        {/* Systemic scatter floating hint */}
        {showScatter &&
          isNav &&
          scatterSampled.slice(0, 2).map((br) => {
            if (tau < br.splitTau + 0.4 || cam.scale < 0.32) return null;
            const tip = br.pts[br.pts.length - 1];
            const q = project(cam, tip[0], tip[1]);
            if (!q.visible || q.y < 80 || q.y > viewport.h - 140) return null;
            return (
              <div
                key={`lbl-${br.id}`}
                style={{
                  position: 'absolute',
                  left: q.x,
                  top: q.y,
                  transform: 'translate(-50%, -50%)',
                  background: 'rgba(18, 24, 38, 0.78)',
                  border: '1px dashed rgba(255, 200, 97, 0.45)',
                  borderRadius: 8,
                  padding: '2px 7px',
                  fontSize: 11,
                  color: '#ffd98a',
                  whiteSpace: 'nowrap',
                }}
              >
                ↗ {mode === 'story' ? br.labelStory : br.labelAnatomy}
              </div>
            );
          })}

        {/* Start Pin */}
        {startProj.visible && (
          <div
            data-interactive-pin="true"
            onClick={() => trip.stations[0] && onSelectStation(trip.stations[0])}
            style={{
              position: 'absolute',
              left: startProj.x - 22 * pinScale,
              top: startProj.y - 52 * pinScale,
              pointerEvents: 'auto',
              cursor: 'pointer',
              zIndex: 20,
            }}
          >
            <PinBadge color="#1ec973" text="起" scale={pinScale} />
          </div>
        )}

        {/* End Pin */}
        {endProj.visible && (
          <div
            data-interactive-pin="true"
            onClick={() =>
              trip.stations[trip.stations.length - 1] &&
              onSelectStation(trip.stations[trip.stations.length - 1])
            }
            style={{
              position: 'absolute',
              left: endProj.x - 22 * pinScale,
              top: endProj.y - 52 * pinScale,
              pointerEvents: 'auto',
              cursor: 'pointer',
              zIndex: 20,
            }}
          >
            <PinBadge
              color={phase === 'arrived' ? '#2f8cff' : '#e63946'}
              text={trip.routeSummary?.isRoundTrip ? '环' : '终'}
              scale={pinScale}
            />
          </div>
        )}

        {/* Dispatching Radar & Approaching Driver */}
        {phase === 'dispatching' && startProj.visible && (
          <>
            <div
              style={{
                position: 'absolute',
                left: startProj.x - 42,
                top: startProj.y - 42,
                width: 84,
                height: 84,
                borderRadius: '50%',
                border: '3px solid rgba(30, 201, 115, 0.85)',
                animation: 'pulseRing 1.4s ease-out infinite',
              }}
            />
            {drvProj.visible && (
              <div
                style={{
                  position: 'absolute',
                  left: drvProj.x - 22,
                  top: drvProj.y - 22,
                  width: 44,
                  height: 44,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <svg width={44} height={44} viewBox="-35 -35 70 70">
                  <ellipse cx={2} cy={4} rx={16} ry={26} fill="rgba(0,0,0,0.45)" />
                  <path
                    d="M 0 -28 C 13 -20 17 -4 16 14 L 9 24 L -9 24 L -16 14 C -17 -4 -13 -20 0 -28 Z"
                    fill="#f4f8ff"
                    stroke="#2f7bff"
                    strokeWidth={3.2}
                  />
                  <rect x={-6} y={-12} width={12} height={22} rx={6} fill={trip.booking.rideBadgeColor} />
                </svg>
              </div>
            )}
          </>
        )}

        {/* Active Navigation Vehicle Marker */}
        {isNav && carProj.visible && (
          <div
            style={{
              position: 'absolute',
              left: carProj.x,
              top: carProj.y,
              transform: 'translate(-50%, -50%)',
              zIndex: 25,
            }}
          >
            <div
              style={{
                position: 'absolute',
                left: -34,
                top: -34,
                width: 68,
                height: 68,
                borderRadius: '50%',
                background:
                  trip.substanceId === 'rbc_oxygen'
                    ? 'radial-gradient(circle, rgba(255,75,105,0.42) 0%, rgba(255,75,105,0) 70%)'
                    : 'radial-gradient(circle, rgba(70,140,255,0.42) 0%, rgba(70,140,255,0) 70%)',
              }}
            />
            {inWalk ? (
              <svg width={40} height={40} viewBox="-40 -40 80 80" style={{ display: 'block' }}>
                <rect x={-12} y={-26} width={24} height={52} rx={12} fill="#ffffff" stroke="#2f7bff" strokeWidth={4} />
                <rect x={-12} y={0} width={24} height={26} rx={12} fill="#ff9e2c" />
                <rect x={-12} y={-2} width={24} height={4} fill="#ff9e2c" />
              </svg>
            ) : trip.substanceId === 'rbc_oxygen' ? (
              <svg width={42} height={42} viewBox="-26 -26 52 52" style={{ display: 'block' }}>
                <circle r={19} fill="#ef4444" stroke="#ffffff" strokeWidth={3} />
                <circle r={8} fill="#b91c1c" />
              </svg>
            ) : (
              <svg
                width={48}
                height={48}
                viewBox="-48 -48 96 96"
                style={{ display: 'block', transform: `rotate(${carScreenHeading.toFixed(1)}deg)` }}
              >
                <ellipse cx={0} cy={10} rx={24} ry={8} fill="rgba(0,0,0,0.4)" />
                <path d="M 0 -34 L 26 26 L 0 14 L -26 26 Z" fill="#ffffff" />
                <path d="M 0 -27 L 19.5 20 L 0 10.5 L -19.5 20 Z" fill="#2f7bff" />
                <path d="M 0 -27 L 0 10.5 L -19.5 20 Z" fill="#1d5fe0" />
              </svg>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
