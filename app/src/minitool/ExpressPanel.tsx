import { useState } from 'react';
import type { ResolvedTrip, SpecialPassenger } from '@vein-taxi/contracts';
import { lines, roads } from './express';

type MicroPassenger = SpecialPassenger | 'oxygen';

export function Rider({id, size=32}:{id:SpecialPassenger; size?:number}) {
  const color = lines[id].color;
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 40 40">
    <circle cx="20" cy="20" r="18" fill={color} stroke="white" strokeWidth="2"/>
    {id==='igg' ? <path d="M11 11L20 21L29 11M20 21V31" fill="none" stroke="white" strokeWidth="4" strokeLinecap="round"/> :
      id==='neutrophil' ? <path fill="#dbf9fa" d="M19 16a6 6 0 1 1-5-6q6 0 5 6l2 3a6 6 0 1 1 6 3l-4 3a6 6 0 1 1-7-4Z"/> :
      id==='virus_model' ? <g stroke="white" strokeWidth="2">{Array.from({length:10},(_,i)=><path key={i} d="M20 6v6m-2-6h4" transform={'rotate('+i*36+' 20 20)'}/>)}<circle cx="20" cy="20" r="9" fill="none"/></g> :
      <text x="20" y="25" fill="white" fontSize="14" fontWeight="bold" textAnchor="middle">{id==='lymphocyte'?'T':id==='urea'?'尿':'胰'}</text>}
  </svg>;
}

export function LiveRide({trip,tau}:{trip:ResolvedTrip;tau:number}) {
  const x=trip.express, incident=trip.incident;
  const segment=trip.segments.find(s=>s.tau1>tau) ?? trip.segments[trip.segments.length-1];
  const jam=incident && segment.edgeId===incident.affectedEdge;
  const label=incident?.detour ? '血栓绕行' : jam ? roads[incident.road]+'慢行' : segment.nameZh;
  return <div className="live-ride" style={{background:jam?'#85360f':'#153854'}}>
    {x && <Rider id={x.passenger} size={23}/>}
    <strong>{x?.name ?? trip.booking.driverName}{trip.poolWith?' + '+trip.poolWith:''}</strong>
    <span>{label}</span>
  </div>;
}

// Each step advances by a player decision. The diagram tracks the passenger, not the taxi.
type Scene={title:string; above:string; below:string; marker:string; steps:[string,string,string,string][]};
function scene(id:MicroPassenger): Scene {
  if(id==='oxygen')return {title:'氧气的最后一程',above:'组织液',below:'组织细胞内',marker:'O₂',steps:[
    ['血红蛋白卸氧后，谁离开血管？','氧分子','整个红细胞','氧分子离开红细胞，经过毛细血管壁，来到组织液。'],
    ['氧分子怎样进入组织细胞？','简单扩散','经 GLUT4 转运','氧分子沿氧分压梯度扩散，穿过细胞膜。']]};
  if(id==='insulin')return {title:'肌细胞的最后一程',above:'组织液',below:'肌细胞内',marker:'糖',steps:[
    ['胰岛素先去哪里？','结合膜上受体','直接钻进细胞','胰岛素在细胞外传递信号。'],
    ['哪个转运蛋白来到膜上？','GLUT4','血红蛋白','胰岛素信号促进含 GLUT4 的囊泡移向肌细胞膜。'],
    ['葡萄糖怎样入胞？','经 GLUT4 易化扩散','穿过脂双层','葡萄糖沿浓度梯度通过转运蛋白。']]};
  if(id==='neutrophil')return {title:'跟随中性粒细胞出站',above:'微静脉内',below:'炎症组织',marker:'白',steps:[
    ['接近炎症区域，先做什么？','沿内皮滚动','穿过红细胞','细胞与内皮短暂接触，减速滚动。'],
    ['怎样在血流中停住？','牢固黏附','加速漂走','牢固黏附后，细胞可沿内皮爬行。'],
    ['下一站在组织里，怎么去？','跨内皮迁移','变成抗体','白细胞穿出血管，进入组织间隙。']]};
  if(id==='urea')return {title:'肾小球过筛',above:'毛细血管',below:'肾小囊腔',marker:'尿',steps:[
    ['谁能进入原尿？','尿素','完整红细胞','尿素分子小，可以被滤过。'],
    ['滤过后一定排出去吗？','部分可重吸收','全部直接排出','肾小管还会重吸收部分尿素。']]};
  if(id==='igg')return {title:'血脑屏障前停车',above:'脑毛细血管',below:'脑组织',marker:'Y',steps:[
    ['完整血脑屏障前，IgG 怎么走？','大部分留在血管内','自由穿过屏障','完整屏障限制大分子抗体通过。']]};
  return {title:'脾脏巡检站',above:'脾脏血流',below:'脾内免疫区',marker:id==='lymphocyte'?'T':'粒',steps:[
    ['脾脏主要巡查哪里来的抗原？','血液','吸入的空气','脾脏参与对血源性抗原的免疫应答。']]};
}

export function LastMile({trip}:{trip:ResolvedTrip}) {
  const [i,advance]=useState(0),[wrong,miss]=useState(false);
  const x=trip.express, to=trip.destinationNodeId;
  const id=x?.passenger ?? (trip.substanceId==='rbc_oxygen' && /_(deltoid|index_finger|big_toe)$/.test(to) ? 'oxygen' :
    trip.substanceId==='glucose' && to.endsWith('_deltoid') ? 'insulin' : null);
  if(!id)return null;
  const data=scene(id), step=data.steps[i], done=!step;
  const current=!x || to===lines[x.passenger].to;
  const across=done && ['insulin','neutrophil','urea','oxygen'].includes(id);
  const progress=across?80:done?24:15+14*i/data.steps.length;
  const insulin=id==='insulin';
  return <section className="last-mile">
    {x && <strong>{x.name} · {trip.incident?.alert ?? '正常通行'}</strong>}
    {current && <>
      <h3>{data.title}</h3>
      <div className="micro-scene">
        <span>{data.above}</span><span>{data.below}</span>
        <div className="membrane"/>
        {insulin && <>
          <em className="receptor">受体</em>
          <b style={{top:i?'29%':'13%',left:'79%',background:lines.insulin.color}}>胰</b>
          {i>=2 && <em>GLUT4</em>}
        </>}
        <b style={{top:progress+'%',left:done&&!across?'72%':'50%',background:id==='oxygen'?'#b6404b':insulin?'#ac5914':lines[id].color}}>{data.marker}</b>
      </div>
      {i>0 && <p>{data.steps[i-1][3]}</p>}
      {!done ? <><b>{i+1}/{data.steps.length}　{step[0]}</b>
        <div className="answers">{(i%2?[1,2]:[2,1]).map(n=>
          <button key={step[n]} onClick={()=>{miss(n!==1);if(n===1)advance(i+1);}}>{step[n]}</button>)}</div>
        {wrong&&<small role="status">再试试。{step[3]}</small>}</> :
        <button className="again" onClick={()=>advance(0)}>已完成 · 再走一次</button>}
    </>}
  </section>;
}
