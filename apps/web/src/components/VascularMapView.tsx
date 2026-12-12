import React, { useMemo, useRef } from 'react';
import type { DisplayMode, ResolvedTrip, TripStation } from '@vein-taxi/contracts';
import { TRAFFIC_COLOR, createRouteGeometry } from '@vein-taxi/geometry';
import {
  AIRWAY,
  AMBIENT_MOTES,
  ANKLE,
  ARM_PATH,
  BACKGROUND_ROAD_PATHS,
  BRAIN_GYRI_LEFT,
  BRAIN_PATH,
  BRONCHI,
  CAPILLARIES,
  COLON_PATH,
  DETAIL_CENTER,
  DETAIL_LEFT,
  EAR_L,
  FOOT_PATH,
  GUT_PATH,
  HAND_PATH,
  HEAD_PATH,
  HEART_CENTER,
  HEART_PATH,
  KIDNEYS,
  KIDNEY_PATH,
  LEG_PATH,
  LIMB_CAPILLARIES,
  LIMB_DETAIL_LEFT,
  LIVER_CENTER,
  LIVER_PATH,
  LUNG_FISSURE_L,
  LUNG_L,
  LUNG_R,
  MIRROR_X,
  NECK_PATH,
  ROAD_FLOW,
  STOMACH_PATH,
  TORSO_PATH,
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

interface VascularMapViewProps {
  trip: ResolvedTrip;
  mode: DisplayMode;
  phase: AppPhase;
  cam: CameraState;
  clockSec: number;
  tau: number;
  u: number;
  dispatchProgress: number; // 0..1 while driver approaches
  showScatter: boolean;
  showTrafficColors: boolean;
  selectedOrganId: string | null;
  selectedStationId: string | null;
  viewport: { w: number; h: number };
  onSelectOrgan: (organId: string) => void;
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

export const VascularMapView: React.FC<VascularMapViewProps> = ({
  trip,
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
  selectedStationId,
  viewport,
  onSelectOrgan,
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

  const scatterSampled = useMemo(
    () =>
      trip.geometry.scatterBranches.map((br) => ({
        ...br,
        d: smoothPath(br.pts),
        sampled: sampleSpline(br.pts, 12),
      })),
    [trip],
  );

  const s = cam.scale;
  const wW = (px: number) => px / Math.max(0.06, s);
  const isNav = phase === 'navigating' || phase === 'arrived';
  const navU = isNav ? u : 0;
  const carArc = routeGeom.arcAtU(navU);
  const walkU = trip.geometry.walkStartU ?? 1.01;
  const inWalk = isNav && navU >= walkU - 0.005;

  // Heartbeat + breathing animations
  const beat = ((clockSec / 0.82) % 1 + 1) % 1;
  const lub = Math.exp(-Math.pow((beat - 0.04) / 0.07, 2));
  const dub = Math.exp(-Math.pow((beat - 0.35) / 0.07, 2));
  const heartPulse = 1 + 0.026 * lub + 0.015 * dub;
  const breathe = 0.5 + 0.5 * Math.sin(clockSec * 1.35);
  const zoomedOut = clamp((0.55 - s) / 0.35, 0, 1);

  // Flowing blood-cell particles along background vessels
  const moteAlpha = 0.92 - 0.38 * zoomedOut;
  const motes: Array<{ x: number; y: number; r: number; o: number; oxygenated: boolean }> = [];
  for (const f of ROAD_FLOW) {
    const cyc = (clockSec * f.speed) / Math.max(1, f.length);
    for (const m of f.motes) {
      const fr = (((m.off + cyc) % 1) + 1) % 1;
      const [x, y] = pointAtArc(f, fr * f.length);
      const edge = Math.pow(Math.sin(Math.PI * fr), 0.6);
      const tw = 0.78 + 0.22 * Math.sin(clockSec * 3 + m.tw);
      motes.push({ x, y, r: m.size * (f.major ? 1 : 0.78), o: edge * tw * moteAlpha, oxygenated: f.oxygenated });
    }
  }

  // Chevrons along remaining route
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
    const o = isNav ? clamp((arc - carArc - wW(20)) / wW(54), 0, 1) : 0.75;
    chevrons.push({ x: p.x, y: p.y, a, o });
  }

  // Systemic scatter sibling molecules (shows systemic distribution!)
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

  const routeW = wW(isNav ? 15 : 11);
  const casingW = routeW + wW(6);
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

  // Dispatching driver approach position
  const drvFrom = trip.booking.driverFrom;
  const dq = clamp(dispatchProgress, 0, 1);
  const drvX = drvFrom.x + (startPt.x - drvFrom.x) * dq + Math.sin(dq * Math.PI) * -38;
  const drvY = drvFrom.y + (startPt.y - drvFrom.y) * dq + Math.sin(dq * Math.PI) * 26;
  const drvProj = project(cam, drvX, drvY);

  // Chest detail state
  const chestStart = trip.cameraFocusHints.chestStartTau ?? -1;
  const chestEnd = trip.cameraFocusHints.chestEndTau ?? -1;
  const inChest = chestStart >= 0 && tau >= chestStart && tau <= chestEnd;

  // Screen-space heart pulse light
  const heartProj = project(cam, HEART_CENTER.x, HEART_CENTER.y);
  const heartDist = Math.hypot(cam.cx - HEART_CENTER.x, cam.cy - HEART_CENTER.y);
  const heartNear = Math.exp(-Math.pow(heartDist / 700, 2));
  const heartGlowAlpha = (0.04 + 0.1 * heartNear) * (0.7 + 0.55 * lub + 0.25 * dub);

  // Pointer pan & wheel zoom handlers
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('[data-interactive-pin="true"]')) return;
    dragRef.current = { active: true, x: e.clientX, y: e.clientY, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    if (Math.hypot(dx, dy) > 3) dragRef.current.moved = true;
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
    selectedOrganId === organId ? active : base;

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
        backgroundColor: '#0a0e18',
        cursor: dragRef.current.active ? 'grabbing' : 'grab',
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
                <stop offset="0%" stopColor="#19233d" />
                <stop offset="60%" stopColor="#131a2d" />
                <stop offset="100%" stopColor="#0f1524" />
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
                <stop offset="0%" stopColor="#ffd2dc" stopOpacity="1" />
                <stop offset="28%" stopColor="#ff5a82" stopOpacity="0.85" />
                <stop offset="100%" stopColor="#ff3a6a" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtMoteVein">
                <stop offset="0%" stopColor="#dbe8ff" stopOpacity="1" />
                <stop offset="28%" stopColor="#6f9dff" stopOpacity="0.82" />
                <stop offset="100%" stopColor="#4f7dff" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="vtMoteGold">
                <stop offset="0%" stopColor="#fff8df" stopOpacity="1" />
                <stop offset="35%" stopColor="#ffc857" stopOpacity="0.88" />
                <stop offset="100%" stopColor="#ff9e2c" stopOpacity="0" />
              </radialGradient>
            </defs>

            <g transform={transform}>
              {/* Full-body silhouette */}
              <Silhouette fill="#263454" stroke="#263454" sw={wW(4.5)} />
              <Silhouette fill="url(#vtBodyFill)" />

              {/* Subtle anatomical lines */}
              <g fill="none" stroke="rgba(150, 170, 220, 0.09)" strokeWidth={wW(1.5)} strokeLinecap="round">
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

              {/* Organ ambient light pools */}
              <circle cx={HEART_CENTER.x} cy={HEART_CENTER.y} r={300} fill="url(#vtGlowRed)" opacity={0.14 + 0.08 * lub + 0.04 * dub} />
              <circle cx={LIVER_CENTER.x} cy={LIVER_CENTER.y} r={250} fill="url(#vtGlowViolet)" opacity={0.22} />
              <circle cx={265} cy={1655} r={210} fill="url(#vtGlowCyan)" opacity={0.12 + 0.06 * breathe} />
              <circle cx={815} cy={1655} r={210} fill="url(#vtGlowCyan)" opacity={0.12 + 0.06 * breathe} />
              <circle cx={540} cy={300} r={280} fill="url(#vtGlowViolet)" opacity={0.12} />

              {/* Clickable Organs (EBI Anatomogram style UBERON interactivity) */}
              <g onClick={organClick('gut')} style={{ cursor: 'pointer' }}>
                <path d={COLON_PATH} fill="none" stroke="rgba(160, 190, 110, 0.12)" strokeWidth={40} strokeLinecap="round" strokeLinejoin="round" />
                <path
                  d={GUT_PATH}
                  fill={selectedOrganId === 'gut' ? 'rgba(130, 195, 110, 0.28)' : 'rgba(120, 150, 90, 0.14)'}
                  stroke={organStroke('gut', 'rgba(150, 190, 110, 0.3)', '#9fe870')}
                  strokeWidth={wW(selectedOrganId === 'gut' ? 3 : 1.5)}
                />
                {[0, 1, 2, 3].map((i) => (
                  <path
                    key={i}
                    d={`M ${410 + i * 8} ${2820 + i * 60} C 470 ${2780 + i * 60}, 600 ${2860 + i * 60}, ${650 - i * 10} ${2810 + i * 60}`}
                    fill="none"
                    stroke="rgba(160, 200, 120, 0.18)"
                    strokeWidth={wW(1.8)}
                  />
                ))}
              </g>

              <g transform={MIRROR}>
                <path d={STOMACH_PATH} fill="rgba(230, 160, 110, 0.1)" stroke="rgba(240, 180, 130, 0.24)" strokeWidth={wW(1.4)} />
                <ellipse cx={168} cy={2245} rx={38} ry={78} transform="rotate(-18 168 2245)" fill="rgba(190, 90, 130, 0.12)" stroke="rgba(220, 120, 160, 0.24)" strokeWidth={wW(1.3)} />
              </g>

              {KIDNEYS.map((k, i) => (
                <g
                  key={i}
                  onClick={organClick('kidney')}
                  style={{ cursor: 'pointer' }}
                  transform={`translate(${k.x} ${k.y}) rotate(${k.rot})${i === 1 ? ' scale(-1 1)' : ''}`}
                >
                  <path
                    d={KIDNEY_PATH}
                    fill={selectedOrganId === 'kidney' ? 'rgba(240, 150, 110, 0.3)' : 'rgba(210, 120, 90, 0.15)'}
                    stroke={organStroke('kidney', 'rgba(235, 150, 120, 0.34)', '#ffab85')}
                    strokeWidth={wW(selectedOrganId === 'kidney' ? 3 : 1.5)}
                  />
                </g>
              ))}

              {/* Liver + CYP450 scanner rings */}
              <g onClick={organClick('liver')} style={{ cursor: 'pointer' }}>
                <path
                  d={LIVER_PATH}
                  fill={selectedOrganId === 'liver' ? 'rgba(180, 125, 255, 0.3)' : 'rgba(150, 100, 220, 0.17)'}
                  stroke={organStroke('liver', 'rgba(180, 130, 240, 0.38)', '#d0a8ff')}
                  strokeWidth={wW(selectedOrganId === 'liver' ? 3 : 1.6)}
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
                      strokeOpacity={(1 - p) * 0.32}
                      strokeWidth={wW(2)}
                    />
                  );
                })}
              </g>

              {/* Airway & Lungs */}
              <path d={AIRWAY} fill="none" stroke="rgba(140, 200, 225, 0.12)" strokeWidth={24} strokeLinecap="round" />
              <g fill="none" stroke="rgba(140, 200, 225, 0.12)" strokeWidth={13} strokeLinecap="round">
                {BRONCHI.map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>
              <g onClick={organClick('lung')} style={{ cursor: 'pointer' }}>
                <path
                  d={LUNG_R}
                  fill={selectedOrganId === 'lung' ? 'rgba(85, 225, 235, 0.25)' : 'rgba(70, 200, 210, 0.13)'}
                  stroke={organStroke('lung', 'rgba(110, 220, 230, 0.32)', '#82f2ff')}
                  strokeWidth={wW(selectedOrganId === 'lung' ? 3 : 1.5)}
                />
                <path
                  d={LUNG_L}
                  fill={selectedOrganId === 'lung' ? 'rgba(85, 225, 235, 0.25)' : 'rgba(70, 200, 210, 0.13)'}
                  stroke={organStroke('lung', 'rgba(110, 220, 230, 0.32)', '#82f2ff')}
                  strokeWidth={wW(selectedOrganId === 'lung' ? 3 : 1.5)}
                />
                <g fill="none" stroke="rgba(110, 220, 230, 0.18)" strokeWidth={wW(1.2)}>
                  <path d={LUNG_FISSURE_L} />
                  <path d={LUNG_FISSURE_L} transform={MIRROR} />
                </g>
              </g>

              {/* Beating 4-Chamber Heart */}
              <g
                onClick={organClick('heart')}
                style={{ cursor: 'pointer' }}
                transform={`translate(${HEART_CENTER.x} ${HEART_CENTER.y}) scale(${heartPulse.toFixed(4)}) translate(${-HEART_CENTER.x} ${-HEART_CENTER.y})`}
              >
                <path
                  d={HEART_PATH}
                  fill={selectedOrganId === 'heart' ? 'rgba(255, 85, 118, 0.35)' : 'rgba(230, 70, 100, 0.22)'}
                  stroke={organStroke('heart', 'rgba(255, 110, 140, 0.48)', '#ff8fa8')}
                  strokeWidth={wW(selectedOrganId === 'heart' ? 3.2 : 1.8)}
                />
                <path
                  d="M 546 1581 C 536 1659 552 1764 604 1833 M 412 1696 C 456 1688 514 1685 545 1697 C 587 1682 635 1662 687 1655"
                  fill="none"
                  stroke="rgba(255, 180, 195, 0.36)"
                  strokeWidth={wW(1.5)}
                />
              </g>

              {/* Brain */}
              <g onClick={organClick('brain')} style={{ cursor: 'pointer' }}>
                <path
                  d={BRAIN_PATH}
                  fill={selectedOrganId === 'brain' ? 'rgba(165, 140, 245, 0.26)' : 'rgba(140, 120, 210, 0.11)'}
                  stroke={organStroke('brain', 'rgba(170, 150, 240, 0.25)', '#cbb8ff')}
                  strokeWidth={wW(selectedOrganId === 'brain' ? 3 : 1.5)}
                />
                <g fill="none" stroke="rgba(170, 150, 240, 0.16)" strokeWidth={wW(1.2)} strokeLinecap="round">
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
              </g>

              {/* Capillary streets */}
              <g fill="none" stroke="rgba(120, 135, 170, 0.11)" strokeWidth={wW(1.1)} strokeLinecap="round">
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

              {/* Background Vascular Roads */}
              <g clipPath="url(#vtHeadNeckClip)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {BACKGROUND_ROAD_PATHS.map((r, i) => (
                  <path key={`rc${i}`} d={r.d} stroke="#0c111c" strokeWidth={wW(r.major ? 10 : 6.5)} />
                ))}
                {BACKGROUND_ROAD_PATHS.map((r, i) => (
                  <path
                    key={`rf${i}`}
                    d={r.d}
                    stroke={
                      (r.oxygenated ?? r.kind === 'artery')
                        ? r.major
                          ? '#ad5766'
                          : '#71414f'
                        : r.major
                          ? '#577aaf'
                          : '#354976'
                    }
                    strokeWidth={wW(r.major ? 6.4 : 3.6)}
                  />
                ))}
              </g>

              {/* Blood cell motes flowing along background vessels */}
              <g clipPath="url(#vtHeadNeckClip)">
                {motes.map((m, i) => (
                  <circle
                    key={i}
                    cx={m.x.toFixed(1)}
                    cy={m.y.toFixed(1)}
                    r={wW(7.5 * m.r)}
                    fill={m.oxygenated ? 'url(#vtMoteArt)' : 'url(#vtMoteVein)'}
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
                  const o = Math.sin(Math.PI * p) * (m.rbc ? 0.28 : 0.2);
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

              {/* Systemic Scatter Branches (illustrating non-targeted blood distribution!) */}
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

              {/* Active Highlighted Route (Gaode Style) */}
              <g clipPath="url(#vtHeadNeckClip)" fill="none" strokeLinecap="round" strokeLinejoin="round">
                {/* Glow under remaining route */}
                {trip.geometry.trafficRanges
                  .filter((r) => r.kind !== 'walk' && r.u1 > navU)
                  .map((r, i) => {
                    const segD = routeGeom.pathSlice(Math.max(r.u0, navU), r.u1);
                    const col = showTrafficColors ? TRAFFIC_COLOR[r.kind] : '#38bdf8';
                    return (
                      <g key={`gl${i}`}>
                        <path d={segD} stroke={col} strokeOpacity={0.1} strokeWidth={routeW * 3.8} />
                        <path d={segD} stroke={col} strokeOpacity={0.18} strokeWidth={routeW * 2.0} />
                      </g>
                    );
                  })}

                {/* Dark casing */}
                <path
                  d={routeGeom.pathSlice(0, Math.min(1, walkU))}
                  stroke="#0b1510"
                  strokeOpacity={0.88}
                  strokeWidth={casingW}
                />

                {/* Traffic segments */}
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

                {/* Flowing highlight streak along route */}
                <path
                  d={routeGeom.pathSlice(0, Math.min(1, walkU))}
                  stroke="#f4fff6"
                  strokeOpacity={0.48}
                  strokeWidth={routeW * 0.42}
                  strokeDasharray="65 535"
                  strokeDashoffset={routeFlowOffset}
                />

                {/* Dotted walking leg */}
                {walkU < 0.999 && (
                  <path
                    d={routeGeom.pathSlice(walkU, 1)}
                    stroke={TRAFFIC_COLOR.walk}
                    strokeWidth={wW(8)}
                    strokeDasharray={`0 ${wW(15)}`}
                    strokeLinecap="round"
                  />
                )}

                {/* Travelled grey track */}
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
                    strokeWidth={wW(8)}
                    strokeDasharray={`0 ${wW(15)}`}
                  />
                )}

                {/* Pulmonary crossing bridge */}
                {trip.geometry.pulmonaryCrossing && (
                  <>
                    <path
                      d={routeGeom.pathSlice(
                        trip.geometry.pulmonaryCrossing.fromU,
                        trip.geometry.pulmonaryCrossing.toU,
                      )}
                      stroke="#0e1927"
                      strokeWidth={routeW + wW(8)}
                      strokeLinecap="butt"
                    />
                    <path
                      d={routeGeom.pathSlice(
                        trip.geometry.pulmonaryCrossing.fromU,
                        trip.geometry.pulmonaryCrossing.toU,
                      )}
                      stroke={
                        navU > trip.geometry.pulmonaryCrossing.toU
                          ? '#7b8599'
                          : showTrafficColors
                            ? TRAFFIC_COLOR.smooth
                            : '#38bdf8'
                      }
                      strokeWidth={routeW}
                      strokeLinecap="butt"
                    />
                  </>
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

              {/* Arrival destination pulse */}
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

      {/* Screen-space heartbeat ambient light */}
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
            opacity: Math.min(0.42, heartGlowAlpha),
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
          background: 'linear-gradient(180deg, #0a0e18 0%, rgba(10,14,24,0.72) 48%, rgba(10,14,24,0) 100%)',
          pointerEvents: 'none',
        }}
      />

      {/* Screen-space interactive pins & markers */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 15 }}>
        {/* Clickable route stations */}
        {trip.stations.map((st, idx) => {
          if (idx === 0 || idx === trip.stations.length - 1) return null;
          const q = project(cam, st.x, st.y);
          if (!q.visible || q.y < 52 || q.y > viewport.h - 48 || q.x < -30 || q.x > viewport.w + 30) return null;
          const isImportant = Boolean(st.highlightBadge) || inChest || cam.scale >= 0.42;
          if (!isImportant) return null;
          const isSelected = selectedStationId === st.nodeId;
          const isPassed = isNav && tau >= st.tau;
          const label = mode === 'story' ? st.nameStory : st.nameAnatomy;
          return (
            <button
              key={st.nodeId}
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
                background: isSelected ? 'rgba(47, 123, 255, 0.92)' : 'rgba(15, 22, 38, 0.84)',
                border: isSelected
                  ? '1.5px solid #ffffff'
                  : isPassed
                    ? '1px solid rgba(148, 175, 228, 0.38)'
                    : '1px solid rgba(130, 175, 255, 0.48)',
                borderRadius: 999,
                padding: '3px 9px',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
                color: isSelected ? '#ffffff' : isPassed ? '#b3c2de' : '#eef4ff',
                fontSize: 12,
                fontWeight: 600,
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

        {/* Systemic scatter floating hint near first active branch */}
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
              left: startProj.x - 22,
              top: startProj.y - 52,
              pointerEvents: 'auto',
              cursor: 'pointer',
            }}
          >
            <PinBadge color="#1ec973" text="起" scale={isNav ? 0.85 : 1} />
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
              left: endProj.x - 22,
              top: endProj.y - 52,
              pointerEvents: 'auto',
              cursor: 'pointer',
            }}
          >
            <PinBadge color={phase === 'arrived' ? '#2f8cff' : '#e63946'} text="终" scale={isNav ? 0.9 : 1} />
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
