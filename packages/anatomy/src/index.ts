import { branches } from './branches';
import type { AnatomicalNode, VesselEdge, Pt, TrafficKind, RoadKind, CirculationKind } from '@vein-taxi/contracts';

import { extendAtlas, reference } from './atlas';

export const GRAPH_VERSION = '2.0.0';
export const VCCF_VESSEL_COUNT = 1082;

// HuBMAP HRA-VCCF Vessel.csv (CC BY 4.0, see hra-vccf in catalog).
// Composite paths cite one named anchor. Generic capillaries use VesselTypeID.
// Nonvascular landmarks and finer capillary classes supplement VCCF with EBI OLS.
function ids(uberon?: string, fma?: string) {
  return { uberonId: uberon && 'UBERON:' + uberon, fmaId: fma && 'FMA:' + fma };
}
const cap = ids('0001982');
const portal = ids('0001639', '50735');
const ivc = ids('0001072', '10951');
const carotid = ids('0001536', '4058');
const temporal = ids('0001614', '49650');
const abdominal = ids('0001516', '3789');
function node(id: string, x: number, y: number, kind: AnatomicalNode['kind'],
  nameZh: string, nameEn: string, storyNameZh: string, summaryStory: string, summaryAnatomy: string,
  codes: ReturnType<typeof ids>, organId: string, side?: AnatomicalNode['side']): AnatomicalNode {
  const evidenceIds = ['hra-vccf', 'circulation'];
  if (['villi', 'temple', 'left_knee', 'lung_capillary', 'cerebral_capillary'].includes(id)) evidenceIds.push('uberon');
  if (['heart', 'lung'].includes(organId)) evidenceIds.push('heart', 'cardiac');
  if (organId === 'liver') evidenceIds.push('liver');
  if (organId === 'scalp') evidenceIds.push('scalp');
  if (organId === 'brain') evidenceIds.push('bbb');
  if (organId === 'kidney') evidenceIds.push('renal');
  return {
    id, x, y, kind, nameZh, nameEn, storyNameZh, summaryStory, summaryAnatomy, ...codes, organId, side,
    chestDetail: ['heart', 'lung'].includes(organId), evidenceIds
  };
}
export const ANATOMICAL_NODE_LIST: AnatomicalNode[] = [
  node('villi', 520, 2860, 'entry', '小肠绒毛', 'Intestinal villus', '小肠绒毛站', '乘客已过肠壁，准备上车。', '从小肠吸收入血后开始追踪。', ids('0001213'), 'intestine'),
  node('portal', 480, 2560, 'junction', '肝门静脉', 'Hepatic portal vein', '门静脉专线', '肠道来的车先开往肝脏。', '肠系膜静脉的血经肝门静脉流向肝脏。', portal, 'liver', 'right'),
  node('liver_in', 351, 2372, 'junction', '肝门静脉入肝支', 'Portal inflow', '肝脏安检入口', '入口分出很多小车道。', '肝门静脉在肝内逐级分支。', portal, 'liver', 'right'),
  node('sinusoid', 292, 2310, 'capillary_bed', '肝窦', 'Hepatic sinusoid', '肝窦安检站', '慢慢开，部分乘客会在这里被改造。', '门静脉与肝动脉来血在肝窦汇合，肝细胞可代谢部分物质。', ids('0001281', '17543'), 'liver', 'right'),
  node('hepatic_vein', 372, 2228, 'junction', '肝右静脉', 'Right hepatic vein', '出肝匝道', '还在车上的乘客继续前往心脏。', '肝窦血经中央静脉等汇入肝静脉。', ids('0011956', '14338'), 'liver', 'right'),
  node('liver_out', 441, 2140, 'junction', '肝静脉汇入口', 'Hepatocaval junction', '肝脏出口', '汇入回心主干道。', '肝静脉在此汇入下腔静脉。', ivc, 'liver', 'right'),
  node('ivc', 450, 1980, 'junction', '下腔静脉', 'Inferior vena cava', '下腔回心快线', '腹部车流向上汇入右心房。', '下腔静脉将下半身血液送入右心房。', ivc, 'trunk', 'right'),
  node('arm_iv_entry', -102, 2400, 'entry', '右前臂头静脉', 'Right cephalic vein', '右臂上车点', '直接搭上静脉回心车。', '从右前臂浅静脉进入体循环静脉。', ids('0001106', '13324'), 'arm', 'right'),
  node('right_subclavian', 200, 1300, 'junction', '右锁骨下静脉', 'Right subclavian vein', '锁骨下汇流口', '手臂来的车在锁骨下汇合。', '上肢血经腋静脉汇入锁骨下静脉。', ids('0001587', '4725'), 'arm', 'right'),
  node('svc', 425, 1480, 'junction', '上腔静脉', 'Superior vena cava', '上腔回心快线', '头颈和手臂的车流在这里汇合。', '左右头臂静脉汇成上腔静脉。', ids('0001585', '4720'), 'trunk', 'right'),
  node('right_atrium', 443, 1660, 'chamber', '右心房', 'Right atrium', '右心候车厅', '两条回心快线在这里会合。', '右心房接收上、下腔静脉回流。', ids('0002078', '7096'), 'heart', 'right'),
  node('right_ventricle', 493, 1747, 'chamber', '右心室', 'Right ventricle', '右心发车台', '下一站，肺泡换气区！', '右心室收缩，将血液经肺动脉瓣泵入肺动脉干。', ids('0002080', '7098'), 'heart', 'right'),
  node('pulmonary_trunk', 520, 1542, 'junction', '肺动脉干', 'Pulmonary trunk', '肺循环入口', '这条动脉里跑的是低氧血。', '肺动脉干分出左、右肺动脉，分别通向两肺。', ids('0002333', '8612'), 'heart'),
  node('lung_capillary', 851, 1628, 'capillary_bed', '左肺泡周围毛细血管', 'Left alveolar capillary', '肺泡换气服务区', '红细胞装上氧，血液卸下二氧化碳。', '氧由肺泡扩散入血，二氧化碳沿反方向扩散。', ids('0003526'), 'lung', 'left'),
  node('pulmonary_vein', 763, 1691, 'junction', '左肺静脉', 'Left pulmonary vein', '满氧返程线', '这条静脉送回的是富氧血。', '肺静脉将氧合血送入左心房。', ids('0002016', '66643'), 'lung', 'left'),
  node('left_atrium', 608, 1602, 'chamber', '左心房', 'Left atrium', '左心接驳厅', '换气完毕，准备进左心室。', '左心房接收肺静脉回流。', ids('0002079', '7097'), 'heart', 'left'),
  node('left_ventricle', 633, 1754, 'chamber', '左心室', 'Left ventricle', '左心弹射台', '心肌一收缩，车队就出发。', '左心室收缩推动血液进入主动脉。', ids('0002084', '7101'), 'heart', 'left'),
  node('eject', 570, 1567, 'junction', '主动脉根部', 'Aortic root', '弹射出口', '主动脉瓣打开，加速！', '收缩期血液通过主动脉瓣。', ids('0000947', '3734'), 'heart'),
  node('ascending', 566, 1452, 'junction', '升主动脉', 'Ascending aorta', '主动脉高速', '先向上，再拐弯。', '升主动脉上接主动脉弓。', ids('0001496', '3736'), 'trunk'),
  node('arch', 684, 1355, 'junction', '主动脉弓', 'Aortic arch', '全身分流立交', '同一批乘客，从这里分头走。', '弓上分支供应头颈及上肢，主干延续为降主动脉。', ids('0001508', '3768'), 'trunk', 'left'),
  node('carotid', 685, 1240, 'junction', '左颈总动脉', 'Left common carotid artery', '左颈上行线', '沿脖子向上走。', '左颈总动脉起自主动脉弓。', carotid, 'neck', 'left'),
  node('bifurcation', 592, 750, 'junction', '左颈总动脉分叉', 'Left carotid bifurcation', '颈动脉岔路口', '颈内去脑，颈外去头皮。', '颈总动脉分为颈内和颈外动脉。', carotid, 'neck', 'left'),
  node('temporal', 702, 462, 'junction', '左颞浅动脉', 'Left superficial temporal artery', '耳前沿线', '沿耳前驶向太阳穴。', '颞浅动脉是颈外动脉的终支之一。', temporal, 'scalp', 'left'),
  node('capillary', 744, 365, 'capillary_bed', '左颞区毛细血管', 'Temporal capillaries', '太阳穴微循环站', '小路变窄了，排队慢行。', '微血管为血液和周围组织提供交换界面。', cap, 'scalp', 'left'),
  node('walk', 751, 335, 'junction', '颞区毛细血管壁', 'Temporal capillary wall', '下车点', '前方步行，司机留在血管里。', '示意游离分子从血管内向组织分布。', cap, 'scalp', 'left'),
  node('temple', 752, 308, 'target', '左侧太阳穴', 'Left temporal scalp', '左侧太阳穴', '到达耳前上方的软组织。', '此处表示颞部头皮组织。', ids('0000403'), 'scalp', 'left'),
  node('head_vessels', 724, 317, 'target', '左侧头皮血管', 'Left scalp vessels', '头部血管观察区', '从车窗观察头皮血流。', '观察颞浅动脉分支内的血流。', temporal, 'scalp', 'left'),
  node('left_ica', 562, 584, 'junction', '左颈内动脉', 'Left internal carotid artery', '进颅专线', '这条岔路通往颅内。', '颈内动脉参与脑前循环供血。', ids('0001532', '3947'), 'brain', 'left'),
  node('cerebral_artery', 625, 350, 'junction', '左大脑中动脉', 'Left middle cerebral artery', '脑供血支线', '沿大脑表面的分支前进。', '大脑中动脉为颈内动脉的终支之一。', ids('0001627', '50079'), 'brain', 'left'),
  node('cerebral_capillary', 608, 285, 'capillary_bed', '脑毛细血管', 'Brain capillary', '血脑屏障站', '到达脑内血管，出站还要过关。', '脑微血管内皮的紧密连接参与构成血脑屏障。', ids('8480001'), 'brain', 'left'),
  node('descending_aorta', 718, 1650, 'junction', '降主动脉', 'Descending aorta', '主动脉下行线', '沿胸腔一路向下。', '主动脉弓延续为降主动脉。', ids('0001514', '3784'), 'trunk'),
  node('abdominal_aorta', 633, 2490, 'junction', '腹主动脉', 'Abdominal aorta', '腹部枢纽', '肾脏方向请提前变道。', '主动脉穿过膈后进入腹腔，分支供应腹部器官。', abdominal, 'trunk'),
  node('right_renal_artery', 412, 2520, 'junction', '右肾动脉', 'Right renal artery', '右肾直达线', '向人体右侧转弯。', '右肾动脉自腹主动脉发出，向右肾供血。', ids('0001185', '14752'), 'kidney', 'right'),
  node('right_kidney', 228, 2560, 'capillary_bed', '右肾小球毛细血管', 'Right glomerular capillary', '右肾滤过站', '水和小分子能过筛，红细胞继续留在车道里。', '正常肾小球滤过屏障阻留血细胞，血液经出球小动脉流出。', ids('0004212', '274259'), 'kidney', 'right'),
  node('aortic_bifurcation', 620, 3150, 'junction', '腹主动脉分叉', 'Aortic bifurcation', '双腿分流口', '左腿请走左髂总动脉。', '腹主动脉分为左右髂总动脉。', abdominal, 'trunk'),
  node('left_femoral', 718, 3500, 'junction', '左股动脉', 'Left femoral artery', '大腿快线', '从腹股沟驶向膝盖。', '髂外动脉经腹股沟韧带深面延续为股动脉。', ids(undefined, '0323778'), 'leg', 'left'),
  node('left_popliteal', 750, 4060, 'junction', '左腘动脉', 'Left popliteal artery', '膝后转盘', '膝盖后方换乘小路。', '股动脉穿收肌腱裂孔后延续为腘动脉。', ids('0002250', '77155'), 'leg', 'left'),
  node('left_knee_capillary', 758, 4050, 'capillary_bed', '左膝滑膜毛细血管', 'Left synovial capillaries', '左膝微循环站', '这里紧挨着关节内衬。', '膝周动脉分支为滑膜微血管供血。', cap, 'knee', 'left'),
  node('left_knee', 774, 4030, 'target', '左膝关节滑膜', 'Left knee synovium', '左膝滑膜站', '抵达关节囊内侧的滑膜。', '滑膜富含微血管，参与关节液的形成。', ids('0002018'), 'knee', 'left'),
];
export const CATALOG_ORGANS = extendAtlas(ANATOMICAL_NODE_LIST);
export const ANATOMICAL_NODES: Record<string, AnatomicalNode> = Object.fromEntries(ANATOMICAL_NODE_LIST.map(n => [n.id, n]));
const xy = (n: AnatomicalNode): Pt => [n.x, n.y];

// Length and velocity are illustrative gameplay weights, independent of drawing scale.
const anchorNames: Record<string,string> = {
    liver_in: 'hepatic portal vein', eject: 'aorta', bifurcation: 'left common carotid artery',
    head_vessels: 'superficial temporal artery', aortic_bifurcation: 'abdominal aorta',
    left_femoral: 'superficial femoral artery',
  };
function edge(from: string, to: string, kind: RoadKind, circulation: CirculationKind, oxygenated: boolean,
  length: number, speed: number, traffic: TrafficKind = 'smooth', via: Pt[] = [],
  anchor: string | [string, string, ReturnType<typeof ids>] = to): VesselEdge {
  const a = ANATOMICAL_NODES[from], b = ANATOMICAL_NODES[to];
  const ref = typeof anchor === 'string' ? ANATOMICAL_NODES[anchor] :
    { nameZh: anchor[0], nameEn: anchor[1], ...anchor[2] };
  const vessel = reference(typeof anchor === 'string' ? anchorNames[anchor] ?? ref.nameEn : ref.nameEn);
  return {
    vccfVesselName: vessel?.vccfVesselName,
    diameterMm: vessel?.diameterMm ?? (kind === 'capillary' || kind === 'tissue' ? 0.008 :
      typeof anchor === 'string' ? ANATOMICAL_NODES[anchor].diameterMm : 3),
    id: from + '__' + to, from, to, kind, circulation, oxygenated, traffic,
    nameZh: ref.nameZh, nameEn: ref.nameEn, storyNameZh: b.storyNameZh, major: kind !== 'capillary' && kind !== 'tissue',
    pts: [xy(a), ...via, xy(b)], physiologicalLengthCm: length, nominalSpeedCmps: speed,
    allowedCarriers: kind === 'tissue' ? ['free_plasma'] : ['albumin', 'free_plasma', 'erythrocyte'],
    uberonId: vessel ? vessel.uberonId : ref.uberonId, fmaId: vessel ? vessel.fmaId : ref.fmaId, evidenceIds: [...new Set([...a.evidenceIds, ...b.evidenceIds])], reviewStatus: 'draft'
  };
}
export const VESSEL_EDGES: VesselEdge[] = [
  edge('villi', 'portal', 'vein', 'portal', false, 14, 6, 'slow', [[522, 2730]], ['肠系膜上静脉', 'Superior mesenteric vein', ids('0001138', '14332')]),
  edge('portal', 'liver_in', 'vein', 'portal', false, 9, 8, 'smooth', [[415, 2443]]),
  edge('liver_in', 'sinusoid', 'capillary', 'portal', false, 1, 0.6, 'jam'),
  edge('sinusoid', 'hepatic_vein', 'capillary', 'portal', false, 0.3, 0.04, 'severe', [[319, 2254]], 'sinusoid'),
  edge('hepatic_vein', 'liver_out', 'vein', 'systemic', false, 5, 8, 'jam', [], 'hepatic_vein'),
  edge('liver_out', 'ivc', 'vein', 'systemic', false, 7, 14),
  edge('ivc', 'right_atrium', 'vein', 'systemic', false, 10, 16, 'smooth', [[440, 1800]], 'ivc'),
  edge('svc', 'right_atrium', 'vein', 'systemic', false, 7, 15, 'smooth', [], 'svc'),
  edge('right_atrium', 'right_ventricle', 'heart', 'pulmonary', false, 5, 6),
  edge('right_ventricle', 'pulmonary_trunk', 'artery', 'pulmonary', false, 6, 9, 'smooth', [[522, 1647]]),
  edge('pulmonary_trunk', 'lung_capillary', 'artery', 'pulmonary', false, 12, 9, 'smooth', [[637, 1510], [764, 1538], [826, 1582]], ['左肺动脉', 'Left pulmonary artery', ids('0001652', '50873')]),
  edge('lung_capillary', 'pulmonary_vein', 'vein', 'pulmonary', true, 6, 4, 'slow', [[825, 1677]]),
  edge('pulmonary_vein', 'left_atrium', 'vein', 'pulmonary', true, 8, 6, 'smooth', [[699, 1641]], 'pulmonary_vein'),
  edge('left_atrium', 'left_ventricle', 'heart', 'pulmonary', true, 5, 6),
  edge('left_ventricle', 'eject', 'heart', 'systemic', true, 3, 24, 'smooth', [[584, 1685]]),
  edge('eject', 'ascending', 'artery', 'systemic', true, 4, 45),
  edge('ascending', 'arch', 'artery', 'systemic', true, 5, 32, 'smooth', [[610, 1380]]),
  edge('arch', 'carotid', 'artery', 'systemic', true, 6, 26),
  edge('carotid', 'bifurcation', 'artery', 'systemic', true, 12, 22, 'smooth', [[642, 1036], [609, 884]]),
  edge('bifurcation', 'temporal', 'artery', 'systemic', true, 9, 14, 'work', [[596, 669], [629, 558]], ['左颈外动脉', 'Left external carotid artery', ids('0001070', '10635')]),
  edge('temporal', 'capillary', 'artery', 'systemic', true, 4, 2, 'smooth', [[732, 410]], 'temporal'),
  edge('capillary', 'walk', 'capillary', 'microcirculation', true, 0.08, 0.05, 'slow'),
  edge('walk', 'temple', 'tissue', 'microcirculation', true, 0.02, 0.003, 'walk'),
  edge('temporal', 'head_vessels', 'artery', 'systemic', true, 6, 4, 'smooth', [[725, 420]]),
  edge('bifurcation', 'left_ica', 'artery', 'systemic', true, 7, 20, 'smooth', [[563, 669]]),
  edge('left_ica', 'cerebral_artery', 'artery', 'systemic', true, 9, 15, 'smooth', [[584, 471]]),
  edge('cerebral_artery', 'cerebral_capillary', 'capillary', 'microcirculation', true, 1, 0.5, 'slow'),
  edge('arch', 'descending_aorta', 'artery', 'systemic', true, 12, 30, 'smooth', [[732, 1387], [738, 1480]]),
  edge('descending_aorta', 'abdominal_aorta', 'artery', 'systemic', true, 22, 24, 'smooth', [[668, 2070]]),
  edge('abdominal_aorta', 'right_renal_artery', 'artery', 'systemic', true, 6, 18),
  edge('right_renal_artery', 'right_kidney', 'capillary', 'microcirculation', true, 4, 2, 'slow'),
  edge('abdominal_aorta', 'aortic_bifurcation', 'artery', 'systemic', true, 15, 15, 'smooth', [[620, 2890]]),
  edge('left_femoral', 'left_popliteal', 'artery', 'systemic', true, 31, 12, 'smooth', [[734, 3800]], 'left_femoral'),
  edge('left_popliteal', 'left_knee_capillary', 'capillary', 'microcirculation', true, 2, 1, 'slow', [], ['膝中动脉', 'Middle genicular artery', ids(undefined, '22536')]),
  edge('left_knee_capillary', 'left_knee', 'tissue', 'microcirculation', true, 0.02, 0.003, 'walk'),
];
VESSEL_EDGES.push(...branches(ANATOMICAL_NODES, edge));
export const VESSEL_EDGE_MAP: Record<string, VesselEdge> = Object.fromEntries(VESSEL_EDGES.map(e => [e.id, e]));
export const outgoingEdges = (id: string) => VESSEL_EDGES.filter(e => e.from === id);
export const incomingEdges = (id: string) => VESSEL_EDGES.filter(e => e.to === id);
export const edgeBetween = (from: string, to: string) => outgoingEdges(from).find(e => e.to === to);
