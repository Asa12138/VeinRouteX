import { describe, expect, it } from 'vitest';
import { createRouteGeometry } from '@vein-taxi/geometry';
import { getCatalog, getPresetTrip } from '@vein-taxi/route-engine';
import { createSimulationModel } from '@vein-taxi/simulation';
import { layoutTrip } from '../data/atlasLayout';
import { getFollowCamera, getOverviewCamera, interpolateCamera, keepVehicleInView, project } from './camera';

describe('follow camera', () => {
  it('keeps the pickup in frame while zooming in from the whole body', () => {
    const pickup = { x: 735, y: 4610 };
    const target = getFollowCamera(1280, 800, pickup, 0, false, false, false);
    let cam = getOverviewCamera(1280, 800, true);
    let distance = Infinity;
    for (let i = 0; i < 90; i++) {
      cam = interpolateCamera(cam, target, 1 - Math.exp(-5.2 / 60));
      const point = project(cam, pickup.x, pickup.y);
      expect(point.y).toBeLessThan(800);
      const offset = Math.hypot(point.x - cam.ax, point.y - cam.ay);
      expect(offset).toBeLessThan(distance);
      distance = offset;
    }
  });

  it.each(getCatalog().presets)('keeps the vehicle on screen throughout $id', ({ id }) => {
    const trip = layoutTrip(getPresetTrip(id)!);
    const { totalCm, totalTauS, controlPoints } = trip.geometry;
    const route = createRouteGeometry(controlPoints, 720);
    const sim = createSimulationModel(trip.simulation, totalCm, totalTauS);
    const { chestStartTau, chestEndTau } = trip.cameraFocusHints;
    const dt = 1 / 60;
    for (const [w, h] of [[1280, 800], [390, 844], [844, 390]]) {
      for (const [speed, zoom] of [[1, null], [4, null], [4, 3.6]] as const) {
        let cam = getOverviewCamera(w, h, true);
        let tau = 0;
        let outside = 0;
        while (tau < totalTauS) {
          tau = Math.min(totalTauS, tau + dt * speed * sim.suggestedRateAtTau(tau));
          const u = sim.mapUAtTau(tau);
          const car = route.pointAtU(u);
          const chest = tau >= (chestStartTau ?? Infinity) && tau <= (chestEndTau ?? -1);
          const target = getFollowCamera(w, h, car, route.headingAtU(u), chest, false, false, zoom);
          cam = keepVehicleInView(interpolateCamera(cam, target, 1 - Math.exp(-5.2 * dt), speed), car, { w, h });
          const { x, y } = project(cam, car.x, car.y);
          if (!(x >= 27 && x <= w - 27 && y >= 27 && y <= h - 27)) outside++;
        }
        expect(outside, `${w}×${h} at ${speed}× zoom ${zoom}`).toBe(0);
      }
    }
  });
});
