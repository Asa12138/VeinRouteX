import type { CatalogResponse, DisplayMode, ResolvedTrip, ShareRecord } from '@vein-taxi/contracts';
import { getPresetTrip, planPointToPointRoute } from '@vein-taxi/route-engine';

export const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4];

export function tripUrl(base: string, trip: ResolvedTrip, mode: DisplayMode, speed: number, rating: number) {
  const url = new URL(base);
  url.search = '';
  url.hash = '';
  const p = url.searchParams;
  if (trip.presetId) {
    p.set('p', trip.presetId);
  } else {
    p.set('from', trip.originNodeId);
    p.set('to', trip.destinationNodeId);
    p.set('sub', trip.substanceId);
    p.set('carrier', trip.carrierId);
  }
  p.set('mode', mode);
  p.set('speed', String(speed));
  p.set('rating', String(rating));
  return url.href;
}

// Older offline builds stored a random code only in the originating browser.
function legacyPayload(code: string | null) {
  if (typeof window === 'undefined' || !code || !/^[a-z0-9]{8}$/i.test(code)) return;
  try {
    const record: ShareRecord | null = JSON.parse(localStorage.getItem('vein-taxi-share:' + code) ?? 'null');
    return record?.payload;
  } catch {
    return;
  }
}

export function readTrip(search: string, catalog: CatalogResponse) {
  const params = new URLSearchParams(search);
  const old = import.meta.env.MODE === 'minitool' ? undefined : legacyPayload(params.get('s'));
  const preset = old?.presetId ?? params.get('p');
  const from = old?.originNodeId ?? params.get('from');
  const to = old?.destinationNodeId ?? params.get('to');
  const mode: DisplayMode = (old?.mode ?? params.get('mode')) === 'anatomy' ? 'anatomy' : 'story';
  const speed = Number(old?.speed ?? params.get('speed'));
  const rating = Number(old?.rating ?? params.get('rating'));
  let trip = preset ? getPresetTrip(preset) : null;
  if (!preset && from && to) {
    const sub = old?.substanceId ?? params.get('sub') ?? 'iv_tracer';
    const carrier = old?.carrierId ?? params.get('carrier');
    const passenger = catalog.substances.find(s => s.id === sub);
    const vehicle = catalog.carriers.find(c => c.id === carrier);
    if (passenger && (carrier == null || vehicle)) {
      const result = planPointToPointRoute({
        originNodeId: from, destinationNodeId: to, substanceId: passenger.id,
        carrierId: vehicle?.id, allowRoundTrip: true, mode,
      });
      if (result.status === 'supported') trip = result;
    }
  }
  return {
    trip: trip ?? getPresetTrip(catalog.presets[0].id)!,
    invalid: !trip && ['s', 'p', 'from', 'to'].some(key => params.has(key)),
    mode,
    speedIdx: SPEED_OPTIONS.indexOf(SPEED_OPTIONS.includes(speed) ? speed : 1),
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : 5,
  };
}
