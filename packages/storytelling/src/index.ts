import type {
  CatalogCarrier, CatalogSubstance, CatalogPresetSummary, ResolvedTrip, TripStation,
  TripManeuver, TripEventCard, ScatterBranch, VesselEdge, RoutePhysiologySummary
} from '@vein-taxi/contracts';

type Segment = ResolvedTrip['segments'][number];
type Narration = Pick<ResolvedTrip, 'titleStory' | 'titleAnatomy' | 'subtitleStory' | 'subtitleAnatomy' | 'booking' |
  'events' | 'maneuvers' | 'pulmonaryWindow' | 'scientificNote'> & { scatterBranches: ScatterBranch[] };

function arrival(id: CatalogSubstance['id'], target: string, walk: boolean): [string, string] {
  if (id === 'nitroglycerin') return ['沿血流分头走，镜头跟着其中一份。硝酸甘油还能舒张静脉，让心脏省些力。','硝酸甘油可舒张血管，降低心脏前负荷和心肌耗氧量。冠脉只是分布路径之一。'];
  if (id === 'glucose') return ['能量补给车到站，葡萄糖还要靠转运蛋白进入细胞。','血糖随灌注到达局部，组织摄取取决于转运及代谢状态。'];
  if (id === 'rbc_oxygen') {
    if (target === 'left_heart') return ['氧气已装车，下一趟去全身！', '肺泡气体交换后，氧合血经肺静脉和左心房进入左心室。'];
    if (target === 'right_kidney' || target === 'left_kidney') return ['滤过站放行水和小分子，红细胞沿出球小动脉继续开。', '正常肾小球滤过屏障将红细胞保留在血管内。'];
    return ['送氧员留在车道里，氧可以自己过街。', '红细胞留在血管内，氧可在组织微循环中解离并扩散。'];
  }
  if (id === 'iv_tracer' && ['left_kidney','right_kidney'].includes(target)) return ['亮点抵达滤过站。随血流来到肾脏，接下来能不能过筛还得看分子本身。','本次示踪止于肾小球，滤过和最终尿排泄是不同过程。'];
  if (id === 'iv_tracer') return ['亮点抵达！顺着亮点就能看清血流方向。', '假定示踪剂保留在血管内，仅标记局部血流。'];
  if (id === 'caffeine') return ['cerebral_capillary','right_cerebral_capillary','cerebellum'].includes(target)
    ? ['咖啡因能穿过血脑屏障，和腺苷抢座，让困意暂时退场。', '路线止于脑毛细血管。咖啡因可通过血脑屏障，在中枢拮抗腺苷受体。']
    : ['这位咖啡因乘客跟着血流到了这里，另一些去了脑部。', '此处展示咖啡因随体循环分布，中枢兴奋作用涉及腺苷受体拮抗。'];
  if (id !== 'ibuprofen') return ['已到达目标血管床。','本段追踪止于局部血管。'];
  const knee = target === 'left_knee';
  return [
    (walk ? '阿白师傅留在血管里，布洛芬下车了。' : '这里看到的是随血流经过的布洛芬。') + '它能抑制 COX，让前列腺素少一些，减轻疼痛。',
    (knee ? '研究在关节滑液中检出了布洛芬。' : '') + '布洛芬抑制环氧合酶（COX），减少前列腺素合成。到站时间与镇痛起效时间不同。',
  ];
}

function branches(stations: TripStation[], alternatives: VesselEdge[][]): ScatterBranch[] {
  const colors = ['#80e3ff','#ffc874','#dbabff','#76efbe'];
  return alternatives.flatMap((edges, i) => edges.map((edge,j) => ({
    id: edge.id, labelStory: '另一队去'+edge.storyNameZh, labelAnatomy:edge.nameZh,
    splitU: stations[i].u, splitTau: stations[i].tau, pts:edge.pts, color:colors[(i+j)%colors.length],
  })));
}

function maneuver(s: Segment): TripManeuver {
  const actions: Partial<Record<string, [TripManeuver['icon'], string, string]>> = {
    coronary_myocardium: ['check','给心脏送氧','灌注心肌'],
    right_pulmonary_vein: ['loop','沿右肺回程线','进入右肺静脉'],
    left_coronary_artery: ['left','转进冠脉','进入左冠状动脉'],
    right_coronary_artery: ['right','转进冠脉','进入右冠状动脉'],
    lingual_vein: ['straight','舌下出发','经舌静脉回流'],
    basilar_artery: ['straight','驶向后脑','进入椎基底动脉系统'],
    ivc_bifurcation: ['straight','两腿车流汇合','汇入下腔静脉'],
    svc: ['straight','汇入上腔快线','经上腔静脉回心'],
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
    actions[s.toNodeId] ?? (s.kind === 'vein' ? ['straight','沿回程车道','静脉回流经'] : s.kind === 'capillary' ? ['check','减速进站','进入微循环'] : ['straight', '前往', '流向']);
  return { untilTau: s.tau1, icon, actionStory, actionAnatomy, roadStory: s.storyNameZh, roadAnatomy: s.nameZh };
}

export function narrate(substance: CatalogSubstance, carrier: CatalogCarrier, target: string,
  stations: TripStation[], segments: Segment[], preset?: CatalogPresetSummary,
  alternatives: VesselEdge[][] = [], summary?: RoutePhysiologySummary): Narration {
  const start = stations[0], end = stations.at(-1)!;
  const walk = segments.find(s => s.kind === 'tissue');
  const [story, anatomy] = arrival(substance.id, target, !!walk);
  const arrivalMechanismStory = (summary?.isRoundTrip ? '绕完一圈，回到' : '已抵达') + end.nameStory + '。' + story;
  const arrivalMechanismAnatomy = end.summaryAnatomy + anatomy;
  const events: TripEventCard[] = [];
  function event(id: string, startTau: number, endTau: number, tone: TripEventCard['tone'], titleStory: string,
    bodyStory: string, titleAnatomy: string, bodyAnatomy: string) {
    events.push({ id, startTau, endTau, tone, titleStory, bodyStory, titleAnatomy, bodyAnatomy });
  }
  // Index by occurrence: a round trip has two stations with the same ID and different clocks.
  const index = (...ids: string[]) => stations.findIndex(s => ids.includes(s.nodeId));
  const last = stations.length-1;
  const time = (i: number) => stations[Math.min(last,Math.max(0,i))].tau;
  const liver = index('sinusoid');
  if (liver >= 0 && summary?.passesLiverFirstPass) event('first-pass',time(liver-1),time(liver+2),'jam',
    '肝窦安检 · 前方拥堵','消化道来的乘客先过肝，有些分子会在这里被改造。','门静脉回流与首过代谢',
    '经胃肠道吸收的部分物质在进入体循环前可被肝脏代谢。');
  if (start.nodeId === 'arm_iv_entry') event('iv',0,time(index('right_atrium') > 0 ? index('right_atrium') : 2),'info',
    '右臂搭上回程车','上肢静脉先把乘客送向右心。','上肢静脉回流','静脉入路绕过胃肠吸收及肝首过。');
  if (start.nodeId === 'sublingual_mucosa') event('sublingual',0,time(3),'info',
    '舌下上车，绕过首过安检','舌下吸收入血的这部分乘客沿颈部静脉回心。','舌下静脉回流',
    '经舌下黏膜进入体静脉的部分避开肝首过，吞咽入胃的部分走另一条路径。');
  const leg = segments.findIndex(s => s.kind === 'vein' && /saphenous|popliteal|femoral/.test(s.fromNodeId+' '+s.toNodeId));
  if (leg >= 0) event('leg-return',time(leg),time(leg+3),'info','逆着重力回心','走路时小腿肌肉一收缩，就帮静脉里的血往上走。',
    '下肢静脉回流','站立行走时骨骼肌泵与静脉瓣共同促进血液向心回流。');
  const lung = index('lung_capillary','right_lung_capillary');
  let pulmonaryWindow: ResolvedTrip['pulmonaryWindow'];
  if (lung >= 0) {
    const gasStart = Math.max(0,lung-(stations[lung].nodeId === 'right_lung_capillary' ? 2 : 1));
    const gasEnd = Math.min(last,lung+1);
    const startTau = time(gasStart-2), endTau = time(gasEnd+2);
    event('gas',time(gasStart),time(gasEnd),'info','肺泡换气服务区','氧上车，二氧化碳下车。车队沿着肺泡外的血管走。',
      '肺泡气体交换','氧由肺泡扩散入血并与血红蛋白结合，二氧化碳由血液扩散至肺泡。');
    const stages = [];
    if (time(gasStart)>startTau) stages.push({name:'右心',detailStory:'右心发车，去肺装氧',detailAnatomy:'右心室射血进入肺动脉干',untilTau:time(gasStart),color:'#75b4ff'});
    stages.push({name:'肺泡',detailStory:'氧上车，二氧化碳下车',detailAnatomy:'肺泡与毛细血管进行气体交换',untilTau:time(gasEnd),color:'#71dec1'});
    if (endTau>time(gasEnd)) stages.push({name:'左心',detailStory:'沿肺静脉返程',detailAnatomy:'氧合血经肺静脉流回左心',untilTau:endTau,color:'#ff7d72'});
    pulmonaryWindow = {startTau,endTau,stages};
  }
  const arch = index('arch');
  const classic = preset?.id === 'ibu-temple-v1';
  if (arch >= 0) event('scatter',time(arch-3),time(arch+2),'info',
    substance.id === 'ibuprofen' ? '布洛芬怎么知道哪儿疼？' : '岔路口分头走',
    '同一批乘客随血流散往全身，镜头只跟着其中一位。','体循环分流','各器官并联灌注。分支轨迹仅示意可能的去向，数量不代表分配比例。');
  if (classic) event('plaque',time(index('bifurcation')),time(index('temporal')),'work',
    '斑块施工 · 请减速','前方车道变窄，沿颈外动脉往耳前走。','颈动脉分叉处斑块示意','假设局部有斑块使管腔变窄，画面不表示狭窄程度或真实流速。');
  const coronary = index('left_coronary_artery','right_coronary_artery','coronary_myocardium','coronary_sinus');
  if (coronary >= 0) event('coronary',time(coronary-1),time(coronary+1),'info','心脏也要给自己送氧',
    '刚到主动脉根部，就有车队转进心脏自己的供血路。','冠状动脉灌注','冠状动脉起自主动脉根部，心肌静脉血大部分经冠状窦回流至右心房。');
  const brain = index('left_ica','right_ica','basilar_artery','left_vertebral_artery','left_pca','right_pca');
  if (brain >= 0) event('willis',time(brain-1),time(brain+1),'info','脑底的联络线',
    '颈内动脉和椎基底动脉两套供血系统，在脑底有路相通。','Willis 环与侧支循环','脑底动脉环连接前后循环，侧支血流的方向受压力差影响。');
  const bbb = index('cerebral_capillary','right_cerebral_capillary','cerebellum');
  if (bbb >= 0) event('bbb',time(bbb-1),time(bbb+1),'info','到脑血管了，能下车吗？',
    '血脑屏障会挑选能进脑组织的乘客。','血脑屏障','到达脑微血管只代表灌注，跨内皮转运取决于分子性质和转运机制。');
  const kidney = index('right_kidney','left_kidney');
  if (kidney >= 0) event('renal',time(kidney-1),time(kidney+1),'info','滤过站只让部分乘客过筛',
    '红细胞继续走血管，水和一些小分子可以进入滤液。','肾小球滤过','最终排泄量还受肾小管重吸收和分泌影响。');
  if (walk) event('walk',walk.tau0,walk.tau1,'walk','前方下车步行','阿白师傅靠边停车，游离的布洛芬穿过血管壁。',
    '游离药物分布','布洛芬与白蛋白可逆结合，这里追踪解离后进入组织的分子。');
  if (!events.length) event('destination',time(last-1),end.tau,'info',end.nameStory,end.summaryStory,end.nameAnatomy,end.summaryAnatomy);
  events.sort((a,b) => a.startTau-b.startTau);
  const maneuvers = segments.map(maneuver);
  maneuvers.push({ untilTau: end.tau, icon: 'arrive', actionStory: '已到达', roadStory: end.nameStory, actionAnatomy: '到达', roadAnatomy: end.nameAnatomy });
  return {
    titleStory: preset?.titleStory ?? substance.storyNameZh + '去' + end.nameStory,
    titleAnatomy: preset?.titleAnatomy ?? substance.nameZh + ' · ' + start.nameAnatomy + '至' + end.nameAnatomy,
    subtitleStory: preset?.subtitleStory ?? carrier.driverName + '从' + start.nameStory + '出发，沿途看看谁在岔路口转弯。',
    subtitleAnatomy: preset?.subtitleAnatomy ?? start.nameAnatomy + ' → ' + end.nameAnatomy + '，沿血流方向追踪。',
    events, maneuvers, pulmonaryWindow, scatterBranches: branches(stations,alternatives), scientificNote: arrivalMechanismAnatomy,
    booking: {
      originLabelStory: start.nameStory, originLabelAnatomy: start.nameAnatomy, targetLabelStory: end.nameStory, targetLabelAnatomy: end.nameAnatomy,
      vehicleTier: carrier.storyNameZh, vehicleDesc: carrier.descriptionStory, driverName: carrier.driverName, driverTitle: carrier.nameZh,
      atpCost: preset?.atpCost ?? Math.round(end.tau + 4), rideBadgeColor: carrier.color,
      driverFrom: { x: start.x - 64, y: start.y + 110 }, dispatchNote: carrier.driverName + '已接单，正在赶来。', urgedNote: '师傅说，车速得听心跳和血流的！',
      arrivalMechanismStory, arrivalMechanismAnatomy, arrivalWaitNote: substance.id === 'ibuprofen' ? '到站啦，起效还要等一等。' : undefined,
    },
  };
}
