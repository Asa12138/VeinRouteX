import { isMini } from '../minitool/platform';
import type { Vec2 } from '@vein-taxi/contracts';

export interface CameraState {
  cx: number;
  cy: number;
  scale: number;
  rot: number; // deg
  tilt: number; // deg
  ax: number; // viewport anchor x
  ay: number; // viewport anchor y
}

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

export function interpolateCamera(prev: CameraState, target: CameraState, alpha: number, speed = 1): CameraState {
  // Blend the distance to the target in pixels. Interpolating world coordinates
  // independently of zoom first magnifies the gap and pushes distant pickups off screen.
  const scale = lerp(prev.scale, target.scale, alpha);
  const pan = alpha * target.scale / scale;
  const follow = speed > 1 ? 1 - Math.pow(1 - pan, Math.sqrt(speed)) : pan;
  return {
    cx: lerp(prev.cx, target.cx, follow),
    cy: lerp(prev.cy, target.cy, follow),
    scale,
    rot: lerpAngleDeg(prev.rot, target.rot, alpha),
    tilt: lerp(prev.tilt, target.tilt, alpha),
    ax: lerp(prev.ax, target.ax, alpha),
    ay: lerp(prev.ay, target.ay, alpha),
  };
}

/** One affine transform per frame, shared by the viewport SVG and the HTML markers. */
export function createProjection(cam: CameraState) {
  const angle = cam.rot * Math.PI / 180;
  const squash = Math.cos(cam.tilt * Math.PI / 180);
  const a = cam.scale * Math.cos(angle);
  const c = -cam.scale * Math.sin(angle);
  const b = -c * squash;
  const d = a * squash;
  const e = cam.ax - a * cam.cx - c * cam.cy;
  const f = cam.ay - b * cam.cx - d * cam.cy;
  return {
    transform: `matrix(${a} ${b} ${c} ${d} ${e} ${f})`,
    project: (x: number, y: number): Vec2 => ({ x: a * x + c * y + e, y: b * x + d * y + f }),
  };
}

export function project(cam: CameraState, wx: number, wy: number): Vec2 {
  return createProjection(cam).project(wx, wy);
}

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

/** Limit camera lag on sharp turns and seeks, including at maximum zoom. */
export function keepVehicleInView(cam: CameraState, car: Vec2, viewport: { w: number; h: number }): CameraState {
  const { w, h } = viewport;
  const p = project(cam, car.x, car.y);
  const dx = p.x - clamp(p.x, navSidebar(w, h) + 28, w - 28);
  const dy = p.y - clamp(p.y, 28, h - 28);
  if (!dx && !dy) return cam;
  const offset = screenDeltaToWorldDelta(cam, dx, dy);
  return { ...cam, cx: cam.cx + offset.x, cy: cam.cy + offset.y };
}

export function getOverviewCamera(vw: number, vh: number, booking: boolean, panels = { top: 195, bottom: 140 }): CameraState {
  const sidebar = booking ? (vw >= 900 ? 484 : 0) : navSidebar(vw, vh);
  const rail = !booking && sidebar ? 60 : 0;
  const top = sidebar ? 48 : booking ? panels.top + 36 : Math.min(164, vh * 0.31);
  const bottom = sidebar ? 28 : booking ? panels.bottom + 15 : Math.min(166, vh * 0.31);
  // On short MiniTool screens the host capsule and creator row leave less than 168px.
  const minScale = isMini && booking && !sidebar ? 0.014 : 0.035;
  const scale = clamp(Math.min((vh - top - bottom) / 4800, (vw - sidebar - 90) / 1850), minScale, 0.32);
  return {
    cx: 540, cy: 2400, scale, rot: 0, tilt: 0,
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
    ax: sidebar ? (vw + sidebar - 60) / 2 : vw / 2,
    ay: inChest || sidebar ? vh * 0.5 : Math.min(vh * 0.62, Math.max(vh * 0.48, vh - 210)),
  };
}
