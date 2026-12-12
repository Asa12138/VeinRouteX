import { expect, it } from 'vitest';
import { createRouteGeometry } from '@vein-taxi/geometry';
import { getCatalog, getPresetTrip } from '@vein-taxi/route-engine';
import { layoutCatalog, layoutTrip } from './atlasLayout';

const atlas = layoutCatalog(getCatalog());

it.each(atlas.presets)('keeps the car and stations aligned on $id', ({ id }) => {
  const source = getPresetTrip(id)!;
  const trip = layoutTrip(source);
  const path = createRouteGeometry(trip.geometry.controlPoints, 720);
  for (const station of trip.stations) {
    const car = path.pointAtU(station.u);
    expect(car.x).toBeCloseTo(station.x);
    expect(car.y).toBeCloseTo(station.y);
  }
  expect(trip.geometry.totalCm).toBe(source.geometry.totalCm);
  expect(trip.geometry.totalTauS).toBe(source.geometry.totalTauS);
  expect(trip.simulation).toEqual(source.simulation);
});
