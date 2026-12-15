import type { PlanRouteRequest, ResolveRouteResponse, ResolvedTrip, SubstanceId, CatalogSubstance, RoadCondition, SpecialPassenger } from '@vein-taxi/contracts';
import { planExpressRoute, planPointToPointRoute } from '@vein-taxi/route-engine';

export const roads: Record<RoadCondition,string> = {
  clear:'畅通', inflammation:'局部炎症', thrombus:'血栓', plaque:'动脉粥样硬化',
};
export const lines = {
  insulin: { name:'胰岛素', type:'激素', companion:'葡萄糖', from:'pancreas', to:'left_deltoid', color:'#7c4edb',
    route:'胰腺 → 左三角肌', note:'胰岛素在肌细胞膜上与受体结合，促进 GLUT4 转运到细胞膜。' },
  neutrophil: { name:'中性粒细胞', type:'免疫巡逻', companion:'IgG', from:'right_atrium', to:'right_index_finger', color:'#16756d',
    route:'右心房 → 右手食指', note:'到达指端微循环。炎症时，中性粒细胞可在毛细血管后微静脉滚动、黏附、穿出。' },
  lymphocyte: { name:'T 细胞', type:'免疫巡逻', companion:'B 细胞', from:'left_ventricle', to:'spleen', color:'#1670c2',
    route:'左心室 → 脾脏', note:'脾脏接收血液中的抗原，也是淋巴细胞巡逻的场所。' },
  urea: { name:'尿素', type:'代谢废物', companion:'肌酐', from:'sinusoid', to:'right_kidney', color:'#9e5a09',
    route:'肝窦 → 右肾小球', note:'尿素可以进入肾小球滤液，其中一部分会被肾小管重吸收。' },
  igg: { name:'IgG 抗体', type:'免疫分子', companion:'白蛋白', from:'left_ventricle', to:'cerebral_capillary', color:'#bf406e',
    route:'左心室 → 脑毛细血管', note:'抵达脑毛细血管。完整的血脑屏障会限制大分子抗体进入脑组织。' },
  virus_model: { name:'病毒模型', type:'虚拟示踪', companion:'IgG', from:'right_atrium', to:'spleen', color:'#ac4662',
    route:'右心房 → 脾脏', note:'跟随虚拟颗粒到达脾脏，观察血液过滤。模型只演示随血流移动。' },
};
export const passengers = Object.keys(lines) as SpecialPassenger[];
const isWhiteCell = (id:SpecialPassenger) => id==='neutrophil' || id==='lymphocyte';

export function expressTrip(id: SpecialPassenger, shared: boolean, road: RoadCondition, origin?: string, destination?: string) {
  const line = lines[id];
  const from = origin ?? line.from, to = destination ?? line.to;
  if (from === 'villi' && isWhiteCell(id)) return null;
  const sub: CatalogSubstance = {
    id, nameZh:line.name, storyNameZh:line.name, taglineStory:line.type, taglineAnatomy:line.type,
    contentPack:'circulation_basic', defaultCarrierId:'free_plasma', allowedCarriers:['free_plasma'],
    allowedAdministrations:[], allowedTargets:[], color:line.color, icon:'syringe',
  };
  const plan = planExpressRoute(sub, from, to, road);
  if (!plan) return null;
  const {trip} = plan;
  const companion = shared ? line.companion : undefined;
  const note = to === line.to ? line.note : '本次只追踪血管内的移动，到站不代表进入组织。';
  const incident = applyIncident(plan, road);
  trip.poolWith = companion;
  trip.express = {passenger:id, name:line.name, companion, ...incident};
  trip.routeId += '-' + road + (shared ? '-pool' : '');
  const team = line.name + (shared ? ' + ' + companion : '');
  trip.titleStory = trip.titleAnatomy = team + ' → ' + trip.booking.targetLabelAnatomy;
  trip.scientificNote = note;
  const fare = trip.booking.atpCost;
  Object.assign(trip.booking, {
    vehicleTier:line.name + (shared ? '拼车' : '专线'), driverName:'循环向导', driverTitle:'血流示踪',
    vehicleDesc:team, dispatchNote:team + ' 已上车', rideBadgeColor:line.color,
    arrivalMechanismAnatomy:note, arrivalMechanismStory:note,
    atpCost: fareFor(fare, shared),
  });
  return trip;
}

function applyIncident(plan: NonNullable<ReturnType<typeof planExpressRoute>>, road: RoadCondition) {
  const {trip, affected, detour, delay} = plan;
  // Replace the scripted construction site with the incident drawn for this ride.
  trip.events = trip.events.filter(event => event.id !== 'plaque');
  for (const range of trip.geometry.trafficRanges) if (range.kind === 'work') range.kind = 'smooth';
  for (const segment of trip.segments) if (segment.traffic === 'work') segment.traffic = 'smooth';
  const extraSeconds = delay?.seconds ?? 0;
  const alert = road === 'clear' ? '常规路线' : !affected ? '本段无对应路况' :
    detour ? '血栓绕行 · 避开' + affected.nameZh :
    (road === 'thrombus' ? '部分阻塞' : roads[road]) + ' · ' +
    (road === 'inflammation' ? trip.stations[delay!.index + 1].nameAnatomy + '附近' : affected.nameZh) + ' +' + extraSeconds + ' 秒';
  if (delay && affected) {
    const segment = trip.segments[delay.index];
    const body = road === 'inflammation' ? '模拟局部微循环慢行。炎症时白细胞可在血管壁滚动、黏附。' :
      road === 'thrombus' ? '这条路线没有可用支路，演示部分阻塞时的拥堵。' : '斑块使管腔变窄，模拟下游通行延迟。';
    trip.events.unshift({id:'traffic',startTau:segment.tau0,endTau:segment.tau1,tone:'jam',
      titleStory:alert,titleAnatomy:alert,bodyStory:body,bodyAnatomy:body});
  }
  if (detour) trip.geometry.scatterBranches = trip.geometry.scatterBranches.filter(b => b.id !== affected?.id);
  const incident = {road, alert, affectedEdge:affected?.id, detour, extraSeconds};
  if (affected) trip.incident = incident;
  return incident;
}

const companions: Record<Exclude<SubstanceId,SpecialPassenger>,string> = {
  ibuprofen:'白蛋白', rbc_oxygen:'血小板', caffeine:'葡萄糖', iv_tracer:'白蛋白',
  nitroglycerin:'红细胞', glucose:'胰岛素',
};
export function isSpecial(id: SubstanceId): id is SpecialPassenger {
  return Object.hasOwn(lines, id);
}
export function companionFor(id: SubstanceId) {
  return isSpecial(id) ? lines[id].companion : companions[id];
}

export function fareFor(cost: number, shared: boolean) {
  return shared ? Math.ceil(cost * .75) : cost;
}

// Keep the quote immutable. A detour, replay or repeated toggle cannot change the agreed fare.
export function quoteTrip(base: ResolvedTrip, shared: boolean): ResolvedTrip {
  const poolWith = shared ? companionFor(base.substanceId) : undefined;
  if (!poolWith) return base;
  return {...base, poolWith, express:base.express && {...base.express,companion:poolWith},
    booking:{...base.booking, atpCost:fareFor(base.booking.atpCost, shared),
      vehicleTier:base.express ? base.express.name+'拼车' : base.booking.vehicleTier+' · 拼车',
      vehicleDesc:base.booking.vehicleDesc+' · 同乘'+poolWith}};
}

export function randomRoad(roll = Math.random()): RoadCondition {
  return roll < .55 ? 'clear' : roll < .70 ? 'inflammation' : roll < .85 ? 'plaque' : 'thrombus';
}

export function dispatchTrip(quote: ResolvedTrip, substances: CatalogSubstance[], road=randomRoad()): ResolvedTrip {
  const {originNodeId:from,destinationNodeId:to,express:x}=quote;
  let ride: ResolvedTrip;
  if(x) {
    ride=expressTrip(x.passenger,!!quote.poolWith,road,from,to) ?? quote;
  } else {
    const sub=substances.find(s=>s.id===quote.substanceId);
    const plan=sub && planExpressRoute(sub,from,to,road,quote);
    if(!plan)return quote;
    applyIncident(plan,road);
    ride=plan.trip;
  }
  return {...ride, booking:quote.booking, poolWith:quote.poolWith, presetId:quote.presetId,
    titleStory:quote.titleStory,titleAnatomy:quote.titleAnatomy};
}

export const featuredNames: Record<SpecialPassenger,string> = {
  insulin:'胰岛素去敲门', neutrophil:'中性粒细胞驰援指尖', lymphocyte:'T 细胞巡逻日记',
  urea:'尿素赶往滤过站', igg:'抗体能进大脑吗？', virus_model:'跟踪一颗病毒模型',
};

// All identity changes use the requested endpoints. Only an explicit preset can replace them.
export function planTrip(request: PlanRouteRequest): ResolveRouteResponse {
  const special = request.substanceId;
  if (!special || !isSpecial(special)) return planPointToPointRoute(request);
  const trip = expressTrip(special, false, 'clear', request.originNodeId, request.destinationNodeId);
  if (trip) return trip;
  const blocked = request.originNodeId === 'villi' && isWhiteCell(special);
  const message = blocked ? '小肠绒毛站模拟肠道吸收，不能从这里搭载完整的白细胞。' : '这两个站点之间没有可用的血流路径。';
  return {
    status: 'unsupported', code: blocked ? 'CELL_CANNOT_CROSS_EPITHELIUM' : 'ROUTE_NOT_PHYSIOLOGICAL',
    title: lines[special].name + '无法从这里出发', explanationStory: message, explanationAnatomy: message,
    suggestedPresetIds: [], evidenceIds: ['circulation'],
  };
}

export const routeGroups = ['循环基础', '药物', '代谢', '免疫'] as const;
type Group = typeof routeGroups[number];
export const riderInfo: Record<SubstanceId, {group: Group; intro: string}> = {
  ibuprofen: {group:'药物', intro:'布洛芬进入血液后，常搭白蛋白的车。它随血流分散到各处，镜头只跟着其中一份去太阳穴或膝关节。'},
  rbc_oxygen: {group:'循环基础', intro:'红细胞在肺里装上氧气，再随血流送到全身。到站后，氧分子可以进入组织，红细胞留在血管里继续循环。'},
  iv_tracer: {group:'循环基础', intro:'这是一枚虚拟的发光路标。跟着它走一圈，看看从手臂出发的血液为什么要先回心脏，再经过肺。'},
  caffeine: {group:'药物', intro:'咖啡因可以穿过血脑屏障，和腺苷争抢受体上的位置。试试去大脑，看看沿途经过哪些站。'},
  nitroglycerin: {group:'药物', intro:'这条路线从舌下静脉出发。跟着一份硝酸甘油回到右心，再经肺循环和左心，沿冠状动脉到达心肌。'},
  glucose: {group:'代谢', intro:'葡萄糖是细胞的能量来源之一。到达肌肉附近后，它还要借助细胞膜上的转运蛋白，才能进入肌细胞。'},
  insulin: {group:'代谢', intro:'胰岛素是胰腺发出的信号。它在肌细胞表面按响“门铃”，让更多 GLUT4 转运蛋白来到膜上，帮助葡萄糖进门。'},
  urea: {group:'代谢', intro:'肝脏把一部分含氮废物转成尿素。尿素随血液到达肾小球，可以被滤过，之后还有一部分会被重吸收。'},
  neutrophil: {group:'免疫', intro:'中性粒细胞是一种白细胞。遇到炎症信号时，它可以沿血管内壁减速、黏附，再穿出血管进入组织。'},
  lymphocyte: {group:'免疫', intro:'T 细胞是免疫系统的巡逻员。跟着它去脾脏，看看淋巴细胞在哪里接收来自血液的抗原信息。'},
  igg: {group:'免疫', intro:'IgG 是一种能识别特定抗原的抗体。它可以随血流到达脑毛细血管，但完整的血脑屏障会限制它进入脑组织。'},
  virus_model: {group:'免疫', intro:'这颗虚拟粒子用来标记血流方向。跟随它到脾脏，观察血液经过免疫巡检站的路线。'},
};
