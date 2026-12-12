import type { AnatomicalNode, BodyRegionId, CatalogOrgan } from '@vein-taxi/contracts';
import data from './vccf.json';

type Reference = { uberonId?: string; fmaId?: string; diameterMm?: number; lengthCm?: number };
const vessels: Record<string, Reference> = data;
export function reference(name: string) {
  const key = name.toLowerCase();
  const base = key.replace(/^(right|left) /, '');
  const vccfVesselName = Object.hasOwn(vessels, key) ? key : base;
  if (!Object.hasOwn(vessels, vccfVesselName)) return;
  const ref = vessels[vccfVesselName];
  return { ...ref, vccfVesselName, diameterMm: ref.diameterMm ?? vessels[base]?.diameterMm };
}

export function extendAtlas(list: AnatomicalNode[]) {
  const organs: CatalogOrgan[] = [];
  const extras: Record<string, string> = {
    liver_in: '肝内 门静脉分支', hepatic_vein: '肝静脉 肝脏回流', liver_out: '肝静脉出口 下腔静脉汇合',
    pulmonary_trunk: '肺动脉 肺循环 换气', pulmonary_vein: '左肺 氧合血 肺循环', eject: '主动脉瓣 射血',
    ascending: '升部 主动脉上行', bifurcation: '颈动脉窦 颈动脉分叉', temporal: '耳前 太阳穴 搏动',
    capillary: '左颞部 太阳穴微循环', walk: '颞区 血管壁 组织分布', descending_aorta: '胸主动脉 主动脉下行',
    abdominal_aorta: '腹部大动脉 腹腔', right_renal_artery: '右肾 肾脏供血', aortic_bifurcation: '双腿 髂动脉起点',
    left_femoral: '左腿 大腿 腹股沟', left_popliteal: '左腿 膝窝 膝后', left_knee_capillary: '膝关节 滑膜微循环',
    villi: '绒毛 口服 吃药 肠道', portal: '门脉 首过 肝门 portal', sinusoid: '肝脏 解毒 首过代谢',
    arm_iv_entry: '打点滴 输液 静脉注射 右前臂 IV', right_subclavian: '锁骨 回心',
    right_atrium: '右房 右心 RA', right_ventricle: '右室 右心 RV', left_atrium: '左房 左心 LA',
    left_ventricle: '左室 左心 心脏 LV', arch: '弓部 大动脉 分流', carotid: '颈动脉 脖子',
    svc: 'SVC 上腔', ivc: 'IVC 下腔', cerebral_capillary: '大脑 脑子 血脑屏障 BBB 咖啡因',
    lung_capillary: '左肺 呼吸 氧气 肺泡', right_kidney: '右肾 腰子 肾小球 过滤 排泄',
    temple: '左太阳穴 头痛 头疼 偏头痛 布洛芬', left_knee: '膝盖 膝疼 关节痛 左腿',
    head_vessels: '头皮 头部 头顶', left_ica: 'ICA 颈内', cerebral_artery: 'MCA 大脑中动脉',
  };
  const priority = ['coronary_myocardium','cerebral_capillary','temple','left_big_toe','right_index_finger',
    'sublingual_mucosa','stomach','right_kidney','arm_iv_entry','left_eye','sinusoid','right_lung_capillary',
    'right_gluteus','left_knee','jaw_teeth','villi','right_cubital_vein','left_ventricle','right_atrium'];
  function add(id: string, x: number, y: number, region: BodyRegionId, organId: string,
    nameZh: string, nameEn: string, diameterMm: number, aliases: string, story: string, anatomy: string,
    bed = false) {
    const side = id.startsWith('left_') ? 'left' : id.startsWith('right_') ? 'right' : undefined;
    const ref = reference(nameEn);
    const evidenceIds = ['hra-vccf','circulation'];
    if (region === 'thorax') evidenceIds.push('heart');
    if (organId === 'brain') evidenceIds.push('willis','bbb');
    if (organId === 'kidney') evidenceIds.push('renal');
    if (organId === 'leg') evidenceIds.push('calf');
    list.push({ id, x, y, region, side, organId, nameZh, nameEn, kind: bed ? 'capillary_bed' : 'junction',
      storyNameZh: nameZh + (bed ? '站' : '线'), summaryStory: story, summaryAnatomy: anatomy,
      uberonId: ref?.uberonId ?? (!ref?.fmaId && bed ? 'UBERON:0001982' : undefined), fmaId: ref?.fmaId,
      diameterMm: ref?.diameterMm ?? diameterMm, evidenceIds, chestDetail: region === 'thorax' });
    extras[id] = aliases;
  }
  add('brachiocephalic_trunk',495,1318,'thorax','trunk','头臂干','Brachiocephalic artery',11,'无名动脉 右臂 右颈','去右臂和右颈的车先走同一段。','头臂干分为右颈总动脉与右锁骨下动脉。');
  add('right_common_carotid',423,1110,'neck','neck','右颈总动脉','Right common carotid artery',6,'脖子 右颈 CCA','沿右侧颈部上行。','由头臂干分出，供应右侧头颈。');
  add('right_carotid_bifurcation',487,739,'neck','neck','右颈总动脉分叉','Right common carotid artery',6,'颈动脉窦 右颈','进颅和去脸部在这里分道。','右颈总动脉分出颈内、颈外动脉。');
  add('right_eca',456,628,'head','face','右颈外动脉','Right external carotid artery',5,'脸 ECA 颈外','去面部和头皮的车靠此分流。','颈外动脉分支供应头面部和部分颈部结构。');
  add('right_temple',328,308,'head','scalp','右侧太阳穴','Right temple',0.008,'右太阳穴 偏头痛 头疼 头皮','摸到耳前的搏动了吗？','颞浅动脉分支供应颞部头皮。',true);
  add('right_ica',518,584,'head','brain','右颈内动脉','Right internal carotid artery',5,'右颈 ICA 进颅','沿颈内动脉去脑和眼睛。','参与供应脑前循环，并发出眼动脉。');
  add('right_mca',455,350,'head','brain','右大脑中动脉','Right middle cerebral artery',3,'MCA 右脑','车流沿脑表面散开。','供应大脑半球外侧面的大部分区域。');
  add('right_cerebral_capillary',472,285,'head','brain','右脑毛细血管','Right brain capillary',0.007,'大脑 右脑 血脑屏障 BBB','到脑血管了，出站还有一道屏障。','脑微血管内皮参与形成血脑屏障。',true);
  add('superior_sagittal_sinus',540,155,'head','brain','上矢状窦','Superior sagittal sinus',8,'静脉窦 头顶 脑静脉','头顶的回流车道越来越宽。','脑上静脉的血经硬脑膜静脉窦回流至颈内静脉。');
  add('sublingual_mucosa',540,495,'head','tongue','舌下黏膜','Sublingual mucosa',0.008,'舌下含服 舌头 舌底 口腔 硝酸甘油 急救','舌下上车，沿颈部静脉回心。','舌下黏膜吸收入血的部分可绕过肝首过。',true);
  add('lingual_vein',585,608,'head','tongue','舌静脉','Lingual vein',3,'舌头 舌下 口腔','舌下的车流汇往颈部。','舌静脉可汇入颈内静脉。');
  add('jaw_teeth',625,515,'head','face','下颌牙周微循环','Mandibular teeth',0.008,'牙疼 牙痛 牙齿 下巴 下颌 口腔 面部 牙龈','开进牙根旁的小路。','上颌动脉的下牙槽动脉分支供应下颌牙。',true);
  add('left_vertebral_artery',602,862,'neck','brain','左椎动脉','Left vertebral artery',4,'后颈 椎基底动脉 VA','沿颈椎一路向上。','左右椎动脉在脑桥下缘汇成基底动脉。');
  add('basilar_artery',540,455,'head','brain','基底动脉','Basilar artery',3,'Willis 环 后循环 脑干','两侧椎动脉在这里合流。','基底动脉供应脑干和小脑，末端分出大脑后动脉。');
  add('cerebellum',540,475,'head','cerebellum','小脑','Cerebellum',0.007,'平衡 后脑 运动协调','转弯、站稳都少不了这里。','小脑参与运动协调，由椎基底动脉系统供血。',true);
  add('thyroid',540,760,'neck','thyroid','甲状腺','Thyroid gland',0.009,'甲状腺素 脖子 颈部','气管前方有一座蝴蝶形的车站。','甲状腺上、下动脉共同供血。',true);
  add('thyroid_vein',518,1000,'neck','thyroid','甲状腺下静脉','Inferior thyroid vein',3,'甲状腺 颈部 回流','从甲状腺下行回心。','甲状腺下静脉汇入头臂静脉。');
  add('coronary_myocardium',572,1782,'thorax','heart','心肌毛细血管','Myocardium',0.007,'心脏 心脏心肌 心肌 冠脉 心绞痛 心梗 救心丸 coronary 胸痛','心脏自己也需要送氧车。','冠状动脉分支灌注心肌，部分静脉血经冠状窦回心。',true);
  add('coronary_sinus',480,1658,'thorax','heart','冠状窦','Coronary sinus',10,'冠脉 心静脉 回心','心脏自用的回程入口。','冠状窦收集多数心静脉的血，开口于右心房。');
  add('right_pulmonary_artery',307,1546,'thorax','lung','右肺动脉','Right pulmonary artery',14,'右肺 换气 低氧血','带着低氧血去右肺。','肺动脉干分出的右支进入右肺。');
  add('right_lung_capillary',223,1635,'thorax','lung','右肺泡毛细血管','Right alveolar capillary',0.008,'右肺 呼吸 氧气 吸入 肺泡','隔着肺泡壁，氧气上车了。','氧由肺泡扩散入血，二氧化碳向肺泡扩散。',true);
  add('right_pulmonary_vein',359,1687,'thorax','lung','右肺静脉','Right pulmonary vein',9,'右肺 富氧血 左心','换气后直达左心房。','合并示意右肺上、下肺静脉回流。');
  function abdomen(id: string, x: number, y: number, zh: string, en: string, aliases: string, story: string, anatomy: string, mm = 0.008) {
    add(id,x,y,y >= 3100 ? 'pelvis' : 'abdomen',id,zh,en,mm,aliases,story,anatomy,mm < 0.1);
  }
  abdomen('celiac_trunk',648,2180,'腹腔干','Celiac artery','腹腔动脉 胃肝脾','上腹部的三岔口。','腹腔干通常发出胃左、脾和肝总动脉。',7);
  abdomen('stomach',735,2280,'胃','Stomach','胃疼 胃痛 肚子 吃饭 胃部 消化','胃壁里的血也要先去肝。','胃左静脉可直接汇入门静脉。');
  abdomen('spleen',895,2255,'脾脏','Spleen','脾 免疫 红细胞回收','这里会筛查老化的红细胞。','脾血流经脾静脉汇入肝门静脉。');
  abdomen('splenic_vein',720,2420,'脾静脉','Splenic vein','胰腺回流 门脉','沿胰腺后方向肝脏集合。','脾静脉与肠系膜上静脉汇合形成门静脉。',7);
  abdomen('hepatic_artery',460,2260,'肝动脉','Proper hepatic artery','肝脏 动脉供血','给肝脏送来富氧血。','肝固有动脉分支供应肝脏，胆囊动脉常来自肝右动脉。',5);
  abdomen('gallbladder',325,2445,'胆囊','Gallbladder','胆汁 胆结石 消化','肝脏下方的胆汁储存站。','胆囊静脉可汇入门静脉分支。');
  abdomen('pancreas',665,2430,'胰腺','Pancreas','胰岛 胰岛素 血糖','胰岛分泌的激素在这里入血。','部分胰静脉汇入脾静脉。');
  abdomen('sma',625,2580,'肠系膜上动脉','Superior mesenteric artery','SMA 小肠 肠道','给小肠送去富氧血。','肠系膜上动脉供应大部分小肠与部分结肠。',7);
  abdomen('ima',622,2760,'肠系膜下动脉','Inferior mesenteric artery','IMA 左结肠 肠道','转向左侧结肠。','供应降结肠、乙状结肠及直肠上部等。',3);
  abdomen('colon',705,2880,'左侧结肠','Distal colon','大肠 肠道 肚子 便秘','这里还在回收水分。','左侧结肠的静脉血可经肠系膜下静脉回流。');
  abdomen('imv',650,2640,'肠系膜下静脉','Inferior mesenteric vein','IMV 大肠 结肠回流','搭上去脾静脉的支线。','肠系膜下静脉常汇入脾静脉。',5);
  abdomen('ivc_renal',447,2560,'下腔静脉肾段','Inferior vena cava','肾静脉汇入口 IVC','两侧肾脏的回程车在这里并道。','肾静脉汇入下腔静脉，血流继续上行。',18);
  abdomen('left_renal_artery',735,2470,'左肾动脉','Left renal artery','左肾 腹部供血','从腹主动脉向左转。','左肾动脉供应左肾。',5);
  abdomen('left_kidney',842,2490,'左肾小球毛细血管','Glomerular capillary','左肾 腰子 肾小球 过滤 排泄','水和小分子过筛，血细胞留在车道里。','出球小动脉将血液送往肾小管周围的毛细血管等。');
  abdomen('adrenal_gland',242,2448,'右肾上腺','Adrenal gland','肾上腺素 紧张 激素','藏在右肾上方的激素站。','右肾上腺静脉通常直接汇入下腔静脉。');
  abdomen('internal_iliac_artery',565,3200,'右髂内动脉','Internal iliac artery','骨盆 盆腔 臀部','进盆腔的车在这里分流。','髂内动脉分支供应盆腔脏器及臀部。',6);
  abdomen('urinary_bladder',540,3245,'膀胱','Urinary bladder','尿 尿急 小便 盆腔','路过储尿站，血液沿膀胱壁走。','这里追踪膀胱壁血供，尿液另由输尿管送入膀胱。');
  abdomen('internal_iliac_vein',495,3220,'右髂内静脉','Internal iliac vein','骨盆 盆腔回流','收集盆腔回程车。','髂内静脉与髂外静脉汇合为髂总静脉。',9);
  abdomen('right_gluteus',225,3160,'右臀大肌','Right gluteus maximus','屁股 臀大肌 打针 肌注 臀部 IM','从臀肌的小血管出发。','臀肌微循环经臀静脉和髂内静脉回流。');
  abdomen('ivc_bifurcation',465,3150,'髂总静脉汇合处','Inferior vena cava','下腔静脉 双腿回流 IVC','双腿的车流在腰部并线。','左右髂总静脉合成下腔静脉。',18);

  for (const side of ['right', 'left'] as const) {
    const right = side === 'right', label = right ? '右' : '左';
    function pair(id: string, x: number, y: number, region: BodyRegionId, organ: string, zh: string, en: string,
      mm: number, aliases: string, story: string, anatomy: string, leftX = 1080-x, leftY = y) {
      add(side+'_'+id,right ? x : leftX,right ? y : leftY,region,organ,label+zh,side+' '+en,mm,aliases+' '+label+aliases.split(' ')[0],story,anatomy,mm < 0.1);
    }
    pair('pca',490,386,'head','brain','大脑后动脉','posterior cerebral artery',2.4,'后循环 枕叶 PCA Willis 后交通动脉','沿脑底向枕叶送氧。','大脑后动脉通常起自基底动脉，借后交通动脉连接颈内动脉系统。');
    pair('eye',445,295,'head','eye','眼视网膜','eye',0.007,'眼睛 视网膜 近视 眼疲劳 眼球 retina','沿眼动脉把氧送到眼底。','视网膜中央动脉供应视网膜内层。');
    pair('internal_jugular',446,734,'neck','neck','颈内静脉','internal jugular vein',13,'颈静脉 脖子 IJV','从颅底下行，接上回心路。','颈内静脉与锁骨下静脉汇合为头臂静脉。',631,751);
    pair('brachiocephalic_vein',384,1240,'thorax','trunk','头臂静脉','brachiocephalic vein',12,'头臂 无名静脉','头颈和上肢的回程车汇合了。','左右头臂静脉汇成上腔静脉。',520,1448);
    pair('coronary_artery',521,1650,'thorax','heart','冠状动脉','coronary artery',3,'冠脉 心脏 心绞痛 coronary','刚出主动脉就拐向心脏。','冠状动脉开口于主动脉根部，供应心肌。',595,1660);
    pair('renal_vein',338,2562,'abdomen','kidney','肾静脉','renal vein',10,'肾脏 腰子 回流','肾脏的回程车驶入下腔静脉。','肾内静脉逐级汇合为肾静脉。',680,2531);
    pair('common_iliac_artery',524,3220,'pelvis','pelvis','髂总动脉','common iliac artery',10,'髂动脉 骨盆 腿','去盆腔和腿部的车在这里分开。','髂总动脉分出髂内和髂外动脉。',685,3280);
    pair('common_iliac_vein',470,3260,'pelvis','pelvis','髂总静脉','common iliac vein',13,'髂静脉 骨盆回流','向下腔静脉集合。','收集下肢及盆腔静脉血。');
    function limb(id: string,x: number,y: number,zh: string,en: string,mm: number,aliases: string,story: string,anatomy: string) {
      const arm = y < 3300;
      pair(id,x,y,arm?'upper_limb':'lower_limb',arm?'arm':'leg',zh,en,mm,aliases,story,anatomy);
    }
    pair('subclavian_artery',255,1355,'upper_limb','arm','锁骨下动脉','subclavian artery',9,'锁骨 上肢 手臂','沿锁骨下方向肩膀开。','锁骨下动脉在第一肋外缘移行为腋动脉。',808,1360);
    limb('deltoid',82,1080,'三角肌','deltoid',0.008,'肩膀 肩部 胳膊 打针 肌注 疫苗','上臂外侧的肌肉站。','旋肱后动脉等供应三角肌。');
    limb('axillary_artery',60,1500,'腋动脉','axillary artery',7,'腋窝 胳膊 腋下','从腋下绕入上臂。','腋动脉在大圆肌下缘移行为肱动脉。');
    limb('brachial_artery',25,1800,'肱动脉','brachial artery',5,'上臂 胳膊 血压','量血压时常听这里的声音。','肱动脉沿上臂内侧下行。');
    limb('elbow',-30,2120,'肘部动脉分叉','brachial artery',4,'手肘 肘窝 胳膊肘','往拇指这侧走。','肱动脉在肘窝附近分为桡、尺动脉。');
    limb('radial_artery',-74,2450,'桡动脉','radial artery',2.5,'前臂 脉搏 把脉','从前臂向手腕开。','桡动脉沿前臂桡侧走行。');
    limb('wrist',-118,2960,'腕部桡动脉','radial artery',2.3,'手腕 脉搏 把脉 wrist','在手腕能摸到车流的节奏。','桡动脉在腕部位置表浅，可触及搏动。');
    limb('palm',-118,3080,'掌深弓','deep palmar arch',2,'手掌 掌心 手心 palm','掌心的弧形车道。','桡动脉主要参与构成掌深弓。');
    limb('index_finger',-136,3215,'手食指','index finger',0.008,'手指 食指 指尖 手指头 采血','一路开到指尖。','指动脉分支在指端形成微循环。');
    if (right) {
      limb('cephalic_distal',-155,2960,'腕部头静脉','cephalic vein',2,'手背 手腕 静脉','从手背汇入前臂。','头静脉起自手背静脉网桡侧。');
      limb('cubital_vein',-72,2105,'肘正中静脉','median cubital vein',4,'胳膊抽血 抽血 肘窝 打点滴 输液 采血','抽血时常见的肘窝车站。','肘正中静脉常连接头静脉与贵要静脉。');
      limb('femoral',362,3500,'股动脉','common femoral artery',9,'大腿 腿根 腹股沟','沿大腿向膝盖开。','髂外动脉在腹股沟韧带下方延续为股动脉。');
      limb('popliteal',330,4060,'腘动脉','popliteal artery',6,'膝后 膝窝','绕到膝盖后方。','腘动脉发出膝关节支。');
      limb('knee',306,4030,'膝关节滑膜','knee synovium',0.008,'膝盖 关节痛 膝疼','到达右膝关节内衬。','膝周动脉网供应关节滑膜。');
    } else {
      limb('cephalic_vein',-102,2400,'前臂头静脉','cephalic vein',3,'前臂 抽血 输液 打点滴','沿手臂外侧上行。','头静脉通常汇入腋静脉。');
      limb('subclavian_vein',200,1300,'锁骨下静脉','subclavian vein',10,'锁骨 上肢回流','手臂回程车驶向胸腔。','腋静脉延续为锁骨下静脉。');
    }
    limb('tibial_artery',318,4340,'胫前动脉','anterior tibial artery',3,'小腿 胫骨','沿小腿前侧向下。','胫前动脉在踝部延续为足背动脉。');
    limb('ankle',312,4590,'踝部动脉','anterior tibial artery',2.5,'脚踝 踝关节 脚脖子 ankle','经过脚踝前方。','胫前动脉跨过踝关节前面。');
    limb('dorsalis_pedis',302,4695,'足背动脉','dorsalis pedis artery',2,'脚背 足部 脉搏','脚背也能摸到脉搏。','足背动脉分支供应足背与足趾。');
    limb('big_toe',336,4745,'脚大脚趾','big toe',0.008,'脚 脚趾 大脚趾 足趾 痛风 脚丫 大拇趾 hallux','开到离心脏很远的趾尖。','足趾微循环经趾静脉汇入足部静脉网。');
    limb('saphenous_vein',372,4340,'小隐静脉','small saphenous vein',3,'小腿 静脉曲张 隐静脉','靠小腿肌肉帮忙向上走。','小隐静脉沿小腿后方上行，通常汇入腘静脉。');
    limb('popliteal_vein',388,4060,'腘静脉','popliteal vein',7,'膝窝 膝后 腿部回流','膝盖后方汇入深静脉。','腘静脉向上延续为股静脉。');
    limb('femoral_vein',425,3500,'股静脉','femoral vein',11,'大腿 腿根 回流','沿大腿回到骨盆。','股静脉在腹股沟韧带深面延续为髂外静脉。');
  }

  const fallbackMm: Record<string, number> = {
      right_subclavian:10, left_femoral:9, left_popliteal:6, eject:26, pulmonary_vein:9, liver_in:8,
      liver_out:17, bifurcation:6.4, aortic_bifurcation:17.5, cerebral_artery:3,
    };
  for (const n of list) {
    n.region ??= n.organId === 'arm' ? 'upper_limb' : n.y >= 3400 ? 'lower_limb' :
      n.y <= 600 ? 'head' : n.y <= 1250 ? 'neck' : n.y < 2100 ? 'thorax' : n.y >= 3100 ? 'pelvis' : 'abdomen';
    n.searchable = true;
    const rank = priority.indexOf(n.id);
    n.popularity = rank >= 0 ? 100-rank : n.kind === 'capillary_bed' ? 65 : n.kind === 'chamber' ? 60 : 30;
    n.aliases = [...new Set([n.nameZh,n.nameEn,n.id.split('_').join(' '),...(extras[n.id]?.split(' ') ?? [])])];
    const ref = reference(n.nameEn);
    n.diameterMm ??= ref?.diameterMm ?? fallbackMm[n.id] ?? (n.kind === 'chamber' ? 40 :
      n.kind === 'capillary_bed' || ['villi','walk','left_knee','temple','capillary'].includes(n.id) ? 0.008 :
      n.organId === 'trunk' || n.id === 'eject' ? 18 : n.organId === 'scalp' ? 1.8 : 4);
  }

  // Organ codes refer to the whole structure, independently of its clickable vascular landmark.
  function organ(id: string, primaryNodeId: string, nameZh: string, nameEn: string, uberon: string, fma: string, color: string, fact: string) {
    const n = list.find(x => x.id === primaryNodeId)!;
    n.organId = id;
    const { x,y,storyNameZh,summaryStory,summaryAnatomy } = n;
    organs.push({id,primaryNodeId,nameZh,nameEn,storyNameZh,x,y,color,region:n.region!,
      uberonId:'UBERON:'+uberon, fmaId:'FMA:'+fma, summaryStory,summaryAnatomy,fact,
      aliases:[nameZh,nameEn,...n.aliases!], evidenceIds:[...new Set([...n.evidenceIds,'uberon'])]});
  }
  organ('brain','cerebral_capillary','大脑','Brain','0000955','50801','#bd9cf4','脑内血管与脑组织之间有选择性屏障。');
  organ('cerebellum','cerebellum','小脑','Cerebellum','0002037','67944','#9880de','小脑的血液主要来自后循环。');
  organ('scalp','temple','头皮','Scalp','0000403','46494','#f99980','摸到太阳穴跳动，常来自颞浅动脉。');
  organ('sublingual','sublingual_mucosa','舌','Tongue','0001723','54640','#fc8c97','舌下吸收和吞咽入胃的回流路径不同。');
  organ('thyroid','thyroid','甲状腺','Thyroid gland','0002046','9603','#e8ac60','甲状腺有多条动脉供血。');
  organ('heart','coronary_myocardium','心脏','Heart','0000948','7088','#f26868','冠状动脉从主动脉根部发出。');
  organ('liver','sinusoid','肝脏','Liver','0002107','7197','#cd7958','肝脏同时接受门静脉和肝动脉供血。');
  organ('stomach','stomach','胃','Stomach','0000945','7148','#ef9d90','胃静脉血主要流向门静脉系统。');
  organ('spleen','spleen','脾脏','Spleen','0002106','7196','#ba6b9b','脾参与清除老化红细胞。');
  organ('pancreas','pancreas','胰腺','Pancreas','0001264','7198','#ecbd67','胰岛素随门静脉血到达肝脏。');
  organ('gallbladder','gallbladder','胆囊','Gallbladder','0002110','7202','#80b875','胆汁来自肝脏，胆囊负责储存和浓缩。');
  organ('intestine','villi','小肠','Small intestine','0002108','7200','#edb090','绒毛内既有毛细血管，也有淋巴管。');
  organ('colon','colon','大肠','Large intestine','0000059','7201','#cf8471','左右结肠的供血来源有所不同。');
  organ('adrenal','adrenal_gland','右肾上腺','Right adrenal gland','0002369','9604','#ffc675','左右肾上腺的静脉回流并不对称。');
  organ('bladder','urinary_bladder','膀胱','Urinary bladder','0001255','15900','#e8b757','尿液从输尿管进入膀胱。');
  for (const s of ['left','right']) {
    const z = s === 'left' ? '左' : '右';
    organ(s+'_eye',s+'_eye',z+'眼',s+' eye','0000970','54448','#68c7df','眼动脉是颈内动脉的分支。');
    organ(s+'_kidney',s+'_kidney',z+'肾',s+' kidney','0002113','7203','#db7772','肾小球的入口和出口都是小动脉。');
    organ(s+'_lung',s === 'left'?'lung_capillary':'right_lung_capillary',z+'肺',s+' lung','0002048','7195','#79bfe6','肺静脉运送氧合后的血液。');
    organ(s+'_hand',s+'_palm',z+'手',s+' hand','0002398','9712','#f2ab89','掌动脉弓连接桡动脉和尺动脉的分支。');
    organ(s+'_foot',s+'_dorsalis_pedis',z+'足',s+' foot','0002387','9664','#db9584','足背动脉是胫前动脉的延续。');
  }
  return organs;
}
