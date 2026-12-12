import type { AnatomicalNode, CirculationKind, RoadKind, VesselEdge } from '@vein-taxi/contracts';
import { reference } from './atlas';

// A named vessel anchors a composite segment. Only use the published length for a
// whole vessel, not for a waypoint inside it or a segment spanning several branches.
export function branches(nodes: Record<string, AnatomicalNode>, edge: (
  from: string, to: string, kind: RoadKind, phase: CirculationKind, oxygenated: boolean,
  length: number, speed: number, traffic: 'slow'|'smooth', via: [], anchor: string
) => VesselEdge) {
  const edges: VesselEdge[] = [];
  function link(from: string,to: string,kind: RoadKind,cm: number | null,anchor = to,phase: CirculationKind = 'systemic',
    named?: [string,string], speed = kind === 'vein' ? 10 : kind === 'capillary' ? 1 : 16) {
    const ref = reference(named?.[1] ?? nodes[anchor].nameEn);
    const length = cm ?? ref?.lengthCm;
    if (!length || (named && !ref)) throw new Error('Missing VCCF reference: '+from+' → '+to);
    const e = edge(from,to,kind,phase,phase === 'pulmonary' ? kind === 'vein' : kind !== 'vein',
      length,speed,kind === 'capillary' ? 'slow' : 'smooth',[],anchor);
    if (named && ref) {
      e.nameZh = named[0];
      e.nameEn = named[1];
      e.vccfVesselName = ref.vccfVesselName;
      e.uberonId = ref.uberonId;
      e.fmaId = ref.fmaId;
      e.diameterMm = ref.diameterMm ?? (kind === 'vein' ? 4 : 2);
    }
    edges.push(e);
  }
  const artery = (from:string,to:string,cm:number|null) => link(from,to,'artery',cm);
  const vein = (from:string,to:string,cm:number|null,anchor = to) => link(from,to,'vein',cm,anchor);
  const bed = (from:string,to:string,cm:number) => link(from,to,'capillary',cm,to,'microcirculation');
  const supply = (from:string,to:string,cm:number|null,zh:string,en:string) =>
    link(from,to,'artery',cm,to,'systemic',[zh,en],5);
  const drain = (from:string,to:string,cm:number,zh:string,en:string,portal = false) =>
    link(from,to,'vein',cm,to,portal ? 'portal' : 'systemic',[zh,en],7);

  artery('arch','brachiocephalic_trunk',null);
  artery('brachiocephalic_trunk','right_common_carotid',3);
  artery('right_common_carotid','right_carotid_bifurcation',10.6);
  artery('right_carotid_bifurcation','right_eca',5);
  artery('right_carotid_bifurcation','right_ica',7);
  artery('right_ica','right_mca',9);
  bed('right_mca','right_cerebral_capillary',1);
  supply('right_eca','right_temple',10,'右颞浅动脉','superficial temporal artery');
  for (const id of ['capillary','walk','temple','head_vessels'])
    drain(id,'left_internal_jugular',14,'颞浅静脉经下颌后静脉前支至面总静脉','superficial temporal vein');
  drain('right_temple','right_internal_jugular',14,'右颞浅静脉经面总静脉回流','superficial temporal vein');
  supply('bifurcation','jaw_teeth',12,'左颈外动脉经上颌动脉至下牙槽动脉','inferior alveolar artery');
  drain('jaw_teeth','left_internal_jugular',10,'翼静脉丛经上颌静脉回流','maxillary vein');
  supply('right_eca','sublingual_mucosa',8,'舌动脉舌下支','sublingual artery');
  vein('sublingual_mucosa','lingual_vein',4);
  vein('lingual_vein','left_internal_jugular',5,'lingual_vein');
  supply('right_eca','thyroid',6,'甲状腺上动脉','superior thyroid artery');
  vein('thyroid','thyroid_vein',4);
  vein('thyroid_vein','left_brachiocephalic_vein',7,'thyroid_vein');
  artery('left_subclavian_artery','left_vertebral_artery',16);
  artery('left_vertebral_artery','basilar_artery',9);
  supply('basilar_artery','cerebellum',5,'小脑上动脉','superior cerebellar artery');
  drain('cerebellum','left_internal_jugular',15,'小脑静脉经硬脑膜静脉窦回流','superior cerebellar vein');

  link('pulmonary_trunk','right_pulmonary_artery','artery',7,'right_pulmonary_artery','pulmonary',undefined,9);
  link('right_pulmonary_artery','right_lung_capillary','artery',6,'right_pulmonary_artery','pulmonary',undefined,9);
  link('right_lung_capillary','right_pulmonary_vein','vein',6,'right_pulmonary_vein','pulmonary',undefined,4);
  link('right_pulmonary_vein','left_atrium','vein',9,'right_pulmonary_vein','pulmonary',undefined,6);
  drain('coronary_myocardium','coronary_sinus',8,'心大静脉','great cardiac vein');
  vein('coronary_sinus','right_atrium',3,'coronary_sinus');

  artery('abdominal_aorta','celiac_trunk',null);
  supply('celiac_trunk','stomach',9,'胃左动脉','left gastric artery');
  drain('stomach','portal',9,'胃左静脉','left gastric vein',true);
  supply('celiac_trunk','spleen',null,'脾动脉','splenic artery');
  link('spleen','splenic_vein','vein',6,'splenic_vein','portal');
  link('splenic_vein','portal','vein',7,'splenic_vein','portal');
  artery('celiac_trunk','hepatic_artery',8);
  link('hepatic_artery','sinusoid','capillary',5,'sinusoid','microcirculation',undefined,2);
  supply('hepatic_artery','gallbladder',5,'胆囊动脉','cystic artery');
  drain('gallbladder','portal',5,'胆囊静脉','cystic vein',true);
  supply('celiac_trunk','pancreas',11,'胃十二指肠动脉至胰十二指肠上动脉','superior pancreaticoduodenal artery');
  drain('pancreas','splenic_vein',4,'胰静脉','pancreatic vein',true);
  artery('abdominal_aorta','sma',6);
  supply('sma','villi',16,'空肠动脉弓','jejunal arcade');
  artery('abdominal_aorta','ima',7);
  supply('ima','colon',15,'左结肠动脉','left colic artery');
  drain('colon','imv',12,'左结肠静脉','left colic vein',true);
  link('imv','splenic_vein','vein',9,'imv','portal');
  artery('abdominal_aorta','left_renal_artery',5);
  bed('left_renal_artery','left_kidney',4);
  supply('right_renal_artery','adrenal_gland',5,'肾上腺下动脉','inferior suprarenal artery');
  drain('adrenal_gland','ivc',5,'右肾上腺静脉','right suprarenal vein');
  vein('ivc_renal','ivc',13);
  artery('right_common_iliac_artery','internal_iliac_artery',5);
  supply('internal_iliac_artery','urinary_bladder',7,'膀胱上动脉','superior vesical artery');
  drain('urinary_bladder','internal_iliac_vein',7,'膀胱静脉丛','vesical plexus');
  supply('internal_iliac_artery','right_gluteus',11,'臀下动脉','inferior gluteal artery');
  drain('right_gluteus','internal_iliac_vein',11,'臀下静脉','inferior gluteal vein');
  vein('internal_iliac_vein','right_common_iliac_vein',5,'internal_iliac_vein');
  vein('ivc_bifurcation','ivc_renal',16);
  for (const s of ['right','left']) {
    const r = s === 'right', id = (suffix:string) => s+'_'+suffix;
    // Illustrate one possible direction of collateral flow through the posterior communicating artery.
    artery('basilar_artery',id('pca'),3);
    supply(id('ica'),id('pca'),3,'后交通动脉（侧支示意）','posterior communicating artery');
    bed(id('pca'),r?'right_cerebral_capillary':'cerebral_capillary',4);
    supply(id('ica'),id('eye'),7,'眼动脉至视网膜中央动脉','ophthalmic artery');
    drain(id('eye'),id('internal_jugular'),13,'视网膜中央静脉经海绵窦回流','central retinal vein');
    drain(r?'right_cerebral_capillary':'cerebral_capillary','superior_sagittal_sinus',9,'大脑上静脉','superior cerebral vein');
    drain('superior_sagittal_sinus',id('internal_jugular'),22,'横窦至乙状窦','sigmoid sinus');
    vein(id('internal_jugular'),id('brachiocephalic_vein'),15,id('internal_jugular'));
    vein(id('brachiocephalic_vein'),'svc',r?3:6,id('brachiocephalic_vein'));
    artery('eject',id('coronary_artery'),r?4:2);
    bed(id('coronary_artery'),'coronary_myocardium',r?9:8);
    vein(id('kidney'),id('renal_vein'),4);
    vein(id('renal_vein'),'ivc_renal',null,id('renal_vein'));

    const sub = r?'right_subclavian':'left_subclavian_vein';
    artery(r?'brachiocephalic_trunk':'arch',id('subclavian_artery'),9);
    artery(id('subclavian_artery'),id('axillary_artery'),10);
    supply(id('axillary_artery'),id('deltoid'),8,'旋肱后动脉','posterior humeral circumflex artery');
    drain(id('deltoid'),sub,13,'旋肱静脉经腋静脉回流','circumflex humeral vein');
    artery(id('axillary_artery'),id('brachial_artery'),10);
    artery(id('brachial_artery'),id('elbow'),12.82);
    artery(id('elbow'),id('radial_artery'),11);
    artery(id('radial_artery'),id('wrist'),13);
    artery(id('wrist'),id('palm'),6);
    supply(id('palm'),id('index_finger'),11,'示指桡侧动脉','radialis indicis artery');
    drain(id('index_finger'),r?'right_cephalic_distal':'left_cephalic_vein',r?15:26,'手背静脉网','dorsal metacarpal vein');
    vein(sub,id('brachiocephalic_vein'),9,sub);

    artery('aortic_bifurcation',id('common_iliac_artery'),5.09);
    supply(id('common_iliac_artery'),id('femoral'),12,'髂外动脉','external iliac artery');
    if (r) {
      artery('right_femoral','right_popliteal',31);
      bed('right_popliteal','right_knee',2);
    }
    artery(id('popliteal'),id('tibial_artery'),17);
    artery(id('tibial_artery'),id('ankle'),16);
    artery(id('ankle'),id('dorsalis_pedis'),7);
    bed(id('dorsalis_pedis'),id('big_toe'),9);
    drain(id('big_toe'),id('saphenous_vein'),27,'足背静脉网经足外侧缘静脉回流','lateral marginal vein');
    vein(id('saphenous_vein'),id('popliteal_vein'),19,id('saphenous_vein'));
    vein(id('knee'),id('popliteal_vein'),4);
    vein(id('popliteal_vein'),id('femoral_vein'),32);
    drain(id('femoral_vein'),id('common_iliac_vein'),13,'髂外静脉','external iliac vein');
    vein(id('common_iliac_vein'),'ivc_bifurcation',6,id('common_iliac_vein'));
  }
  vein('left_knee_capillary','left_popliteal_vein',4);
  vein('right_cephalic_distal','arm_iv_entry',11);
  vein('arm_iv_entry','right_cubital_vein',10,'arm_iv_entry');
  drain('right_cubital_vein','right_subclavian',38,'贵要静脉经腋静脉回流','basilic vein');
  drain('left_cephalic_vein','left_subclavian_vein',48,'头静脉经腋静脉回流','cephalic vein');
  return edges;
}
