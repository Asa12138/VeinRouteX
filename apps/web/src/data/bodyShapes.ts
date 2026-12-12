/**
 * Body silhouette, organs, background vessel network, and flowing blood-cell geometry
 * adapted from Episode 006 v3 (world space 1080 x 4760, mirror axis x = 540).
 * Organ hotspots include standard UBERON IDs inspired by EBI Anatomogram & HuBMAP HRA-VCCF.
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

export function sampleSpline(points: Pt[], perSeg = 14): { pts: Pt[]; arc: number[]; length: number } {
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

/* ---------------- Silhouette ---------------- */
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

export const DETAIL_LEFT: string[] = [
  'M 520 860 C 450 880 330 870 200 925',
  ...Array.from({ length: 8 }, (_, i) => {
    const y = 1080 + i * 118;
    const w = 1 - Math.abs(i - 3) * 0.06;
    return `M 528 ${y} C ${540 - 120 * w} ${y - 34}, ${540 - 300 * w} ${y - 6}, ${540 - 380 * w} ${y + 96}`;
  }),
  'M 520 1180 C 430 1230 300 1220 205 1110',
  'M 160 2840 C 210 2760 330 2760 400 2860',
  'M 250 3010 C 330 3090 430 3180 520 3280',
  'M 470 2120 C 455 2300 452 2500 460 2700',
];
export const DETAIL_CENTER: string[] = ['M 540 1010 L 540 1700', 'M 540 1700 L 540 2080'];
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

/* ---------------- Organs ---------------- */
export const LIVER_CENTER = { x: 278, y: 2256 };
export const HEART_CENTER = { x: 543, y: 1696 };

export const LIVER_PATH =
  'M 130 2248 C 132 2190 193 2148 265 2146 C 335 2140 367 2179 432 2194 ' +
  'C 470 2204 516 2200 538 2218 C 511 2251 475 2254 436 2268 C 399 2290 383 2346 346 2384 ' +
  'C 284 2430 204 2430 158 2387 C 128 2358 117 2299 130 2248 Z';
export const HEART_PATH =
  'M 411 1616 C 433 1561 498 1561 543 1581 C 581 1540 651 1545 676 1602 ' +
  'C 701 1675 668 1774 631 1833 C 560 1846 480 1805 439 1756 C 402 1712 392 1651 411 1616 Z';
export const LUNG_R = 'M 720 1500 C 800 1450 900 1480 920 1580 C 940 1700 900 1800 830 1820 C 760 1830 720 1760 715 1680 C 710 1600 690 1540 720 1500 Z';
export const LUNG_L = 'M 360 1500 C 290 1450 180 1480 160 1580 C 140 1700 180 1800 250 1820 C 320 1830 360 1760 365 1680 C 370 1600 390 1540 360 1500 Z';
export const BRAIN_PATH = 'M 540 90 C 680 90 760 190 750 320 C 740 430 660 500 540 500 C 420 500 340 430 330 320 C 320 190 400 90 540 90 Z';
export const GUT_PATH = 'M 380 2800 C 380 2720 660 2720 680 2800 C 700 2900 680 3060 600 3100 C 520 3130 440 3110 400 3060 C 360 3000 380 2900 380 2800 Z';
export const STOMACH_PATH = 'M 300 2130 C 380 2100 465 2140 452 2212 C 440 2280 382 2300 362 2360 C 342 2420 262 2432 232 2382 C 202 2332 240 2282 258 2232 C 268 2182 262 2150 300 2130 Z';
export const COLON_PATH = 'M 470 3122 C 420 3130 380 3110 375 3060 L 365 2780 C 362 2720 390 2690 440 2690 L 640 2690 C 690 2690 718 2720 715 2780 L 700 3080';
export const KIDNEYS = [
  { x: 228, y: 2560, rot: 12, organId: 'right_kidney' },
  { x: 842, y: 2490, rot: -12, organId: 'left_kidney' },
];
export const KIDNEY_PATH = 'M 0 -92 C 50 -92 62 -40 58 0 C 54 50 40 92 0 92 C -36 92 -52 60 -40 30 C -30 10 -30 -10 -40 -30 C -52 -60 -36 -92 0 -92 Z';
export const BRAIN_GYRI_LEFT = [
  'M 395 170 C 430 150 460 190 505 160',
  'M 360 240 C 400 210 440 262 500 228',
  'M 345 315 C 390 285 430 340 505 300',
  'M 360 390 C 400 360 445 410 505 375',
  'M 410 455 C 445 430 480 465 520 440',
];
export const LUNG_FISSURE_L = 'M 180 1600 C 240 1640 300 1700 352 1760';
export const AIRWAY = 'M 540 640 L 540 1440';
export const BRONCHI = [
  'M 540 1440 C 500 1480 440 1520 380 1580',
  'M 540 1440 C 580 1480 640 1520 700 1580',
  'M 430 1530 C 380 1600 320 1650 260 1700',
  'M 650 1530 C 700 1600 760 1650 820 1700',
];

export interface OrganInspectorInfo {
  id: string;
  nameStory: string;
  nameAnatomy: string;
  uberonId: string;
  summaryStory: string;
  summaryAnatomy: string;
  fact: string;
  x: number;
  y: number;
}

export const ORGAN_INFOS: Record<string, OrganInspectorInfo> = {
  brain: {
    id: 'brain',
    nameStory: '大脑总部 · 血脑屏障门禁',
    nameAnatomy: '脑（大脑半球）',
    uberonId: 'UBERON:0000955',
    summaryStory: '全身体循环的顶级贵宾区，入口设有严格“血脑屏障”门禁，咖啡因可顺利通关，大分子和多数蛋白被拦在门外。',
    summaryAnatomy: '由颈内动脉和椎动脉系统供血；脑毛细血管内皮紧密连接构成血脑屏障（BBB），严格调控物质进入中枢神经系统。',
    fact: '脑重仅占体重约 2%，却接收约 15% 的心输出量。',
    x: 540,
    y: 280,
  },
  heart: {
    id: 'heart',
    nameStory: '心脏四腔立交 · 全身涡轮泵',
    nameAnatomy: '心脏（左/右心房与心室）',
    uberonId: 'UBERON:0000948',
    summaryStory: '右心把静脉车流送去肺泡换气，左心室一脚油门把满氧血以接近 1 m/s 的峰值流速弹射进主动脉。',
    summaryAnatomy: '四腔双泵结构：右心驱动肺循环（低压），左心室驱动体循环（高压），瓣膜保障血液严格单向流动。',
    fact: '静息状态下心率约 60–100 次/分，每日泵血约 7,000 升。',
    x: HEART_CENTER.x,
    y: HEART_CENTER.y,
  },
  lung: {
    id: 'lung',
    nameStory: '肺泡换气服务区 · 充氧加气站',
    nameAnatomy: '肺与肺泡毛细血管网',
    uberonId: 'UBERON:0002048',
    summaryStory: '所有从全身回流右心的车流都必须先来这里绕一圈，红细胞卸下二氧化碳、满载氧气后经肺静脉返回左心。',
    summaryAnatomy: '肺动脉携带脱氧血进入肺泡壁毛细血管网完成气体交换，氧合血经肺静脉回流左心房。',
    fact: '双肺肺泡总表面积约 70 m²，相当于半个羽毛球场。',
    x: 815,
    y: 1655,
  },
  liver: {
    id: 'liver',
    nameStory: '肝脏 · 首过安检站（CYP450）',
    nameAnatomy: '肝脏与肝窦微循环',
    uberonId: 'UBERON:0002107',
    summaryStory: '口服药物经小肠吸收后不能直上高速，必须走肝门静脉进肝窦排队接受 CYP450 代谢安检，这就是著名的“首过效应”。',
    summaryAnatomy: '接收肝门静脉（消化道回流）与肝动脉双重血供；肝窦内血流显著减速，利于肝细胞代谢、解毒与转化。',
    fact: '布洛芬口服生物利用度仍很高，但部分高首过药物可在此被代谢掉一半以上。',
    x: LIVER_CENTER.x,
    y: LIVER_CENTER.y,
  },
  gut: {
    id: 'gut',
    nameStory: '小肠绒毛 · 口服上车总站',
    nameAnatomy: '小肠绒毛与肠系膜上静脉',
    uberonId: 'UBERON:0002108',
    summaryStory: '吞下的药片溶出后在这里跨过肠上皮进入毛细血管，搭上白蛋白顺风车开启全身旅程。',
    summaryAnatomy: '小肠黏膜绒毛与微绒毛极大扩展吸收面积，水溶性与脂溶性小分子经肠系膜静脉系统汇入肝门静脉。',
    fact: '口服布洛芬主要在小肠上段快速吸收，并非在胃内完成全部吸收。',
    x: 520,
    y: 2880,
  },
  kidney: {
    id: 'kidney',
    nameStory: '肾脏 · 血液净水厂与滤过站',
    nameAnatomy: '肾脏与肾动脉灌注',
    uberonId: 'UBERON:0002113',
    summaryStory: '紧贴腹主动脉的 VIP 分叉口，血流量极高，专门负责过滤水溶性代谢物并把最终废物排进尿液。',
    summaryAnatomy: '由腹主动脉直接分出的左/右肾动脉供血，经肾小球滤过与肾小管重吸收调节水盐平衡并清除药物代谢产物。',
    fact: '双肾约接收 20%–25% 的心输出量，是单位重量血流量最高的器官之一。',
    x: 228,
    y: 2560,
  },
};

/* ---------------- Background Vessel Network ---------------- */
export interface BackgroundRoad {
  pts: Pt[];
  kind: 'artery' | 'vein';
  major: boolean;
  dir: 1 | -1;
  oxygenated?: boolean;
}

const IVC_BASE: Pt = [465, 3150];
const AORTA_BASE: Pt = [620, 3150];
const ARCH_BRACHIO: Pt = [610, 1380];
const ARCH_L_SUBCLAVIAN: Pt = [732, 1387];

const TRUNK_ROADS: BackgroundRoad[] = [
  // Aortic root -> arch -> descending aorta
  { pts: [[633, 1754], [584, 1685], [570, 1567], [566, 1452], [610, 1380], [684, 1355], ARCH_L_SUBCLAVIAN, [738, 1480], [718, 1650], [668, 2070], [633, 2490], [620, 2890], AORTA_BASE], kind: 'artery', major: true, dir: 1 },
  // IVC -> Right atrium
  { pts: [IVC_BASE, [458, 2850], [447, 2560], [441, 2140], [450, 1980], [440, 1800], [443, 1660]], kind: 'vein', major: true, dir: 1 },
  // Portal inflow & hepatic outflow
  { pts: [[520, 2860], [522, 2730], [480, 2560], [415, 2443], [351, 2372], [292, 2310]], kind: 'vein', major: true, dir: 1 },
  { pts: [[292, 2310], [319, 2254], [372, 2228], [441, 2140]], kind: 'vein', major: true, dir: 1 },
  { pts: [[227, 2248], [280, 2230], [372, 2228]], kind: 'vein', major: false, dir: 1 },
  // Pulmonary arteries & veins (both lungs)
  { pts: [[493, 1747], [522, 1647], [520, 1542], [637, 1510], [764, 1538], [826, 1582], [851, 1628]], kind: 'artery', oxygenated: false, major: true, dir: 1 },
  { pts: [[520, 1542], [405, 1520], [307, 1546], [242, 1585], [223, 1635]], kind: 'artery', oxygenated: false, major: true, dir: 1 },
  { pts: [[851, 1628], [825, 1677], [763, 1691], [699, 1641], [608, 1602]], kind: 'vein', oxygenated: true, major: true, dir: 1 },
  { pts: [[223, 1635], [255, 1693], [359, 1687], [478, 1644], [608, 1602]], kind: 'vein', oxygenated: true, major: false, dir: 1 },
  // Head & neck arteries
  { pts: [[684, 1355], [685, 1240], [642, 1036], [609, 884], [592, 750]], kind: 'artery', major: true, dir: 1 },
  { pts: [[592, 750], [596, 669], [629, 558], [702, 462], [732, 410], [744, 365]], kind: 'artery', major: true, dir: 1 },
  { pts: [[592, 750], [563, 669], [562, 584], [584, 471], [625, 350]], kind: 'artery', major: false, dir: 1 },
  { pts: [ARCH_BRACHIO, [495, 1318], [408, 1320]], kind: 'artery', major: true, dir: 1 },
  { pts: [[408, 1320], [423, 1110], [452, 878], [487, 739], [480, 613], [443, 533], [373, 432]], kind: 'artery', major: true, dir: 1 },
  { pts: [[408, 1320], [255, 1355], [160, 1380], [60, 1500]], kind: 'artery', major: true, dir: 1 },
  { pts: [ARCH_L_SUBCLAVIAN, [808, 1360], [960, 1400], [1060, 1520]], kind: 'artery', major: true, dir: 1 },
  // Jugular & SVC
  { pts: [[409, 496], [457, 580], [461, 654], [446, 734], [418, 832], [384, 1240], [425, 1480], [443, 1660]], kind: 'vein', major: true, dir: 1 },
  { pts: [[674, 503], [616, 591], [620, 666], [631, 751], [669, 890], [703, 1190], [520, 1448], [425, 1480]], kind: 'vein', major: true, dir: 1 },
  { pts: [[702, 462], [725, 420], [724, 317], [702, 225]], kind: 'artery', major: false, dir: 1 },
  // Renal arteries & veins
  { pts: [[633, 2490], [412, 2520], [228, 2560]], kind: 'artery', major: false, dir: 1 },
  { pts: [[633, 2490], [735, 2470], [842, 2490]], kind: 'artery', major: false, dir: 1 },
  { pts: [[228, 2560], [338, 2562], [447, 2560]], kind: 'vein', major: false, dir: 1 },
  { pts: [[842, 2490], [680, 2531], [447, 2560]], kind: 'vein', major: false, dir: 1 },
  // Mesenteric tributaries
  { pts: [[520, 2860], [400, 2930], [300, 3040]], kind: 'vein', major: false, dir: -1 },
  { pts: [[520, 2860], [650, 2930], [760, 3040]], kind: 'vein', major: false, dir: -1 },
  { pts: [[520, 2860], [460, 3000], [430, 3150]], kind: 'vein', major: false, dir: -1 },
  { pts: [[520, 2860], [610, 2990], [640, 3150]], kind: 'vein', major: false, dir: -1 },
];

const ARM_ART: Pt[] = [[25, 1800], [-30, 2120]];
const RADIAL: Pt[] = [[-30, 2120], [-74, 2450], [-102, 2750], [-128, 2965], [-150, 3070]];
const ULNAR: Pt[] = [[-30, 2120], [-22, 2450], [-52, 2750], [-82, 2965], [-74, 3075]];
const CEPHALIC_UP: Pt[] = [[-160, 2990], [-130, 2700], [-102, 2400], [-82, 2100], [-36, 1750], [0, 1450], [70, 1250], [200, 1300], [330, 1380]];
const LEG_ART: Pt[] = [[395, 3280], [362, 3500], [346, 3800], [330, 4060], [318, 4300], [312, 4560], [300, 4700]];
const LEG_VEIN_DOWN: Pt[] = [[470, 3260], [425, 3500], [408, 3800], [388, 4060], [374, 4300], [366, 4560], [350, 4700]];

export const BACKGROUND_ROADS: BackgroundRoad[] = [
  ...TRUNK_ROADS,
  { pts: [[60, 1500], ...ARM_ART], kind: 'artery', major: true, dir: 1 },
  { pts: [[1060, 1520], ...mirrorPts(ARM_ART)], kind: 'artery', major: true, dir: 1 },
  { pts: RADIAL, kind: 'artery', major: false, dir: 1 },
  { pts: mirrorPts(RADIAL), kind: 'artery', major: false, dir: 1 },
  { pts: ULNAR, kind: 'artery', major: false, dir: 1 },
  { pts: mirrorPts(ULNAR), kind: 'artery', major: false, dir: 1 },
  { pts: [...CEPHALIC_UP, [425, 1480]], kind: 'vein', major: false, dir: 1 },
  { pts: [...mirrorPts(CEPHALIC_UP), [520, 1448], [425, 1480]], kind: 'vein', major: false, dir: 1 },
  { pts: [AORTA_BASE, [524, 3220], ...LEG_ART], kind: 'artery', major: true, dir: 1 },
  { pts: [AORTA_BASE, ...mirrorPts(LEG_ART)], kind: 'artery', major: true, dir: 1 },
  { pts: [IVC_BASE, ...LEG_VEIN_DOWN], kind: 'vein', major: true, dir: -1 },
  { pts: [IVC_BASE, ...mirrorPts(LEG_VEIN_DOWN)], kind: 'vein', major: true, dir: -1 },
];

export const BACKGROUND_ROAD_PATHS = BACKGROUND_ROADS.map((r) => ({ ...r, d: smoothPath(r.pts) }));

export const ROAD_FLOW = BACKGROUND_ROADS.map((r, ri) => {
  const pts = r.dir === 1 ? r.pts : [...r.pts].reverse();
  const s = sampleSpline(pts, 12);
  const count = Math.max(2, Math.min(11, Math.round(s.length / (r.major ? 145 : 195))));
  return {
    ...s,
    oxygenated: r.oxygenated ?? r.kind === 'artery',
    major: r.major,
    speed: (r.kind === 'artery' ? 150 : 85) * (r.major ? 1.15 : 0.85),
    motes: Array.from({ length: count }, (_, k) => ({
      off: (k + seeded(ri * 31 + k * 3 + 1) * 0.7) / count,
      size: 0.75 + seeded(ri * 31 + k * 3 + 2) * 0.6,
      tw: seeded(ri * 31 + k * 3 + 3) * Math.PI * 2,
    })),
  };
});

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
  ...Array.from({ length: 65 }, (_, i) => {
    const x1 = 150 + seeded(i * 7 + 1) * 780;
    const y1 = 860 + seeded(i * 7 + 2) * 2380;
    return capFrom(i, x1, y1, 70 + seeded(i * 7 + 3) * 170);
  }),
  ...Array.from({ length: 16 }, (_, i) => axisCap(i + 900, HEAD_AXIS)),
];

export const LIMB_CAPILLARIES: string[] = [
  ...Array.from({ length: 22 }, (_, i) => axisCap(i + 100, ARM_AXIS)),
  ...Array.from({ length: 26 }, (_, i) => axisCap(i + 300, LEG_AXIS)),
];

export const AMBIENT_MOTES = Array.from({ length: 85 }, (_, i) => {
  const inLimb = seeded(i * 11 + 9) > 0.72;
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
    y = 120 + seeded(i * 11 + 2) * 3150;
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
