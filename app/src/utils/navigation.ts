import { clamp } from './camera';

export const MAX_SCALE = 3.6;

// Equal slider distances give equal zoom ratios, including near full-body scale.
export function scaleFromSlider(value: number, min: number) {
  return min * Math.pow(MAX_SCALE / min, clamp(value, 0, 100) / 100);
}

export function sliderFromScale(scale: number, min: number) {
  return 100 * Math.log(clamp(scale, min, MAX_SCALE) / min) / Math.log(MAX_SCALE / min);
}

/** Screen pixels. Keep the route distinguishable from the vessels at either extreme. */
export function routeWidth(scale: number, navigating: boolean) {
  return navigating ? clamp(1.6 + 12 * scale, 2.4, 15) : clamp(1.8 + 10 * scale, 2.6, 10.5);
}
