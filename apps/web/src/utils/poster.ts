/**
 * Client-side Canvas 2D shareable trip poster generator (1080 x 1520 PNG).
 * Allows fans to export a crisp vertical receipt/poster for social sharing.
 */
import type { DisplayMode, ResolvedTrip } from '@vein-taxi/contracts';
import { paintTripMap } from './posterMap';
import { formatDistance, formatSpeed } from '@vein-taxi/simulation';

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 3,
): number {
  let line = '';
  let cy = y;
  let lineCount = 0;
  for (const ch of text) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lineCount += 1;
      if (lineCount >= maxLines) {
        ctx.fillText(line.slice(0, -1) + '…', x, cy);
        return cy + lineHeight;
      }
      ctx.fillText(line, x, cy);
      line = ch;
      cy += lineHeight;
    } else {
      line = test;
    }
  }
  if (line) {
    ctx.fillText(line, x, cy);
    cy += lineHeight;
  }
  return cy;
}

export function generateTripPosterDataUrl(
  trip: ResolvedTrip,
  mode: DisplayMode,
  rating: number,
): string {
  const W = 1080;
  const H = 1520;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background night gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#090f1e');
  bg.addColorStop(0.45, '#0f1930');
  bg.addColorStop(1, '#070b14');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative glow pools
  const glow1 = ctx.createRadialGradient(260, 260, 10, 260, 260, 380);
  glow1.addColorStop(0, 'rgba(47, 123, 255, 0.24)');
  glow1.addColorStop(1, 'rgba(47, 123, 255, 0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(860, 560, 10, 860, 560, 360);
  glow2.addColorStop(0, 'rgba(255, 79, 120, 0.20)');
  glow2.addColorStop(1, 'rgba(255, 79, 120, 0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Header brand bar
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  roundRect(ctx, 64, 56, 416, 56, 28);
  ctx.fill();
  ctx.fillStyle = '#7fc0ff';
  ctx.font = '700 26px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText('Asa的AI Lab · 血管打车行程单', 90, 93);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#8fa3c9';
  ctx.font = '600 24px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(mode === 'story' ? 'VeinRouteX · 科普梗版' : 'VeinRouteX · 严谨解剖版', W - 64, 92);
  ctx.textAlign = 'left';

  // Main Title
  const title = mode === 'story' ? trip.titleStory : trip.titleAnatomy;
  const subtitle = mode === 'story' ? trip.subtitleStory : trip.subtitleAnatomy;
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 54px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(title, 64, 190, W - 128);
  ctx.fillStyle = '#9bb0d6';
  ctx.font = '500 28px -apple-system, "PingFang SC", sans-serif';
  wrapText(ctx, subtitle, 64, 238, W - 128, 38, 2);

  // Map Card Container
  const mapX = 64;
  const mapY = 304;
  const mapW = W - 128;
  const mapH = 520;
  ctx.fillStyle = 'rgba(12, 18, 32, 0.92)';
  roundRect(ctx, mapX, mapY, mapW, mapH, 34);
  ctx.fill();
  ctx.strokeStyle = 'rgba(130, 165, 230, 0.24)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.save();
  ctx.clip();
  ctx.translate(mapX, mapY);
  paintTripMap(ctx, trip, mapW, mapH);
  ctx.restore();

  // Stamp badge in map top-right
  ctx.fillStyle = '#0c203fee';
  roundRect(ctx, mapX + mapW - 260, mapY + 24, 232, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#9ec5ff';
  ctx.font = '700 22px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(`司机 · ${trip.booking.driverName}`, mapX + mapW - 234, mapY + 56);

  // White receipt card
  const cardX = 64;
  const cardY = 856;
  const cardW = W - 128;
  const cardH = 540;
  ctx.fillStyle = '#ffffff';
  roundRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fill();

  // Origin -> Target line
  ctx.fillStyle = '#1ec973';
  ctx.beginPath();
  ctx.arc(cardX + 46, cardY + 58, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111827';
  ctx.font = '700 28px -apple-system, "PingFang SC", sans-serif';
  ctx.fillText(
    mode === 'story' ? trip.booking.originLabelStory : trip.booking.originLabelAnatomy,
    cardX + 72,
    cardY + 67,
  );

  ctx.fillStyle = '#ef3b48';
  ctx.beginPath();
  ctx.arc(cardX + 46, cardY + 112, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillText(
    mode === 'story' ? trip.booking.targetLabelStory : trip.booking.targetLabelAnatomy,
    cardX + 72,
    cardY + 121,
  );

  // Metrics box
  const dist = formatDistance(trip.geometry.totalCm);
  const peak = formatSpeed(trip.geometry.peakSpeedCmps);
  ctx.fillStyle = '#f3f6fb';
  roundRect(ctx, cardX + 34, cardY + 154, cardW - 68, 128, 22);
  ctx.fill();

  const metrics = [
    { k: '模拟里程', v: `${dist.value} ${dist.unit}` },
    { k: '模拟用时', v: `${trip.geometry.totalTauS.toFixed(0)} 秒` },
    { k: '最高流速', v: `${peak.value} ${peak.unit}` },
    { k: '能量消耗', v: `${trip.booking.atpCost} ATP` },
  ];
  const colW = (cardW - 68) / 4;
  metrics.forEach((m, i) => {
    const mx = cardX + 34 + colW * i + colW / 2;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b7589';
    ctx.font = '600 22px -apple-system, "PingFang SC", sans-serif';
    ctx.fillText(m.k, mx, cardY + 200);
    ctx.fillStyle = '#111827';
    ctx.font = '800 32px "SF Pro Display", -apple-system, sans-serif';
    ctx.fillText(m.v, mx, cardY + 250);
  });
  ctx.textAlign = 'left';

  // Mechanism & stations summary
  const mech = mode === 'story' ? trip.booking.arrivalMechanismStory : trip.booking.arrivalMechanismAnatomy;
  ctx.fillStyle = '#1f2937';
  ctx.font = '700 26px -apple-system, "PingFang SC", sans-serif';
  wrapText(ctx, `到达机制：${mech}`, cardX + 38, cardY + 330, cardW - 76, 36, 2);

  const keyStations =
    trip.stations.length <= 7
      ? trip.stations
      : [
          trip.stations[0],
          ...Array.from({ length: 5 }, (_, idx) => {
            const pos = Math.round(((idx + 1) / 6) * (trip.stations.length - 1));
            return trip.stations[pos];
          }),
          trip.stations[trip.stations.length - 1],
        ];
  const stopsLine = keyStations
    .map((s) => (mode === 'story' ? s.nameStory : s.nameAnatomy))
    .join(' → ');
  ctx.fillStyle = '#64748b';
  ctx.font = '500 22px -apple-system, "PingFang SC", sans-serif';
  wrapText(
    ctx,
    `途经站点（共 ${trip.routeSummary?.vesselCount ?? trip.segments.length} 段血管）：${stopsLine}`,
    cardX + 38,
    cardY + 414,
    cardW - 76,
    32,
    2,
  );

  // Stars & receipt footer inside white card
  const starStr = '★'.repeat(Math.max(1, Math.min(5, rating))) + '☆'.repeat(5 - Math.max(1, Math.min(5, rating)));
  ctx.fillStyle = '#f59e0b';
  ctx.font = '700 34px -apple-system, sans-serif';
  ctx.fillText(starStr, cardX + 38, cardY + 502);

  ctx.fillStyle = '#64748b';
  ctx.font = '600 22px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(
    '微血支付已结清 · 血管打车',
    cardX + cardW - 38,
    cardY + 498,
  );
  ctx.textAlign = 'left';

  // Bottom disclaimer
  ctx.fillStyle = '#a3b5d2';
  ctx.font = '500 22px -apple-system, "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('仅供科普参考与娱乐。人体结构、路线和流速均为示意，不能作为诊断或用药依据。', W / 2, H - 72);
  ctx.fillText('学习请查阅专业资料，健康问题请咨询医生或药师。', W / 2, H - 38);

  return canvas.toDataURL('image/png');
}
