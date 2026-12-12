import type {
  CatalogResponse, CatalogCarrier, CatalogSubstance, CatalogTarget, CatalogAdministration,
  CatalogPresetSummary, CatalogEvidence, TargetRegionId, VersionStamp
} from '@vein-taxi/contracts';

export const VERSIONS: VersionStamp = { graphVersion: '2.0.0', modelVersion: '2.0.0', contentVersion: '2.0.0' };
export const DISCLAIMER = '本游戏仅供科普参考与娱乐。人体结构和血流路线经过简化，里程、流速和用时均为模拟值，不能作为诊断或用药依据。学习请查阅专业资料，健康问题请咨询医生或药师。';
export const CONTENT_PACKS: CatalogResponse['contentPacks'] = [
  { id: 'circulation_basic', nameZh: '循环基础', description: '跟着红细胞和示踪剂认识肺循环与体循环。', enabledByDefault: true },
  { id: 'pharma_special', nameZh: '分子旅行', description: '从小肠出发，看布洛芬和咖啡因如何随血流分布。', enabledByDefault: true },
];

const refs: [string, string, string, string, string][] = [
  ['hra-vccf', 'Human Reference Atlas · Vessel.csv', 'HuBMAP HRA-VCCF', 'https://github.com/hubmapconsortium/hra-vccf/blob/ccc0ec1b8a8ea97fd79e88811932bf58e38936dc/Vessel.csv', 'CC BY 4.0。选用血管、心腔和毛细血管类别编码。复合路段标注代表结构，路径与数值经简化。'],
  ['geometry','Vessel geometry and organ crosswalk','HuBMAP HRA-VCCF','https://github.com/hubmapconsortium/hra-vccf/blob/ccc0ec1b8a8ea97fd79e88811932bf58e38936dc/Geometry.csv','CC BY 4.0。口径优先取管腔测量均值的中位数，缺失时参考外径。部分完整血管取表中长度，其余路段为教学估计。器官映射参考 VesselOrganCrosswalk.csv。'],
  ['nitrates','Nitrates','NCBI Bookshelf','https://www.ncbi.nlm.nih.gov/books/NBK545149/','舌下吸收、首过效应与静脉扩张。'],
  ['willis','Neuroanatomy, Circle of Willis','NCBI Bookshelf','https://www.ncbi.nlm.nih.gov/books/NBK534861/','颈内动脉与椎基底动脉系统的交通。'],
  ['calf','Anatomy, Bony Pelvis and Lower Limb: Calf','NCBI Bookshelf','https://www.ncbi.nlm.nih.gov/books/NBK459362/','胫前动脉与小隐静脉的走行。'],
  ['uberon', 'Uber-anatomy ontology', 'EMBL-EBI OLS', 'https://www.ebi.ac.uk/ols4/ontologies/uberon', '补充绒毛、头皮、滑膜及脑和呼吸系统毛细血管的组织类别。'],
  ['heart', '19.1 Heart Anatomy', 'OpenStax Anatomy and Physiology 2e', 'https://openstax.org/books/anatomy-and-physiology-2e/pages/19-1-heart-anatomy', '心腔、瓣膜及血流方向。'],
  ['circulation', '20.5 Circulatory Pathways', 'OpenStax Anatomy and Physiology 2e', 'https://openstax.org/books/anatomy-and-physiology-2e/pages/20-5-circulatory-pathways', '肺循环、体循环、门静脉及区域血供。'],
  ['cardiac', 'Physiology, Cardiac', 'NCBI Bookshelf', 'https://www.ncbi.nlm.nih.gov/books/NBK526089/', '心脏泵血与组织灌注。'],
  ['liver', 'Blood supply and innervation of the liver', 'Kenhub', 'https://www.kenhub.com/en/library/anatomy/blood-supply-and-innervation-of-the-liver', '肝脏双重血供与肝静脉回流。'],
  ['scalp', 'Anatomy, Head and Neck, Scalp', 'NCBI Bookshelf', 'https://www.ncbi.nlm.nih.gov/books/NBK551565/', '头皮与颞浅动脉供血。'],
  ['renal', 'Urinary System Terminology · Glomerular Filtration', 'NCBI Bookshelf', 'https://www.ncbi.nlm.nih.gov/books/NBK607447/', '正常肾小球滤液中不含血细胞。'],
  ['bioavailability', 'Drug Bioavailability', 'NCBI Bookshelf', 'https://www.ncbi.nlm.nih.gov/books/NBK557852/', '口服首过代谢及静脉入路。'],
  ['ibuprofen', 'Ibuprofen', 'NCBI Bookshelf', 'https://www.ncbi.nlm.nih.gov/books/NBK542299/', '环氧合酶与前列腺素合成。'],
  ['synovial', 'Transsynovial distribution of ibuprofen in arthritic patients', 'PubMed · PMID 7471614', 'https://pubmed.ncbi.nlm.nih.gov/7471614/', '血清、滑液的游离及总布洛芬浓度与白蛋白结合。'],
  ['bbb', 'Drug delivery to the central nervous system', 'Nature Reviews Materials', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10923597/', '血脑屏障限制多种物质进入中枢。'],
  ['caffeine', 'Caffeine and Its Neuroprotective Role in Ischemic Events: A Mechanism Dependent on Adenosine Receptors', 'PubMed · PMID 33730305', 'https://pubmed.ncbi.nlm.nih.gov/33730305/', '咖啡因与中枢腺苷受体。'],
];
export const EVIDENCES: Record<string, CatalogEvidence> = Object.fromEntries(refs.map(([id, title, source, url, note]) => [id, { id, title, source, url, note }]));

export const CARRIERS: CatalogCarrier[] = [
  { id: 'albumin', nameZh: '血浆白蛋白', storyNameZh: '白蛋白专车', driverName: '阿白师傅', descriptionStory: '一路搭车，随时能下车，也能再上车。', descriptionAnatomy: '布洛芬可与白蛋白可逆结合，血浆内结合态与游离态共存。', color: '#ffcf67' },
  { id: 'erythrocyte', nameZh: '红细胞', storyNameZh: '红细胞专列', driverName: '小红师傅', descriptionStory: '去肺里装氧，去全身送氧。', descriptionAnatomy: '红细胞借助血红蛋白运输氧。', color: '#ff706b' },
  { id: 'free_plasma', nameZh: '血浆游离态', storyNameZh: '血浆顺风车', driverName: '阿流师傅', descriptionStory: '随血流一路漂，遇到岔路就分流。', descriptionAnatomy: '示意随血浆流动的游离分子。', color: '#77ccff' },
];
export const ADMINISTRATIONS: CatalogAdministration[] = [
  { id: 'oral', nameZh: '口服后吸收入血', storyNameZh: '小肠绒毛上车', originNodeId: 'villi', descriptionStory: '肠壁已过，前方先过肝脏安检。', descriptionAnatomy: '从小肠吸收后经肝门静脉入肝。' },
  { id: 'iv_arm', nameZh: '右前臂静脉入路', storyNameZh: '右臂静脉上车', originNodeId: 'arm_iv_entry', descriptionStory: '跳过肠道和首过安检，先到右心。', descriptionAnatomy: '沿上肢静脉经上腔静脉回流。' },
  { id: 'pulmonary_circuit', nameZh: '肺循环观察', storyNameZh: '右心房发车', originNodeId: 'right_atrium', descriptionStory: '穿过左肺，回到左心。', descriptionAnatomy: '从右心房观察经肺循环到达左心室的过程。' },
  { id: 'systemic_circuit', nameZh: '体循环动脉段', storyNameZh: '左心室发车', originNodeId: 'left_ventricle', descriptionStory: '从左心弹射，向全身送氧。', descriptionAnatomy: '观察左心室射血至局部血管的路径。' },
  { id:'sublingual', nameZh:'舌下含服', storyNameZh:'舌下上车', originNodeId:'sublingual_mucosa', descriptionStory:'走舌静脉，先回右心。', descriptionAnatomy:'从舌下黏膜吸收进入静脉的部分绕过肝首过。' },
  { id:'inhaled', nameZh:'肺泡吸入', storyNameZh:'右肺泡上车', originNodeId:'right_lung_capillary', descriptionStory:'从右肺搭肺静脉直达左心。', descriptionAnatomy:'从吸入物质扩散进入右肺泡周围毛细血管后开始示踪。' },
];
export const TARGETS: CatalogTarget[] = [
  { id: 'left_temple', nodeId: 'temple', nameZh: '左侧颞区', storyNameZh: '左侧太阳穴', descriptionStory: '从耳前小路去太阳穴。', descriptionAnatomy: '经颈外动脉及颞浅动脉到达颞区。' },
  { id: 'left_knee', nodeId: 'left_knee', nameZh: '左膝关节滑膜区', storyNameZh: '左膝滑膜站', descriptionStory: '顺着大腿开到膝盖。', descriptionAnatomy: '经下肢动脉到达膝关节滑膜微循环。' },
  { id: 'left_heart', nodeId: 'left_ventricle', nameZh: '左心室', storyNameZh: '左心弹射台', descriptionStory: '换气后回到左心。', descriptionAnatomy: '肺静脉血经左心房进入左心室。' },
  { id: 'right_kidney', nodeId: 'right_kidney', nameZh: '右肾小球毛细血管', storyNameZh: '右肾滤过站', descriptionStory: '到肾小球看一眼过滤网。', descriptionAnatomy: '观察右肾内的肾小球灌注。' },
  { id: 'head_vessels', nodeId: 'head_vessels', nameZh: '左侧头皮血管', storyNameZh: '头部血管观察区', descriptionStory: '沿头皮血管兜风。', descriptionAnatomy: '观察颞浅动脉分支内的血流。' },
  { id: 'cerebral_capillary', nodeId: 'cerebral_capillary', nameZh: '脑毛细血管', storyNameZh: '血脑屏障站', descriptionStory: '看看谁能通过脑内关卡。', descriptionAnatomy: '经颈内动脉进入脑微循环。' },
  { id:'coronary_myocardium', nodeId:'coronary_myocardium', nameZh:'心肌毛细血管', storyNameZh:'心脏加油站', descriptionStory:'去心脏加油站看看。', descriptionAnatomy:'由主动脉根部经冠状动脉灌注心肌。' },
  { id:'right_index_finger', nodeId:'right_index_finger', nameZh:'右手食指', storyNameZh:'右手指尖', descriptionStory:'去右手指尖看看。', descriptionAnatomy:'沿右上肢动脉到达指端。' },
  { id:'left_big_toe', nodeId:'left_big_toe', nameZh:'左足拇趾', storyNameZh:'左脚大脚趾', descriptionStory:'去左脚大脚趾看看。', descriptionAnatomy:'经左下肢动脉至足趾微循环。' },
  { id:'stomach', nodeId:'stomach', nameZh:'胃壁', storyNameZh:'胃壁站', descriptionStory:'去胃壁站看看。', descriptionAnatomy:'经腹腔干和胃左动脉供血。' },
  { id:'spleen', nodeId:'spleen', nameZh:'脾脏', storyNameZh:'脾脏站', descriptionStory:'去脾脏站看看。', descriptionAnatomy:'脾动脉将血液送入脾脏。' },
  { id:'pancreas', nodeId:'pancreas', nameZh:'胰腺', storyNameZh:'胰腺站', descriptionStory:'去胰腺站看看。', descriptionAnatomy:'经胰十二指肠动脉分支供血。' },
  { id:'left_eye', nodeId:'left_eye', nameZh:'左眼视网膜', storyNameZh:'左眼眼底', descriptionStory:'去左眼眼底看看。', descriptionAnatomy:'沿左颈内动脉、眼动脉进入视网膜循环。' },
];
const systemic: TargetRegionId[] = ['left_temple', 'left_knee', 'right_kidney', 'head_vessels'];
export const SUBSTANCES: CatalogSubstance[] = [
  { id: 'ibuprofen', nameZh: '布洛芬', storyNameZh: '布洛芬乘客', taglineStory: '哪里疼，它就知道往哪开吗？', taglineAnatomy: '观察口服吸收、血浆蛋白结合及外周组织分布。', contentPack: 'pharma_special', defaultCarrierId: 'albumin', allowedCarriers: ['albumin'], allowedAdministrations: ['oral'], allowedTargets: systemic, color: '#ffd16a', icon: 'pill' },
  { id: 'rbc_oxygen', nameZh: '红细胞与氧运输', storyNameZh: '红细胞送氧员', taglineStory: '先去肺泡装氧，再去全身送货。', taglineAnatomy: '观察肺部气体交换与体循环灌注。', contentPack: 'circulation_basic', defaultCarrierId: 'erythrocyte', allowedCarriers: ['erythrocyte'], allowedAdministrations: ['pulmonary_circuit', 'systemic_circuit'], allowedTargets: ['left_heart', ...systemic, 'cerebral_capillary'], color: '#ff746c', icon: 'rbc' },
  { id: 'iv_tracer', nameZh: '血管内示踪剂', storyNameZh: '发光追踪员', taglineStory: '手臂到头顶，为什么要绕道肺？', taglineAnatomy: '以理想血管内示踪剂观察静脉回流。', contentPack: 'circulation_basic', defaultCarrierId: 'free_plasma', allowedCarriers: ['free_plasma'], allowedAdministrations: ['iv_arm','inhaled'], allowedTargets: [...systemic,'cerebral_capillary'], color: '#60d6ff', icon: 'syringe' },
  { id: 'caffeine', nameZh: '咖啡因', storyNameZh: '咖啡因乘客', taglineStory: '去脑内和腺苷抢座。', taglineAnatomy: '观察口服分布，了解血脑屏障与腺苷受体。', contentPack: 'pharma_special', defaultCarrierId: 'free_plasma', allowedCarriers: ['free_plasma'], allowedAdministrations: ['oral'], allowedTargets: [...systemic, 'cerebral_capillary'], color: '#d8a6ff', icon: 'coffee' },
  { id:'nitroglycerin', nameZh:'硝酸甘油', storyNameZh:'硝酸甘油 · 急救舌下含服', taglineStory:'舌下上车，为什么先去右心？', taglineAnatomy:'观察舌下静脉回流及冠脉灌注。', contentPack:'pharma_special', defaultCarrierId:'free_plasma', allowedCarriers:['free_plasma'], allowedAdministrations:['sublingual'], allowedTargets:['coronary_myocardium'], color:'#ff788e', icon:'heart' },
  { id:'glucose', nameZh:'葡萄糖', storyNameZh:'葡萄糖 · 能量补给车', taglineStory:'跟着一份能量去全身。', taglineAnatomy:'观察葡萄糖吸收入血和组织灌注。', contentPack:'circulation_basic', defaultCarrierId:'free_plasma', allowedCarriers:['free_plasma'], allowedAdministrations:['oral','iv_arm'], allowedTargets:TARGETS.filter(t => t.id !== 'left_heart').map(t => t.id), color:'#ffc457', icon:'sugar' },
];
function preset(id: string, substanceId: CatalogSubstance['id'], administration: CatalogPresetSummary['administration'], targetId: TargetRegionId,
  totalCm: number, totalTauS: number, atpCost: number, badge: string, titleStory: string, titleAnatomy: string, subtitleStory: string, subtitleAnatomy: string): CatalogPresetSummary {
  const s = SUBSTANCES.find(x => x.id === substanceId)!;
  return {
    id, substanceId, carrierId: s.defaultCarrierId, contentPack: s.contentPack, administration, targetId,
    totalCm, totalTauS, atpCost, badge, titleStory, titleAnatomy, subtitleStory, subtitleAnatomy, featured: true, accentColor: s.color
  };
}
export const PRESET_SUMMARIES: CatalogPresetSummary[] = [
  preset('ibu-temple-v1', 'ibuprofen', 'oral', 'left_temple', 126, 36, 38, '经典复刻', '布洛芬打车去太阳穴', '布洛芬从小肠到左侧颞区', '阿白师傅，麻烦开到左侧太阳穴！', '经肝门静脉、肺循环和颈外动脉到达颞区。'),
  preset('ibu-knee-v1', 'ibuprofen', 'oral', 'left_knee', 178, 42, 46, '长途专车', '布洛芬南下左膝', '布洛芬向左膝滑膜分布', '同一趟车，主动脉弓这次走下行线。', '经降主动脉、髂动脉与股动脉进入膝周微循环。'),
  preset('rbc-pulmonary-v1', 'rbc_oxygen', 'pulmonary_circuit', 'left_heart', 42, 7.4, 12, '换气专列', '红细胞去肺泡装氧', '肺循环与气体交换', '去时缺氧，回来满载。', '右心室射血，经左肺氧合后回流至左心。'),
  preset('rbc-renal-v1', 'rbc_oxygen', 'systemic_circuit', 'right_kidney', 56, 8, 16, '体循环', '红细胞直达右肾', '右肾动脉与肾小球灌注', '到了滤过站，红细胞会被滤走吗？', '从左心室射血经腹主动脉进入右肾。'),
  preset('iv-arm-head-v1', 'iv_tracer', 'iv_arm', 'head_vessels', 159, 21, 30, '静脉追踪', '从手臂到头顶的绕行', '上肢静脉至头皮血管', '跳过肝脏首过安检，为什么还要绕去肺？', '经上腔静脉和肺循环，再由左心泵入头皮动脉。'),
  preset('caffeine-brain-v1', 'caffeine', 'oral', 'cerebral_capillary', 128, 31, 35, '血脑屏障', '咖啡因去脑内抢座', '咖啡因分布与脑微循环', '颈内动脉这条路，通往血脑屏障。', '由小肠经门静脉和心肺进入体循环，观察脑毛细血管。'),
  { ...preset('nitro-coronary-v2','nitroglycerin','sublingual','coronary_myocardium',92,19,19,'舌下快线','硝酸甘油从舌下到心肌','舌下吸收与冠状动脉灌注','绕过肝首过，还会经过哪里？','经颈内静脉回心、过肺，由主动脉根部转入冠脉。'), originNodeId:'sublingual_mucosa', destinationNodeId:'coronary_myocardium' },
  { ...preset('inhaled-brain-v2','iv_tracer','inhaled','cerebral_capillary',67,10,15,'肺脑快线','从右肺泡去大脑','右肺静脉至脑微循环','氧气刚上车，下一站就是左心。','从右肺泡毛细血管开始示踪氧合血，止于脑微血管。'), originNodeId:'right_lung_capillary', destinationNodeId:'cerebral_capillary' },
  { ...preset('toe-to-finger-v2','rbc_oxygen','custom_node','right_index_finger',276.63,30,54,'全身大环游','左脚大脚趾到右手食指','下肢静脉回流与上肢动脉灌注','从脚趾出发，怎样把氧送到指尖？','沿下腔静脉回心，经肺循环及头臂干到达右上肢。'), originNodeId:'left_big_toe', destinationNodeId:'right_index_finger' },
  { ...preset('temple-to-kidney-v2','iv_tracer','custom_node','right_kidney',140,16,28,'药后清道夫','从太阳穴到右肾滤过站','颞区静脉至肾小球','抵达肾脏，就一定会被排出去吗？','示踪颞部回流至肾小球灌注，区分滤过与最终排泄。'), originNodeId:'temple', destinationNodeId:'right_kidney' },
];
