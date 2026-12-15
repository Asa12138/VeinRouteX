import { expect, it } from 'vitest';
import { getCatalog, getPresetTrip, planPointToPointRoute } from '@vein-taxi/route-engine';
import { dispatchTrip, expressTrip, passengers, quoteTrip } from '../minitool/express';
import { readTrip, SPEED_OPTIONS, tripUrl } from './share';

const catalog = getCatalog();
const base = 'https://example.org/?s=OLD12345#previous';

it.each(catalog.presets)('replays $id without a share store', ({ id }) => {
  const trip = getPresetTrip(id)!;
  const url = new URL(tripUrl(base, trip, 'anatomy', 0.25, 3));
  expect(url.searchParams.has('s')).toBe(false);
  expect(url.hash).toBe('');
  const restored = readTrip(url.search, catalog);
  expect(restored.trip).toEqual(trip);
  expect(restored).toMatchObject({ mode: 'anatomy', rating: 3, invalid: false });
  expect(SPEED_OPTIONS[restored.speedIdx]).toBe(0.25);
});

it.each([['left_big_toe', 'right_index_finger'], ['left_kidney', 'left_kidney']])(
  'replays a custom route %s → %s with the same passenger and carrier', (originNodeId, destinationNodeId) => {
    const trip = planPointToPointRoute({ originNodeId, destinationNodeId, substanceId: 'caffeine' });
    if (trip.status !== 'supported') throw new Error(trip.title);
    const url = new URL(tripUrl(base, trip, 'story', 4, 2));
    expect(readTrip(url.search, catalog).trip).toEqual(trip);
  },
);

it.each(['?s=OLD12345', '?p=missing', '?from=unknown&to=temple', '?from=stomach&to=temple&carrier=unknown'])(
  'recovers from invalid link %s', search => {
    const restored = readTrip(search + '&rating=Infinity&speed=0', catalog);
    expect(restored.invalid).toBe(true);
    expect(restored.trip.presetId).toBe(catalog.presets[0].id);
    expect(restored.rating).toBe(5);
    expect(SPEED_OPTIONS[restored.speedIdx]).toBe(1);
  },
);

it.each(passengers)('shares %s with the original quote, companion and road', id => {
  const quote = quoteTrip(expressTrip(id, false, 'clear')!, true);
  const ride = dispatchTrip(quote, catalog.substances, 'thrombus');
  const url = new URL(tripUrl(base, ride, 'story', 2, 4));
  const restored = readTrip(url.search, catalog);
  expect(restored).toMatchObject({ invalid: false, pool: true, road: 'thrombus' });
  const replay = dispatchTrip(quoteTrip(restored.trip, restored.pool), catalog.substances, restored.road);
  expect(replay).toEqual(ride);
});

it('keeps ordinary shared rides clear and ignores unknown road names in old links', () => {
  const ride = dispatchTrip(getPresetTrip('ibu-temple-v1')!, catalog.substances, 'clear');
  const url = new URL(tripUrl(base, ride, 'story', 1, 5));
  expect(readTrip(url.search, catalog)).toMatchObject({ pool: false, road: 'clear' });
  expect(readTrip('?p=ibu-temple-v1&road=unknown', catalog).road).toBeUndefined();
  expect(readTrip('?from=bad&to=bad&sub=insulin&pool=1', catalog)).toMatchObject({ invalid: true, pool: false });
});
