import type {
  CatalogCarrier, CatalogSubstance, CatalogPresetSummary, ResolvedTrip, TripStation,
  TripManeuver, TripEventCard, ScatterBranch, TargetRegionId, Pt
} from '@vein-taxi/contracts';

type Segment = ResolvedTrip['segments'][number];
type Narration = Pick<ResolvedTrip, 'titleStory' | 'titleAnatomy' | 'subtitleStory' | 'subtitleAnatomy' | 'booking' |
  'events' | 'maneuvers' | 'pulmonaryWindow' | 'scientificNote'> & { scatterBranches: ScatterBranch[] };

function arrival(id: CatalogSubstance['id'], target: TargetRegionId, walk: boolean): [string, string] {
  if (id === 'rbc_oxygen') {
    if (target === 'left_heart') return ['氧气已装车，下一趟去全身！', '肺泡气体交换后，氧合血经肺静脉和左心房进入左心室。'];
    if (target === 'right_kidney') return ['滤过站放行水和小分子，红细胞沿出球小动脉继续开。', '正常肾小球滤过屏障将红细胞保留在血管内。'];
    return ['送氧员留在车道里，氧可以自己过街。', '红细胞留在血管内，氧可在组织微循环中解离并扩散。'];
  }
  if (id === 'iv_tracer') return ['亮点抵达！顺着亮点就能看清血流方向。', '假定示踪剂保留在血管内，仅标记局部血流。'];
  if (id === 'caffeine') return target === 'cerebral_capillary'
    ? ['咖啡因能穿过血脑屏障，和腺苷抢座，让困意暂时退场。', '路线止于脑毛细血管。咖啡因可通过血脑屏障，在中枢拮抗腺苷受体。']
    : ['这位咖啡因乘客跟着血流到了这里，另一些去了脑部。', '此处展示咖啡因随体循环分布，中枢兴奋作用涉及腺苷受体拮抗。'];
  const knee = target === 'left_knee';
  return [
    (walk ? '阿白师傅留在血管里，布洛芬下车了。' : '这里看到的是随血流经过的布洛芬。') + '它能抑制 COX，让前列腺素少一些，减轻疼痛。',
    (knee ? '研究在关节滑液中检出了布洛芬。' : '') + '布洛芬抑制环氧合酶（COX），减少前列腺素合成。到站时间与镇痛起效时间不同。',
  ];
}

function branches(at: Record<string, TripStation>): ScatterBranch[] {
  if (!at.arch) return [];
  const result: ScatterBranch[] = [];
  function add(id: string, from: string, labelStory: string, labelAnatomy: string, tail: Pt[], color: string) {
    const { x, y, u, tau } = at[from];
    result.push({ id, splitU: u, splitTau: tau, labelStory, labelAnatomy, pts: [[x, y], ...tail], color });
  }
  add('right-neck', 'ascending', '另一队去右侧头颈', '头臂干 → 右颈总动脉', [[610, 1380], [495, 1318], [408, 1320], [423, 1110], [452, 878], [487, 739]], '#80e3ff');
  add('left-arm', 'arch', '这一队去左臂', '左锁骨下动脉 → 左上肢', [[732, 1387], [808, 1360], [960, 1400], [1060, 1520], [1055, 1800], [1110, 2120]], '#ffc874');
  if (at.abdominal_aorta) {
    add('left-renal', 'abdominal_aorta', '分一队去左肾', '左肾动脉', [[735, 2470], [842, 2490]], '#dbabff');
    if (at.right_kidney) add('legs', 'abdominal_aorta', '还有乘客继续南下', '腹主动脉 → 右髂总动脉', [[620, 2890], [620, 3150], [524, 3220], [395, 3280], [362, 3500]], '#76efbe');
    else add('right-renal', 'abdominal_aorta', '一队拐去右肾', '右肾动脉', [[412, 2520], [228, 2560]], '#76efbe');
  } else {
    add('renal', 'arch', '另一队去右肾', '降主动脉 → 右肾动脉', [[732, 1387], [738, 1480], [718, 1650], [668, 2070], [633, 2490], [412, 2520], [228, 2560]], '#76efbe');
  }
  return result;
}

function maneuver(s: Segment): TripManeuver {
  const actions: Partial<Record<string, [TripManeuver['icon'], string, string]>> = {
    sinusoid: ['check', '前方安检', '进入肝窦'],
    right_ventricle: ['right', '右心换乘', '经三尖瓣'],
    pulmonary_trunk: ['loop', '驶往换气区', '经肺动脉瓣'],
    left_ventricle: ['straight', '准备弹射', '经二尖瓣'],
    eject: ['boost', '弹射起步', '经主动脉瓣射血'],
    carotid: ['left', '转入上行线', '进入左颈总动脉'],
    descending_aorta: ['keepRight', '沿主路下行', '沿降主动脉下行'],
    temporal: ['keepRight', '沿耳前小路走', '经颈外动脉'],
    left_ica: ['left', '驶入进颅专线', '经颈内动脉'],
    right_renal_artery: ['left', '转向右肾', '进入右肾动脉'],
  };
  const [icon, actionStory, actionAnatomy] = s.kind === 'tissue' ? ['walk' as const, '下车步行', '游离分子跨血管壁'] :
    actions[s.toNodeId] ?? ['straight', '前往', '流向'];
  return { untilTau: s.tau1, icon, actionStory, actionAnatomy, roadStory: s.storyNameZh, roadAnatomy: s.nameZh };
}

export function narrate(substance: CatalogSubstance, carrier: CatalogCarrier, target: TargetRegionId,
  stations: TripStation[], segments: Segment[], preset?: CatalogPresetSummary): Narration {
  const at = Object.fromEntries(stations.map(s => [s.nodeId, s]));
  const start = stations[0], end = stations.at(-1)!;
  const walk = segments.find(s => s.kind === 'tissue');
  const [arrivalMechanismStory, arrivalMechanismAnatomy] = arrival(substance.id, target, !!walk);
  const events: TripEventCard[] = [];
  function event(id: string, startTau: number, endTau: number, tone: TripEventCard['tone'], titleStory: string,
    bodyStory: string, titleAnatomy: string, bodyAnatomy: string) {
    events.push({ id, startTau, endTau, tone, titleStory, bodyStory, titleAnatomy, bodyAnatomy });
  }
  if (at.sinusoid) event('first-pass', at.liver_in.tau, at.liver_out.tau, 'jam', '肝窦安检 · 前方拥堵',
    '肠道来的乘客先过肝，有的会被肝细胞改造。我们跟着继续出发的这一位。',
    '门静脉回流与首过代谢', '吸收后的分子随门静脉血入肝，进入体循环前可能部分代谢。肝窦慢行是示意。');
  if (at.svc) event('iv', 0, at.right_atrium.tau, 'info', '免首过，仍要绕行', '上腔静脉通向右心。想去头部，也得先去肺里兜一圈。',
    '上肢静脉回流', '静脉入路绕过胃肠吸收及肝首过，仍须经右心和肺循环到达左心。');
  if (at.lung_capillary) event('gas', at.pulmonary_trunk.tau, at.pulmonary_vein.tau, 'info', '肺泡换气服务区',
    '氧上车，二氧化碳下车。车队始终沿着肺泡外的血管走。', '肺泡气体交换', '氧由肺泡进入血液并与血红蛋白结合，二氧化碳由血液扩散至肺泡。');
  if (at.arch) event('scatter', at.left_ventricle.tau, at.bifurcation?.tau ?? at.abdominal_aorta.tau, 'info',
    substance.id === 'ibuprofen' ? '布洛芬怎么知道哪儿疼？' : '岔路口分头走',
    '它没有导航！同一批乘客随血流散往全身，镜头只跟着其中一位。',
    '体循环分流', '各器官并联灌注。分支轨迹仅示意可能的去向，数量不代表分配比例。');
  if (preset?.id === 'ibu-temple-v1') event('plaque', at.bifurcation.tau, at.temporal.tau, 'work',
    '斑块施工 · 请减速', '前方车道变窄，沿颈外动脉往耳前走。', '颈动脉分叉处斑块示意', '假设局部有斑块使管腔变窄，画面不表示狭窄程度或真实流速。');
  if (walk) event('walk', walk.tau0, end.tau, 'walk', '前方下车步行', '阿白师傅靠边停车，游离的布洛芬穿过血管壁。',
    '游离药物分布', '布洛芬与白蛋白可逆结合，这里追踪解离后进入组织的分子。');
  if (at.cerebral_capillary || at.right_kidney) event('destination', stations.at(-2)!.tau, end.tau, 'info',
    end.nameStory, arrivalMechanismStory, end.nameAnatomy, arrivalMechanismAnatomy);
  const pulmonaryWindow = at.lung_capillary ? {
    startTau: at.right_atrium.tau, endTau: at.left_ventricle.tau,
    stages: [
      { name: '右心', detailStory: '右心发车，去肺装氧', detailAnatomy: '右心室射血进入肺动脉干', untilTau: at.pulmonary_trunk.tau, color: '#75b4ff' },
      { name: '肺泡', detailStory: '氧上车，二氧化碳下车', detailAnatomy: '肺泡与毛细血管进行气体交换', untilTau: at.pulmonary_vein.tau, color: '#71dec1' },
      { name: '左心', detailStory: '满载返程，准备弹射', detailAnatomy: '氧合血经肺静脉流回左心', untilTau: at.left_ventricle.tau, color: '#ff7d72' },
    ],
  } : undefined;
  const maneuvers = segments.map(maneuver);
  maneuvers.push({ untilTau: end.tau, icon: 'arrive', actionStory: '已到达', roadStory: end.nameStory, actionAnatomy: '到达', roadAnatomy: end.nameAnatomy });
  return {
    titleStory: preset?.titleStory ?? substance.storyNameZh + '去' + end.nameStory,
    titleAnatomy: preset?.titleAnatomy ?? substance.nameZh + ' · ' + start.nameAnatomy + '至' + end.nameAnatomy,
    subtitleStory: preset?.subtitleStory ?? carrier.driverName + '从' + start.nameStory + '出发，沿途看看谁在岔路口转弯。',
    subtitleAnatomy: preset?.subtitleAnatomy ?? substance.taglineAnatomy + '终点为' + end.nameAnatomy + '。',
    events, maneuvers, pulmonaryWindow, scatterBranches: branches(at), scientificNote: arrivalMechanismAnatomy,
    booking: {
      originLabelStory: start.nameStory, originLabelAnatomy: start.nameAnatomy, targetLabelStory: end.nameStory, targetLabelAnatomy: end.nameAnatomy,
      vehicleTier: carrier.storyNameZh, vehicleDesc: carrier.descriptionStory, driverName: carrier.driverName, driverTitle: carrier.nameZh,
      atpCost: preset?.atpCost ?? Math.round(end.tau + 4), rideBadgeColor: carrier.color,
      driverFrom: { x: start.x - 64, y: start.y + 110 }, dispatchNote: carrier.driverName + '已接单，正在赶来。', urgedNote: '师傅说，车速得听心跳和血流的！',
      arrivalMechanismStory, arrivalMechanismAnatomy, arrivalWaitNote: substance.id === 'ibuprofen' ? '到站啦，起效还要等一等。' : undefined,
    },
  };
}
