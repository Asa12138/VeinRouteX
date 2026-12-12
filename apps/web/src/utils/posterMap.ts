import { VESSEL_EDGES } from '@vein-taxi/anatomy';
import type { ResolvedTrip } from '@vein-taxi/contracts';
import { createRouteGeometry, TRAFFIC_COLOR } from '@vein-taxi/geometry';
import { layoutPair } from '../data/atlasLayout';
import * as body from '../data/bodyShapes';

// All layers, including the exported route, use the live map's world coordinates.
function paintBody(ctx: CanvasRenderingContext2D, scale: number) {
  const shape = (d: string, color: string, fill?: string, width = 1.6) => {
    const path = new Path2D(d);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill(path);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width / scale;
    ctx.stroke(path);
  };
  const skin = (d: string) => shape(d, '#86b8ee', '#203955');
  for (const mirror of [false, true]) {
    ctx.save();
    if (mirror) ctx.transform(-1, 0, 0, 1, body.MIRROR_X, 0);
    [body.ARM_PATH, body.LEG_PATH, body.EAR_L].forEach(skin);
    for (const [joint, d] of [[body.WRIST, body.HAND_PATH], [body.ANKLE, body.FOOT_PATH]] as const) {
      ctx.save();
      ctx.translate(joint.x, joint.y);
      ctx.rotate(joint.rot * Math.PI / 180);
      skin(d);
      ctx.restore();
    }
    ctx.restore();
  }
  [body.NECK_PATH, body.TORSO_PATH, body.HEAD_PATH].forEach(skin);
  for (const mirror of [false, true]) {
    ctx.save();
    if (mirror) ctx.transform(-1, 0, 0, 1, body.MIRROR_X, 0);
    for (const d of [...body.DETAIL_LEFT, ...body.LIMB_DETAIL_LEFT]) shape(d, '#88b3e03b', undefined, 1);
    ctx.restore();
  }
  shape(body.BRAIN_PATH, '#c88eb5', '#654562');
  shape(body.THYROID_PATH, '#e4a963', '#775039');
  shape(body.LIVER_PATH, '#bc99ed', '#604780');
  shape(body.STOMACH_PATH, '#f6ab94', '#914f50');
  shape(body.SPLEEN_PATH, '#d67ca2', '#713659');
  shape(body.GUT_PATH, '#a1c988', '#3d6058');
  shape(body.COLON_PATH, '#deab72', undefined, Math.max(2, 28 * scale));
  shape(body.BLADDER_PATH, '#99b6dc', '#3f6288');
  body.KIDNEYS.forEach((k, i) => {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.rotate(k.rot * Math.PI / 180);
    if (i) ctx.scale(-1, 1);
    shape(body.KIDNEY_PATH, '#ffa088', '#91444a');
    ctx.restore();
  });
  for (const d of [body.LUNG_LEFT_PERSON, body.LUNG_RIGHT_PERSON]) shape(d, '#65c4d8', '#245672');
  for (const d of [body.AIRWAY, ...body.BRONCHI]) shape(d, '#83ced780', undefined, Math.max(1, 9 * scale));
  shape(body.HEART_PATH, '#ff869d', '#942f50');
  for (const d of body.CORONARY_TREE_PATHS) shape(d, '#ffbd88', undefined, 1.4);
  for (const edge of VESSEL_EDGES) {
    const color = edge.circulation === 'portal' ? '#ba8bf5' : edge.oxygenated ? '#f36e86' : '#689df3';
    shape(body.smoothPath(edge.pts.map(layoutPair)), color + 'b0', undefined, (edge.major ? 2 : 1) * Math.min(2.4, 0.6 + scale * 4));
  }
}

export function paintTripMap(ctx: CanvasRenderingContext2D, trip: ResolvedTrip, w: number, h: number) {
  const route = createRouteGeometry(trip.geometry.controlPoints, 720);
  const { pulmonaryCrossing, trafficRanges } = trip.geometry;
  const split = 290;
  const render = (x: number, width: number, cx: number, cy: number, scale: number, stroke: number) => {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, 0, width, h);
    ctx.clip();
    ctx.translate(x + width / 2, h / 2);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
    ctx.lineCap = ctx.lineJoin = 'round';
    paintBody(ctx, scale);
    ctx.strokeStyle = '#081222';
    ctx.lineWidth = (stroke + 4) / scale;
    ctx.stroke(new Path2D(route.pathSlice(0, 1)));
    ctx.lineWidth = stroke / scale;
    for (const r of trafficRanges) {
      ctx.strokeStyle = TRAFFIC_COLOR[r.kind];
      ctx.stroke(new Path2D(route.pathSlice(r.u0, r.u1)));
    }
    ctx.restore();
  };

  // A fixed overview keeps both feet visible even for a very short journey.
  const overviewScale = (h - 44) / 4800;
  render(0, split, 540, 2400, overviewScale, 4);
  const round = trip.originNodeId === trip.destinationNodeId;
  for (const u of round ? [0] : [0, 1]) {
    const pt = route.pointAtU(u);
    const x = split / 2 + (pt.x - 540) * overviewScale;
    const y = h / 2 + (pt.y - 2400) * overviewScale;
    const bx = u ? split - 36 : 36;
    const by = Math.max(32, Math.min(h - 32, y));
    ctx.fillStyle = u ? '#ed4653' : '#11a968';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(bx, by);
    ctx.stroke();
    for (const [px, py, r] of [[x, y, 5], [bx, by, 20]]) {
      ctx.beginPath();
      ctx.arc(px, py, r, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = '700 22px "PingFang SC", sans-serif';
    ctx.fillText(round ? '环' : u ? '终' : '起', bx, by + 8);
  }

  // Magnify the cardiopulmonary crossing, or the middle of a non-pulmonary route.
  const focus = route.pointAtU(route.uAtArc(route.totalArc / 2));
  const chest = pulmonaryCrossing && route.totalArc > 900;
  const cx = chest ? 540 : focus.x;
  const cy = chest ? 1210 : focus.y;
  const zoom = chest ? 0.62 : Math.min(1.6, Math.max(0.4, (h - 100) / route.totalArc));
  render(split, w - split, cx, cy, zoom, 10);
  ctx.fillStyle = '#82abdf55';
  ctx.fillRect(split, 0, 2, h);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#071321eb';
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(split + 20, 20, 154, 44, 22);
  else ctx.rect(split + 20, 20, 154, 44);
  ctx.fill();
  ctx.fillStyle = '#d6edff';
  ctx.font = '700 22px "PingFang SC", sans-serif';
  ctx.fillText(chest ? '心肺放大图' : '沿途放大图', split + 42, 50);
}
