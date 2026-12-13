import { describe, expect, it } from 'vitest';
import { getFollowCamera, getOverviewCamera, project, screenDeltaToWorldDelta } from './camera';
import { MAX_SCALE, routeWidth, scaleFromSlider, sliderFromScale } from './navigation';

describe('navigation map', () => {
  it('keeps a thin but legible line in overview and scales it smoothly at phone and desktop sizes', () => {
    const widths = [0.05, 0.15, 0.38, 0.58, 1, 2].map(scale => routeWidth(scale, true));
    expect(widths[0]).toBeGreaterThanOrEqual(2);
    expect(widths[1]).toBeLessThan(4);
    expect(widths[3]).toBeLessThan(10);
    expect(widths[5]).toBe(15);
    expect(widths).toEqual([...widths].sort((a, b) => a - b));
    expect(routeWidth(0.58, false)).toBeLessThan(widths[3]);
  });

  it('maps the full slider to the available scale range without losing small zoom steps', () => {
    const min = getOverviewCamera(360, 700, false).scale;
    expect(scaleFromSlider(0, min)).toBeCloseTo(min);
    expect(scaleFromSlider(100, min)).toBeCloseTo(MAX_SCALE);
    for (const scale of [min, 0.23, 0.58, 1.1, MAX_SCALE]) {
      expect(scaleFromSlider(sliderFromScale(scale, min), min)).toBeCloseTo(scale);
    }
  });

  it('keeps the full body between mobile navigation panels in overview', () => {
    const cam = getOverviewCamera(360, 700, false);
    expect(project(cam, 540, 0).y).toBeGreaterThan(130);
    expect(project(cam, 540, 4760).y).toBeLessThan(700 - 145);
  });

  it('centers a landscape ride between the left panel and action buttons', () => {
    const car = { x: 200, y: 1400 };
    const cam = getFollowCamera(600, 320, car, 0, true, false, false, 2);
    const { x } = project(cam, car.x, car.y);
    expect(x).toBeGreaterThan(330);
    expect(x).toBeLessThan(540);
    expect(getOverviewCamera(600, 320, false).ax).toBe(cam.ax);
  });

  it('keeps a manually zoomed vehicle in view through chest and ordinary follow shots', () => {
    const car = { x: 870, y: 1200 };
    for (const chest of [false, true]) {
      const cam = getFollowCamera(360, 700, car, 130, chest, false, false, 2.8);
      expect(cam.scale).toBeCloseTo(2.8);
      const p = project(cam, car.x, car.y);
      expect(p.x).toBeGreaterThan(35);
      expect(p.x).toBeLessThan(300);
      expect(p.y).toBeLessThan(520);
    }
  });

  it('uses the same flat projection for the mini map, its markers and drag distances', () => {
    const cam = { ...getFollowCamera(360, 700, { x: 280, y: 1400 }, 60, false, false, false), persp: 0 };
    const p = project(cam, 180, 1640);
    const delta = screenDeltaToWorldDelta(cam, p.x - cam.ax, p.y - cam.ay);
    expect(p.visible).toBe(true);
    expect(delta.x).toBeCloseTo(-100);
    expect(delta.y).toBeCloseTo(240);
  });
});
