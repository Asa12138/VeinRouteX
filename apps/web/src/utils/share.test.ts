import { expect, it } from 'vitest';
import { getCatalog, getPresetTrip, planPointToPointRoute } from '@vein-taxi/route-engine';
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
