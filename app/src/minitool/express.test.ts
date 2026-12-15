import { expect, it } from 'vitest';
import { createSimulationModel } from '@vein-taxi/simulation';
import { getCatalog, getPresetTrip } from '@vein-taxi/route-engine';
import { voiceCues } from '../utils/voice';
import { planTrip, fareFor, riderInfo, routeGroups, quoteTrip, randomRoad, dispatchTrip, passengers, expressTrip, roads } from './express';
import type { RoadCondition } from '@vein-taxi/contracts';

it.each(passengers)('routes %s, pool fare and incident timing', id => {
  const base = expressTrip(id,false,'clear')!;
  expect(base).toBeTruthy();
  for (const road of Object.keys(roads) as RoadCondition[]) {
    const t = expressTrip(id,true,road)!;
    expect(t.booking.atpCost).toBeLessThan(expressTrip(id,false,road)!.booking.atpCost);
    const x = t.express!;
    if (road !== 'clear') expect(x.affectedEdge, id+road).toBeTruthy();
    if (x.detour) expect(t.segments.map(s=>s.edgeId)).not.toContain(x.affectedEdge);
    else expect(t.geometry.totalTauS).toBe(base.geometry.totalTauS + x.extraSeconds);
    const sim = createSimulationModel(t.simulation,t.geometry.totalCm,t.geometry.totalTauS);
    for (const s of t.stations) expect(sim.mapUAtTau(s.tau)).toBeCloseTo(s.u,5);
    expect(t.stations.at(-1)!.tau).toBeCloseTo(t.geometry.totalTauS);
  }
});
it('finds a real detour and respects routes without one',()=>{
  expect(expressTrip('igg',false,'thrombus')!.express!.detour).toBe(true);
  expect(expressTrip('insulin',false,'thrombus')!.express!.extraSeconds).toBe(12);
});

const catalog = getCatalog();
it('draws the road only on dispatch', () => {
  expect([0,.549,.55,.7,.85,.99].map(randomRoad)).toEqual(
    ['clear','clear','inflammation','plaque','thrombus','thrombus']);
});

it.each(catalog.presets)('$id keeps quote, endpoints and station timing on dispatch', ({id}) => {
  const base=getPresetTrip(id)!;
  for(const shared of [true,false]){
    const quote=quoteTrip(base,shared);
    expect(!!quote.poolWith).toBe(shared);
    for(const road of Object.keys(roads) as RoadCondition[]){
      const ride=dispatchTrip(quote,catalog.substances,road);
      expect(ride.booking.atpCost).toBe(Math.ceil(base.booking.atpCost*(shared ? .75 : 1)));
      expect(ride.originNodeId).toBe(base.originNodeId);
      expect(ride.destinationNodeId).toBe(base.destinationNodeId);
      expect(ride.events.some(e=>e.id==='plaque')).toBe(false);
      if(road==='clear')expect(ride.incident).toBeUndefined();
      const sim=createSimulationModel(ride.simulation,ride.geometry.totalCm,ride.geometry.totalTauS);
      for(const station of ride.stations)expect(sim.mapUAtTau(station.tau)).toBeCloseTo(station.u,4);
      expect(ride.stations.at(-1)!.tau).toBe(ride.geometry.totalTauS);
    }
  }
});

it.each(passengers)('%s has a dedicated voice and prioritizes traffic at normal speed',id=>{
  const base=expressTrip(id,false,'clear')!;
  for (const road of Object.keys(roads) as RoadCondition[]) {
    const ride=dispatchTrip(quoteTrip(base,true),catalog.substances,road);
    const clips=voiceCues(ride,1,true,()=>1).map(c=>c.clip);
    const expected=road==='clear'?id:road==='plaque'?'narrowing':road==='inflammation'?'inflammation':ride.incident?.detour?'detour':'blockage';
    expect(clips).toContain(expected);
    expect(ride.booking.atpCost).toBe(Math.ceil(base.booking.atpCost*.75));
  }
});


it.each(['rbc_oxygen','neutrophil','lymphocyte'] as const)('rejects %s at the intestinal pickup without substituting another trip',substanceId=>{
  const {originNodeId,destinationNodeId}=getPresetTrip('ibu-temple-v1')!;
  expect(planTrip({originNodeId,destinationNodeId,substanceId})).toMatchObject({
    status:'unsupported',code:'CELL_CANNOT_CROSS_EPITHELIUM',
  });
});

it('keeps both endpoints for supported passenger changes and supplies a profile for each passenger',()=>{
  const originNodeId='right_atrium',destinationNodeId='right_index_finger';
  for(const substanceId of [...catalog.substances.map(s=>s.id),...passengers]){
    expect(planTrip({originNodeId,destinationNodeId,substanceId})).toMatchObject({
      status:'supported',originNodeId,destinationNodeId,substanceId,
    });
    expect(routeGroups).toContain(riderInfo[substanceId].group);
    expect(riderInfo[substanceId].intro).toBeTruthy();
  }
});

it('uses the booking fare for every featured route, with or without a companion',()=>{
  const routes=[...catalog.presets.map(p=>getPresetTrip(p.id)!),...passengers.map(id=>expressTrip(id,false,'clear')!)];
  for(const base of routes){
    for(const shared of [true,false]){
      const cost=fareFor(base.booking.atpCost,shared);
      expect(cost).toBeGreaterThan(0);
      expect(cost).toBe(quoteTrip(base,shared).booking.atpCost);
    }
  }
});
