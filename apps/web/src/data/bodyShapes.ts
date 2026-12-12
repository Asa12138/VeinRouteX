/**
 * V2 Whole-Body Human Silhouette, Multi-Organ Vector Atlas (18+ clickable organs),
 * and microvascular ambient geometry in 1080 x 4760 world space (mirror axis x = 540).
 * NOTE: Viewer LEFT (x < 540) is anatomical RIGHT; Viewer RIGHT (x > 540) is anatomical LEFT.
 * Organ hotspots & UBERON IDs align with HuBMAP HRA-VCCF and EBI Anatomogram.
 */
import type { Pt } from '@vein-taxi/contracts';

export const MIRROR_X = 1080;
export const mirrorPts = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [MIRROR_X - x, y]);

export function seeded(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function smoothPath(points: Pt[], closed = false): string {
  const n = points.length;
  if (n < 2) return '';
  const at = (i: number) => (closed ? points[(i + n) % n] : points[Math.max(0, Math.min(n - 1, i))]);
  let d = `M ${points[0][0].toFixed(1)} ${points[0][1].toFixed(1)}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return closed ? `${d} Z` : d;
}

export function sampleSpline(points: Pt[], perSeg = 12): { pts: Pt[]; arc: number[]; length: number } {
  const n = points.length;
  const at = (i: number) => points[Math.max(0, Math.min(n - 1, i))];
  const cr = (a: number, b: number, c: number, d: number, t: number) =>
    0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
  const pts: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1);
    const p1 = at(i);
    const p2 = at(i + 1);
    const p3 = at(i + 2);
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg;
      pts.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  pts.push(points[n - 1]);
  const arc = [0];
  for (let i = 1; i < pts.length; i++) {
    arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  return { pts, arc, length: arc[arc.length - 1] };
}

export function pointAtArc(s: { pts: Pt[]; arc: number[] }, a: number): Pt {
  const { pts, arc } = s;
  let lo = 0;
  let hi = arc.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arc[mid] < a) lo = mid + 1;
    else hi = mid;
  }
  if (lo === 0) return pts[0];
  const f = (a - arc[lo - 1]) / Math.max(1e-6, arc[lo] - arc[lo - 1]);
  return [pts[lo - 1][0] + (pts[lo][0] - pts[lo - 1][0]) * f, pts[lo - 1][1] + (pts[lo][1] - pts[lo - 1][1]) * f];
}

function limbOutline(axis: Array<[number, number, number]>): Pt[] {
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < axis.length; i++) {
    const a = axis[Math.max(0, i - 1)];
    const b = axis[Math.min(axis.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const [x, y, w] = axis[i];
    left.push([x + nx * w, y + ny * w]);
    right.push([x - nx * w, y - ny * w]);
  }
  return [...left, ...right.reverse()];
}

/* ---------------- Full-Body Silhouette ---------------- */
export const HEAD_PATH =
  'M 540 40 C 700 40 800 170 790 340 C 784 450 744 530 680 580 C 650 604 610 618 540 620 ' +
  'C 470 618 430 604 400 580 C 336 530 296 450 290 340 C 280 170 380 40 540 40 Z';
export const EAR_L = 'M 296 300 C 262 296 250 336 256 372 C 262 410 280 432 300 428 Z';
export const NECK_PATH = 'M 448 560 L 632 560 C 640 650 650 720 690 800 L 390 800 C 430 720 440 650 448 560 Z';
export const TORSO_PATH = smoothPath(
  [
    [540, 770], [690, 790], [850, 840], [935, 905], [962, 1010],
    [955, 1250], [962, 1500], [950, 1800], [925, 2120], [945, 2400],
    [965, 2700], [962, 2950], [930, 3180], [820, 3300], [660, 3360],
    [540, 3400], [420, 3360], [260, 3300], [150, 3180], [118, 2950],
    [115, 2700], [135, 2400], [155, 2120], [130, 1800], [118, 1500],
    [125, 1250], [118, 1010], [145, 905], [230, 840], [390, 790],
  ],
  true,
);

const ARM_AXIS: Array<[number, number, number]> = [
  [175, 930, 72], [80, 1075, 104], [42, 1400, 92], [2, 1750, 80],
  [-42, 2100, 66], [-68, 2400, 76], [-96, 2700, 62], [-118, 2960, 50],
];
export const ARM_PATH = smoothPath(limbOutline(ARM_AXIS), true);
export const WRIST = { x: -118, y: 2960, rot: 4.3 };
export const HAND_PATH =
  'M -50 -6 C -58 36 -66 66 -78 92 L -104 146 C -112 164 -98 178 -84 166 L -58 122 ' +
  'C -58 138 -60 150 -58 160 L -60 252 C -60 268 -38 268 -38 252 L -34 166 ' +
  'L -30 272 C -30 289 -6 289 -6 272 L -4 168 L 0 266 C 0 282 24 282 24 266 L 26 162 ' +
  'L 32 238 C 32 253 54 253 54 238 L 54 148 C 58 108 56 56 50 -6 Z';

const LEG_AXIS: Array<[number, number, number]> = [
  [338, 3110, 198], [352, 3380, 172], [346, 3700, 138],
  [330, 3980, 94], [322, 4090, 102], [315, 4380, 78], [310, 4590, 52],
];
export const LEG_PATH = smoothPath(limbOutline(LEG_AXIS), true);
export const ANKLE = { x: 310, y: 4590, rot: 14 };
export const FOOT_PATH =
  'M -50 -12 C -58 40 -70 92 -74 128 C -78 158 -60 170 -40 168 L 30 172 C 56 172 64 156 60 132 ' +
  'C 56 90 52 40 50 -12 Z';

/* ---------------- Skeletal / Anatomical Reference Lines ---------------- */
export const DETAIL_LEFT: string[] = [
  // Clavicle
  'M 520 860 C 450 880 330 870 200 925',
  // 8 pairs of ribs
  ...Array.from({ length: 8 }, (_, i) => {
    const y = 1080 + i * 118;
    const w = 1 - Math.abs(i - 3) * 0.06;
    return `M 528 ${y} C ${540 - 120 * w} ${y - 34}, ${540 - 300 * w} ${y - 6}, ${540 - 380 * w} ${y + 96}`;
  }),
  // Pectoral / diaphragm dome
  'M 520 1180 C 430 1230 300 1220 205 1110',
  'M 540 1920 C 430 1900 260 1960 155 2060',
  // Iliac crest & pelvis
  'M 160 2840 C 210 2760 330 2760 400 2860',
  'M 250 3010 C 330 3090 430 3180 520 3280',
  'M 470 2120 C 455 2300 452 2500 460 2700',
];
export const DETAIL_CENTER: string[] = [
  'M 540 780 L 540 1700',
  'M 540 1700 L 540 2820',
  // Vertebral column subtle ticks
  ...Array.from({ length: 16 }, (_, i) => {
    const y = 860 + i * 120;
    return `M 526 ${y} L 554 ${y}`;
  }),
];
export const LIMB_DETAIL_LEFT: string[] = [
  'M 205 900 C 120 930 70 1010 60 1120',
  'M 75 1350 C 55 1500 40 1650 30 1800',
  'M -80 2080 C -50 2095 -20 2100 10 2090',
  'M -40 2250 C -60 2450 -80 2650 -100 2850',
  'M 300 3350 C 320 3550 330 3750 330 3920',
  'M 420 3380 C 400 3600 380 3800 370 3940',
  'M 300 4030 C 300 3990 360 3990 362 4035 C 362 4075 300 4078 300 4030',
  'M 330 4150 C 326 4300 318 4450 312 4560',
];

/* ---------------- Detailed Multi-Organ Vector Shapes ---------------- */
export const LIVER_CENTER = { x: 278, y: 2256 };
export const HEART_CENTER = { x: 543, y: 1696 };

// Brain + Cerebellum + Willis ring
export const BRAIN_PATH = 'M 540 90 C 680 90 760 190 750 320 C 740 430 660 500 540 500 C 420 500 340 430 330 320 C 320 190 400 90 540 90 Z';
export const CEREBELLUM_PATH =
  'M 465 446 C 482 432 518 434 540 450 C 562 434 598 432 615 446 ' +
  'C 626 468 614 504 585 516 C 562 522 552 516 540 512 C 528 516 518 522 495 516 C 466 504 454 468 465 446 Z';
export const BRAIN_GYRI_LEFT = [
  'M 395 170 C 430 150 460 190 505 160',
  'M 360 240 C 400 210 440 262 500 228',
  'M 345 315 C 390 285 430 340 505 300',
  'M 360 390 C 400 360 445 410 505 375',
  'M 410 455 C 445 430 480 465 520 440',
];
export const WILLIS_RING_PATH =
  'M 540 278 L 575 302 L 568 345 L 540 364 L 512 345 L 505 302 Z';

// Eyes & Oral / Sublingual
export const RIGHT_EYE_POS = { x: 445, y: 295 };
export const LEFT_EYE_POS = { x: 635, y: 295 };
export const SUBLINGUAL_PATH =
  'M 492 486 C 512 468 568 468 588 486 C 592 506 574 524 540 524 C 506 524 488 506 492 486 Z';

// Butterfly Thyroid Gland (Neck)
export const THYROID_PATH =
  'M 540 748 C 562 746 572 720 590 718 C 610 716 616 746 610 778 C 604 804 584 812 568 796 ' +
  'C 556 784 550 776 540 776 C 530 776 524 784 512 796 C 496 812 476 804 470 778 ' +
  'C 464 746 470 716 490 718 C 508 720 518 746 540 748 Z';

// Heart + Coronary surface branches
export const HEART_PATH =
  'M 411 1616 C 433 1561 498 1561 543 1581 C 581 1540 651 1545 676 1602 ' +
  'C 701 1675 668 1774 631 1833 C 560 1846 480 1805 439 1756 C 402 1712 392 1651 411 1616 Z';
export const CORONARY_TREE_PATHS = [
  'M 570 1582 C 588 1622 598 1672 594 1732 C 590 1766 578 1796 568 1814',
  'M 594 1664 C 620 1682 642 1708 654 1738',
  'M 548 1592 C 504 1616 474 1662 468 1716 C 464 1746 480 1774 506 1792',
];

// Lungs & Tracheobronchial tree
export const LUNG_LEFT_PERSON =
  'M 720 1500 C 800 1450 900 1480 920 1580 C 940 1700 900 1800 830 1820 C 760 1830 720 1760 715 1680 C 710 1600 690 1540 720 1500 Z';
export const LUNG_RIGHT_PERSON =
  'M 360 1500 C 290 1450 180 1480 160 1580 C 140 1700 180 1800 250 1820 C 320 1830 360 1760 365 1680 C 370 1600 390 1540 360 1500 Z';
export const LUNG_FISSURE_R_1 = 'M 180 1600 C 240 1640 300 1700 352 1760';
export const LUNG_FISSURE_R_2 = 'M 176 1650 C 230 1644 290 1644 358 1656';
export const LUNG_FISSURE_L = 'M 900 1600 C 840 1640 780 1700 728 1760';
export const AIRWAY = 'M 540 640 L 540 1440';
export const BRONCHI = [
  'M 540 1440 C 500 1480 440 1520 380 1580',
  'M 540 1440 C 580 1480 640 1520 700 1580',
  'M 430 1530 C 380 1600 320 1650 260 1700',
  'M 650 1530 C 700 1600 760 1650 820 1700',
];

// Liver + Gallbladder (viewer left / anatomical right)
export const LIVER_PATH =
  'M 130 2248 C 132 2190 193 2148 265 2146 C 335 2140 367 2179 432 2194 ' +
  'C 470 2204 516 2200 538 2218 C 511 2251 475 2254 436 2268 C 399 2290 383 2346 346 2384 ' +
  'C 284 2430 204 2430 158 2387 C 128 2358 117 2299 130 2248 Z';
export const GALLBLADDER_PATH =
  'M 346 2382 C 362 2406 364 2448 342 2468 C 322 2484 298 2470 302 2442 C 306 2418 326 2394 346 2382 Z';

// Stomach (viewer right / anatomical left — directly in world coords, no mirror confusion!)
export const STOMACH_PATH =
  'M 780 2130 C 700 2100 615 2140 628 2212 C 640 2280 698 2300 718 2360 ' +
  'C 738 2420 818 2432 848 2382 C 878 2332 840 2282 822 2232 C 812 2182 818 2150 780 2130 Z';

// Spleen (viewer far right / anatomical left upper quadrant)
export const SPLEEN_PATH =
  'M 885 2168 C 925 2172 950 2218 942 2274 C 934 2324 898 2346 870 2328 ' +
  'C 848 2314 844 2268 854 2224 C 862 2188 866 2166 885 2168 Z';

// Pancreas (retroperitoneal, crossing below stomach toward spleen)
export const PANCREAS_PATH =
  'M 520 2450 C 540 2418 594 2418 656 2408 C 722 2398 784 2376 828 2390 ' +
  'C 842 2398 836 2426 806 2436 C 756 2454 684 2464 612 2474 C 566 2482 528 2504 510 2486 C 500 2476 508 2462 520 2450 Z';

// Kidneys + Adrenals + Ureters + Urinary Bladder
export const KIDNEYS = [
  { x: 228, y: 2560, rot: 12, organId: 'right_kidney', side: 'right' as const },
  { x: 842, y: 2490, rot: -12, organId: 'left_kidney', side: 'left' as const },
];
export const KIDNEY_PATH =
  'M 0 -92 C 50 -92 62 -40 58 0 C 54 50 40 92 0 92 C -36 92 -52 60 -40 30 C -30 10 -30 -10 -40 -30 C -52 -60 -36 -92 0 -92 Z';
export const ADRENAL_RIGHT_PATH = 'M 192 2464 C 212 2424 256 2422 280 2454 C 254 2462 222 2470 192 2464 Z';
export const ADRENAL_LEFT_PATH = 'M 800 2394 C 824 2358 866 2362 882 2398 C 852 2404 824 2404 800 2394 Z';
export const URETER_PATHS = [
  'M 262 2595 C 330 2780 415 3040 492 3212',
  'M 806 2525 C 742 2760 660 3030 588 3212',
];
export const BLADDER_PATH =
  'M 476 3202 C 500 3172 580 3172 604 3202 C 622 3234 606 3294 540 3314 C 474 3294 458 3234 476 3202 Z';

// Small intestine & Colon
export const GUT_PATH =
  'M 392 2810 C 392 2736 654 2736 672 2810 C 690 2904 672 3052 596 3092 ' +
  'C 520 3122 444 3102 406 3052 C 370 2994 392 2904 392 2810 Z';
export const COLON_PATH =
  'M 472 3128 C 420 3136 376 3112 370 3060 L 358 2772 C 356 2714 388 2684 440 2684 ' +
  'L 640 2684 C 694 2684 724 2714 720 2772 L 704 3078 C 698 3114 662 3136 604 3138';

/* ---------------- Ambient Capillaries & Tissue Motes ---------------- */
function capFrom(i: number, x1: number, y1: number, len: number): string {
  const ang = seeded(i * 7 + 4) * Math.PI * 2;
  const cx = x1 + Math.cos(ang + 0.6) * len * 0.5;
  const cy = y1 + Math.sin(ang + 0.6) * len * 0.5;
  const x2 = x1 + Math.cos(ang) * len;
  const y2 = y1 + Math.sin(ang) * len;
  return `M ${x1.toFixed(0)} ${y1.toFixed(0)} Q ${cx.toFixed(0)} ${cy.toFixed(0)} ${x2.toFixed(0)} ${y2.toFixed(0)}`;
}

function axisCap(i: number, axis: Array<[number, number, number]>): string {
  const f = seeded(i * 13 + 5) * (axis.length - 1.001);
  const k = Math.floor(f);
  const t = f - k;
  const a = axis[k];
  const b = axis[k + 1];
  const x = a[0] + (b[0] - a[0]) * t;
  const y = a[1] + (b[1] - a[1]) * t;
  const w = (a[2] + (b[2] - a[2]) * t) * 0.7;
  return capFrom(i + 500, x + (seeded(i * 13 + 6) * 2 - 1) * w, y, 40 + seeded(i * 13 + 7) * 90);
}

const HEAD_AXIS: Array<[number, number, number]> = [
  [540, 120, 160],
  [540, 330, 210],
  [540, 520, 150],
];

export const CAPILLARIES: string[] = [
  ...Array.from({ length: 78 }, (_, i) => {
    const x1 = 150 + seeded(i * 7 + 1) * 780;
    const y1 = 860 + seeded(i * 7 + 2) * 2440;
    return capFrom(i, x1, y1, 65 + seeded(i * 7 + 3) * 155);
  }),
  ...Array.from({ length: 20 }, (_, i) => axisCap(i + 900, HEAD_AXIS)),
];

export const LIMB_CAPILLARIES: string[] = [
  ...Array.from({ length: 26 }, (_, i) => axisCap(i + 100, ARM_AXIS)),
  ...Array.from({ length: 30 }, (_, i) => axisCap(i + 300, LEG_AXIS)),
];

export const AMBIENT_MOTES = Array.from({ length: 90 }, (_, i) => {
  const inLimb = seeded(i * 11 + 9) > 0.7;
  let x: number;
  let y: number;
  if (inLimb) {
    const leg = seeded(i * 11 + 8) > 0.45;
    const axis = leg ? LEG_AXIS : ARM_AXIS;
    const f = seeded(i * 11 + 1) * (axis.length - 1.001);
    const k = Math.floor(f);
    const t = f - k;
    x = axis[k][0] + (axis[k + 1][0] - axis[k][0]) * t;
    y = axis[k][1] + (axis[k + 1][1] - axis[k][1]) * t;
    if (seeded(i * 11 + 7) > 0.5) x = MIRROR_X - x;
  } else {
    x = 170 + seeded(i * 11 + 1) * 740;
    y = 120 + seeded(i * 11 + 2) * 3200;
  }
  return {
    x,
    y,
    speed: 14 + seeded(i * 11 + 3) * 30,
    r: 3 + seeded(i * 11 + 4) * 5,
    rbc: seeded(i * 11 + 5) > 0.45,
    phase: seeded(i * 11 + 6) * Math.PI * 2,
  };
});
