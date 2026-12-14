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
  'M540 40 C685 40 765 136 761 301 C758 385 737 481 695 528 ' +
  'C638 580 605 614 540 614 C475 614 442 580 385 528 C343 481 322 385 319 301 C315 136 395 40 540 40 Z';
export const EAR_L = 'M327 304 C261 266 290 404 326 424 L346 422 Z';
export const NECK_PATH = 'M410 507 L670 507 C648 695 699 708 863 788 L217 788 C381 708 432 695 410 507 Z';
export const TORSO_PATH =
  'M540 714 C660 711 700 722 820 763 C945 793 1028 805 1061 935 ' +
  'C1080 1102 963 1246 950 1410 C944 1534 893 1640 893 1798 ' +
  'C894 1964 994 2095 986 2360 C983 2490 873 2533 756 2502 L540 2530 ' +
  'L324 2502 C207 2533 97 2490 94 2360 C86 2095 186 1964 187 1798 ' +
  'C187 1640 136 1534 130 1410 C117 1246 0 1102 19 935 C52 805 135 793 260 763 ' +
  'C380 722 420 711 540 714 Z';

const ARM_AXIS: Array<[number, number, number]> = [
  [146,892,78],[48,983,149],[0,1170,148],[-38,1410,122],[-77,1600,103],
  [-105,1730,88],[-136,1910,109],[-161,2080,98],[-190,2330,70],[-200,2530,62],
];
export const ARM_PATH = smoothPath(limbOutline(ARM_AXIS), true);
export const WRIST = { x: -200, y: 2516, rot: 4 };
export const HAND_PATH =
  'M-61 -8 Q-75 69 -97 121 L-146 211 Q-151 246 -121 231 L-77 178 ' +
  'L-80 320 Q-66 355 -47 323 L-39 208 L-34 359 Q-17 390 2 354 L4 212 ' +
  'L12 340 Q29 376 44 337 L43 209 L54 289 Q73 321 83 287 L84 154 Q88 95 61 -8 Z';

const LEG_AXIS: Array<[number, number, number]> = [
  [305,2280,207],[306,2480,212],[318,2740,197],[330,2980,164],[340,3260,125],
  [339,3410,110],[334,3530,116],[326,3670,106],[315,3910,128],[307,4080,112],
  [307,4340,76],[310,4480,65],[310,4565,70],
];
export const LEG_PATH = smoothPath(limbOutline(LEG_AXIS), true);
export const ANKLE = { x: 310, y: 4545, rot: 10 };
export const FOOT_PATH =
  'M-64 -16 C-59 55 -137 105 -130 181 Q-127 217 -58 233 L44 245 ' +
  'Q94 245 88 184 L70 92 Q52 34 64 -16 Z';

/* ---------------- Skeletal / Anatomical Reference Lines ---------------- */
export const DETAIL_LEFT: string[] = [
  // Clavicle
  'M 520 860 C 450 880 330 870 200 925',
  // 8 pairs of ribs
  ...Array.from({ length: 8 }, (_, i) => {
    const y = 965 + i * 70;
    const w = 1 - Math.abs(i - 3) * 0.06;
    return `M 528 ${y} C ${540 - 120 * w} ${y - 34}, ${540 - 300 * w} ${y - 6}, ${540 - 380 * w} ${y + 65}`;
  }),
  'M540 1545 Q350 1440 158 1520',
  'M124 2085 Q310 2100 466 2330',
  'M272 2250 Q348 2390 508 2430',
];
export const DETAIL_CENTER = ['M540 820 L540 2270'];
export const LIMB_DETAIL_LEFT = [
  'M128 902 Q-48 924 -45 1360', 'M-75 1560 Q-185 2070 -194 2470',
  'M213 2470 Q242 3050 302 3380', 'M429 2630 Q438 3180 375 3380',
  'M271 3500 C277 3440 401 3440 398 3502 C390 3618 286 3618 271 3500 Z',
  'M338 3660 Q311 4080 318 4490',
];

/* ---------------- Detailed Multi-Organ Vector Shapes ---------------- */
export const LIVER_CENTER = { x: 299, y: 1671 };
export const HEART_CENTER = { x: 543, y: 1336 };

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
  'M 411 1256 C 433 1201 498 1201 543 1221 C 581 1180 651 1185 676 1242 ' +
  'C 701 1315 668 1414 631 1473 C 560 1482 480 1445 439 1396 C 402 1352 392 1291 411 1256 Z';
export const CORONARY_TREE_PATHS = [
  'M 570 1222 C 588 1262 598 1312 594 1372 C 590 1406 578 1436 568 1454',
  'M 594 1304 C 620 1322 642 1348 654 1378',
  'M 548 1232 C 504 1256 474 1302 468 1356 C 464 1386 480 1414 506 1432',
];

// Lungs & Tracheobronchial tree
export const LUNG_LEFT_PERSON =
  'M720 949 C757 868 801 908 855 1013 C917 1134 941 1375 889 1480 ' +
  'C817 1440 760 1457 691 1465 C738 1342 662 1284 674 1162 C683 1057 695 1004 720 949 Z';
export const LUNG_RIGHT_PERSON =
  'M360 949 C323 868 279 908 225 1013 C163 1134 139 1375 191 1480 ' +
  'C263 1440 348 1443 409 1465 C375 1323 423 1277 406 1162 C397 1057 385 1004 360 949 Z';
export const LUNG_FISSURE_R_1 = 'M 180 1240 C 240 1280 300 1340 352 1400';
export const LUNG_FISSURE_R_2 = 'M 176 1290 C 230 1284 290 1284 358 1296';
export const LUNG_FISSURE_L = 'M 900 1240 C 840 1280 780 1340 728 1400';
export const AIRWAY = 'M 540 640 L 540 1096';
export const BRONCHI = [
  'M 540 1096 C 500 1126 440 1160 380 1220',
  'M 540 1096 C 580 1126 640 1160 700 1220',
  'M 430 1170 C 380 1240 320 1290 260 1340',
  'M 650 1170 C 700 1240 760 1290 820 1340',
];

// Liver + Gallbladder (viewer left / anatomical right)
export const LIVER_PATH =
  'M 163 1665 C 159 1625 213 1596 280 1594 C 346 1590 378 1617 439 1628 ' +
  'C 475 1635 518 1632 538 1644 C 513 1667 480 1669 445 1679 C 412 1694 399 1733 368 1760 ' +
  'C 315 1792 245 1792 201 1762 C 172 1742 156 1701 163 1665 Z';
export const GALLBLADDER_PATH =
  'M 368 1758 C 383 1775 386 1804 367 1818 C 349 1829 329 1820 332 1800 C 334 1783 350 1767 368 1758 Z';

// Stomach (viewer right / anatomical left — directly in world coords, no mirror confusion!)
export const STOMACH_PATH =
  'M 768 1586 C 693 1575 611 1590 622 1640 C 631 1687 683 1701 699 1743 ' +
  'C 714 1785 784 1793 814 1758 C 844 1724 814 1689 801 1654 C 795 1619 802 1597 768 1586 Z';

// Spleen (viewer far right / anatomical left upper quadrant)
export const SPLEEN_PATH =
  'M 864 1609 C 901 1612 920 1644 907 1683 C 895 1718 861 1733 837 1721 ' +
  'C 819 1711 818 1679 831 1648 C 841 1623 846 1608 864 1609 Z';

// Pancreas (retroperitoneal, crossing below stomach toward spleen)
export const PANCREAS_PATH =
  'M 523 1806 C 540 1783 588 1783 642 1776 C 701 1769 757 1754 795 1764 ' +
  'C 807 1769 800 1789 773 1796 C 728 1808 665 1815 603 1822 C 563 1828 529 1843 514 1831 C 505 1824 512 1814 523 1806 Z';

// Kidneys + Adrenals + Ureters + Urinary Bladder
export const KIDNEYS = [
  { x: 261, y: 1882, rot: 12, organId: 'right_kidney', side: 'right' as const },
  { x: 805, y: 1833, rot: -12, organId: 'left_kidney', side: 'left' as const },
];
export const KIDNEY_PATH =
  'M 0 -92 C 50 -92 62 -40 58 0 C 54 50 40 92 0 92 C -36 92 -52 60 -40 30 C -30 10 -30 -10 -40 -30 C -52 -60 -36 -92 0 -92 Z';
export const ADRENAL_RIGHT_PATH = 'M 237 1815 C 252 1788 290 1786 313 1808 C 291 1814 263 1820 237 1815 Z';
export const ADRENAL_LEFT_PATH = 'M 770 1767 C 794 1742 831 1744 843 1769 C 816 1774 791 1774 770 1767 Z';
export const URETER_PATHS = [
  'M 289 1907 C 341 2044 415 2237 492 2365',
  'M 776 1858 C 730 2029 660 2229 588 2365',
];
export const BLADDER_PATH =
  'M 476 2357 C 500 2335 580 2335 604 2357 C 622 2381 606 2426 540 2451 C 474 2426 458 2381 476 2357 Z';

// Small intestine & Colon
export const GUT_PATH =
  'M 399 2066 C 402 2011 647 2011 666 2066 C 686 2136 672 2246 596 2275 ' +
  'C 520 2298 444 2283 406 2246 C 371 2203 396 2136 399 2066 Z';
export const COLON_PATH =
  'M 472 2302 C 420 2308 376 2290 370 2252 L 368 2038 C 369 1995 400 1972 448 1972 ' +
  'L 632 1972 C 682 1972 711 1995 710 2038 L 704 2265 C 698 2292 662 2308 604 2310';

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
    const y1 = 860 + seeded(i * 7 + 2) * 1520;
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
    y = 120 + seeded(i * 11 + 2) * 2210;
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
