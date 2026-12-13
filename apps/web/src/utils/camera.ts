import type { Vec2 } from '@vein-taxi/contracts';

export interface CameraState {
  cx: number;
  cy: number;
  scale: number;
  rot: number; // deg
  tilt: number; // deg
  persp: number; // 0 for the affine map used in mobile WebViews
  ax: number; // viewport anchor x
  ay: number; // viewport anchor y
}

export const PERSPECTIVE = 1400;

export function navSidebar(vw: number, vh: number) {
  return vw >= 540 && vh < 510 ? 316 : 0;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpAngleDeg(from: number, to: number, t: number): number {
  let diff = ((to - from + 540) % 360) - 180;
  if (diff < -180) diff += 360;
  return from + diff * t;
}

/** Project a world coordinate (1080 x 4760 space) onto viewport pixels. */
export function project(
  cam: CameraState,
  wx: number,
  wy: number,
): { x: number; y: number; depth: number; visible: boolean } {
  const r = (cam.rot * Math.PI) / 180;
  const dx = (wx - cam.cx) * cam.scale;
  const dy = (wy - cam.cy) * cam.scale;
  const px = dx * Math.cos(r) - dy * Math.sin(r);
  const py = dx * Math.sin(r) + dy * Math.cos(r);
  const th = (cam.tilt * Math.PI) / 180;
  const y3 = py * Math.cos(th);
  const z3 = py * Math.sin(th);
  const k = cam.persp ? cam.persp / (cam.persp - z3) : 1;
  return {
    x: cam.ax + px * k,
    y: cam.ay + y3 * k,
    depth: k,
    visible: k > 0.08 && k < 5.5,
  };
}

/** Approximate inverse projection (exact when tilt === 0, accurate near anchor otherwise). */
export function screenDeltaToWorldDelta(cam: CameraState, dsx: number, dsy: number): Vec2 {
  const th = (cam.tilt * Math.PI) / 180;
  const cosT = Math.max(0.35, Math.cos(th));
  const px = dsx;
  const py = dsy / cosT;
  const r = (-cam.rot * Math.PI) / 180;
  const wx = (px * Math.cos(r) - py * Math.sin(r)) / cam.scale;
  const wy = (px * Math.sin(r) + py * Math.cos(r)) / cam.scale;
  return { x: wx, y: wy };
}

export function getOverviewCamera(vw: number, vh: number, booking: boolean, panels = { top: 195, bottom: 140 }): CameraState {
  const sidebar = booking ? (vw >= 900 ? 484 : 0) : navSidebar(vw, vh);
  const rail = !booking && sidebar ? 60 : 0;
  const top = sidebar ? 48 : booking ? panels.top + 36 : Math.min(164, vh * 0.31);
  const bottom = sidebar ? 28 : booking ? panels.bottom + 15 : Math.min(166, vh * 0.31);
  const scale = clamp(Math.min((vh - top - bottom) / 4800, (vw - sidebar - 90) / 1850), 0.035, 0.32);
  return {
    cx: 540, cy: 2400, scale, rot: 0, tilt: 0, persp: PERSPECTIVE,
    ax: (vw + sidebar - rail) / 2, ay: (vh + top - bottom) / 2,
  };
}

export function getFollowCamera(
  vw: number,
  vh: number,
  carPos: Vec2,
  headingDeg: number,
  inChest: boolean,
  isArrived: boolean,
  presentationMode: boolean,
  manualScale: number | null = null,
): CameraState {
  const baseScale = Math.min(vw, vh) / 860;
  const targetScale = manualScale ?? clamp((inChest ? 0.92 : isArrived ? 1.55 : 1.38) * baseScale, 0.35, 3.2);
  // Keep the chest framing, but never pan the car behind the controls when zoomed in.
  const sidebar = navSidebar(vw, vh);
  const maxX = (vw - sidebar) * 0.22 / targetScale;
  const maxY = vh * 0.09 / targetScale;
  const cx = inChest ? carPos.x + clamp((540 - carPos.x) * 0.55, -maxX, maxX) : carPos.x;
  const cy = inChest ? carPos.y + clamp(Math.max(1200 - carPos.y, -120), -maxY, maxY) : carPos.y;
  const tilt = isArrived ? 14 : inChest ? 16 : presentationMode ? 24 : 34;
  const rot = inChest || isArrived ? 0 : -headingDeg * 0.72;
  return {
    cx,
    cy,
    scale: targetScale,
    rot,
    tilt,
    persp: PERSPECTIVE,
    ax: sidebar ? (vw + sidebar - 60) / 2 : vw / 2,
    ay: inChest || sidebar ? vh * 0.5 : Math.min(vh * 0.62, Math.max(vh * 0.48, vh - 210)),
  };
}
