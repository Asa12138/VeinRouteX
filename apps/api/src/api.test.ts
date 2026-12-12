import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { buildApp } from './app';
import type { CreateShareRequest, ShareRecord, TelemetryEvent } from '@vein-taxi/contracts';

const share: CreateShareRequest = {
  presetId: 'ibu-temple-v1', substanceId: 'ibuprofen', carrierId: 'albumin', administration: 'oral',
  targetId: 'left_temple', mode: 'story', speed: 1, rating: 5, note: '阿白师傅，五星好评！',
};
let app: ReturnType<typeof buildApp>;
let dir: string, storePath: string;
beforeEach(async () => {
  dir = await mkdtemp(fileURLToPath(new URL('../data/test-', import.meta.url)));
  storePath = dir + '/local-store.json';
  app = buildApp({ storePath });
});
afterEach(async () => {
  await app.close();
  await rm(dir, { recursive: true, force: true });
});
const post = (url: string, payload: object) => app.inject({ method: 'POST', url, payload });
const get = (url: string) => app.inject({ method: 'GET', url });

describe('Fastify API', () => {
  it('responds to health checks, CORS preflight and catalog requests', async () => {
    expect((await get('/health')).json()).toMatchObject({ ok: true });
    const cors = await app.inject({ method: 'OPTIONS', url: '/v1/shares', headers: { origin: 'http://localhost:5173', 'access-control-request-method': 'POST' } });
    expect(cors.statusCode).toBe(204);
    expect(cors.headers['access-control-allow-origin']).toBe('*');
    const catalog = (await get('/v1/catalog')).json();
    expect(catalog.nodes).toHaveLength(136);
    expect(catalog.presets).toHaveLength(10);
    for (const p of catalog.presets) expect((await get('/v1/presets/' + p.id)).json()).toMatchObject({ presetId: p.id, status: 'supported' });
    expect((await get('/v1/presets/no-such-trip')).statusCode).toBe(404);
  });
  it('returns both custom routes and typed educational rejections with HTTP 200', async () => {
    const req = { substanceId: 'caffeine', administration: 'oral', targetId: 'left_knee' };
    const custom = await post('/v1/routes/resolve', req);
    expect(custom.json()).toMatchObject({ status: 'supported', carrierId: 'free_plasma' });
    expect(custom.json().presetId).toBeUndefined();
    const rejected = await post('/v1/routes/resolve', { ...req, substanceId: 'rbc_oxygen' });
    expect(rejected.statusCode).toBe(200);
    expect(rejected.json()).toMatchObject({ status: 'unsupported', code: 'CELL_CANNOT_CROSS_EPITHELIUM' });
  });
  it('strictly validates input and rejects mismatched or impossible shares', async () => {
    for (const change of [{ rating: 6 }, { speed: '2' }, { mode: 'test' }, { extra: 1 }, { presetId: 'ibu-knee-v1' }, { note: 'x'.repeat(501) }]) {
      expect((await post('/v1/shares', { ...share, ...change })).statusCode).toBe(400);
    }
    expect((await post('/v1/shares', { ...share, targetId: 'cerebral_capillary' })).statusCode).toBe(422);
    expect((await post('/v1/routes/resolve', { substanceId: 'other' })).statusCode).toBe(400);
    expect((await get('/v1/shares/short')).statusCode).toBe(400);
    expect((await get('/v1/shares/ABCDEFGH')).statusCode).toBe(404);
    expect((await get('/v1/stats/popular')).json().totalSharesCreated).toBe(0);
  });
  it('persists preset and custom shares and restores by short code after a restart', async () => {
    for (const payload of [share, { ...share, presetId: undefined, substanceId: 'caffeine', carrierId: 'free_plasma', mode: 'anatomy' }]) {
      const response = await post('/v1/shares', payload);
      expect(response.statusCode).toBe(201);
      const record: ShareRecord = response.json();
      expect(record.payload).toEqual(payload);
      expect(record.code).toMatch(/^[A-Z0-9]{8}$/);
      expect(record.versions.graphVersion).toBe('2.0.0');
      await app.close();
      app = buildApp({ storePath });
      expect((await get('/v1/shares/' + record.code.toLowerCase())).json()).toEqual(record);
    }
  });
  it('aggregates starts by popularity and counts only stored shares', async () => {
    const types: TelemetryEvent['type'][] = ['trip_start', 'trip_complete', 'poster_export', 'share_create', 'mode_switch', 'station_click', 'trip_start', 'trip_start'];
    const events = types.map((type, i) => ({ type, presetId: i === 7 ? 'rbc-renal-v1' : share.presetId, timestamp: new Date().toISOString() }));
    await post('/v1/shares', share);
    const response = await post('/v1/events/batch', { events });
    expect(response.statusCode).toBe(202);
    expect(response.json()).toEqual({ accepted: 8 });
    expect((await get('/v1/stats/popular')).json()).toEqual({
      totalTripsStarted: 3, totalTripsCompleted: 1, totalPostersExported: 1, totalSharesCreated: 1,
      topPresets: [{ presetId: share.presetId, count: 2 }, { presetId: 'rbc-renal-v1', count: 1 }],
    });
    for (const invalid of [[], [...events, { type: 'trip_start', timestamp: 'broken' }], Array(101).fill(events[0])])
      expect((await post('/v1/events/batch', { events: invalid })).statusCode).toBe(400);
    expect((await get('/v1/stats/popular')).json().totalTripsStarted).toBe(3);
  });
  it('serializes concurrent share and event writes without losing records', async () => {
    const events = [{ type: 'trip_start', timestamp: new Date().toISOString() }];
    const responses = await Promise.all(Array.from({ length: 12 }, async () => Promise.all([post('/v1/shares', share), post('/v1/events/batch', { events })])));
    expect(new Set(responses.map(([s]) => s.json().code)).size).toBe(12);
    expect((await get('/v1/stats/popular')).json()).toMatchObject({ totalTripsStarted: 12, totalSharesCreated: 12 });
    expect(Object.keys(JSON.parse(await readFile(storePath, 'utf8')).shares)).toHaveLength(12);
  });
  it('does not silently overwrite a corrupt file', async () => {
    await writeFile(storePath, '{', { flag: 'wx', mode: 0o600 });
    expect((await post('/v1/shares', share)).statusCode).toBe(500);
    expect(await readFile(storePath, 'utf8')).toBe('{');
  });
});

describe('V2 plan, search and shares', () => {
  it.each([['脚趾','left_big_toe'],['痛风','left_big_toe'],['冠脉','coronary_myocardium'],
    ['coronary','coronary_myocardium'],['胃','stomach']])('finds %s',async (q,nodeId) => {
    const result = (await get('/v1/search?q='+encodeURIComponent(q)+'&limit=1')).json();
    expect(result.results).toHaveLength(1);
    expect(result.results[0].nodeId).toBe(nodeId);
  });
  it('validates requests and returns structured planning errors',async () => {
    const req = {originNodeId:'villi',destinationNodeId:'left_eye'};
    for (const change of [{allowRoundTrip:'no'},{extra:true},{carrierId:'boat'},{mode:'invalid'}])
      expect((await post('/v1/routes/plan',{...req,...change})).statusCode).toBe(400);
    expect((await get('/v1/search?limit=-1')).statusCode).toBe(400);
    expect((await get('/v1/search')).json().results).toHaveLength(16);
    expect((await post('/v1/routes/plan',{...req,substanceId:'rbc_oxygen'})).json().code).toBe('CELL_CANNOT_CROSS_EPITHELIUM');
    expect((await post('/v1/routes/plan',{...req,originNodeId:'unknown'})).json().code).toBe('NODE_NOT_FOUND');
    expect((await post('/v1/events/batch',{events:[{type:'custom_plan',timestamp:new Date().toISOString()}]})).statusCode).toBe(202);
  });
  it('persists point-to-point and featured shares across restarts',async () => {
    const req = {originNodeId:'left_big_toe',destinationNodeId:'right_index_finger'};
    const t = (await post('/v1/routes/plan',req)).json();
    expect(t).toMatchObject({...req,routeKind:'point_to_point',status:'supported'});
    const payload = {...req,substanceId:t.substanceId,carrierId:t.carrierId,mode:'anatomy',speed:1};
    const created = await post('/v1/shares',payload);
    expect(created.statusCode).toBe(201);
    await app.close();
    app = buildApp({storePath});
    expect((await get('/v1/shares/'+created.json().code)).json()).toMatchObject({routeId:t.routeId,payload});
    expect((await post('/v1/shares',{...payload,destinationNodeId:undefined})).statusCode).toBe(400);
    expect((await post('/v1/shares',{...payload,destinationNodeId:'unknown'})).statusCode).toBe(422);
    for (const p of (await get('/v1/catalog')).json().presets) {
      const {presetId,originNodeId,destinationNodeId,substanceId,carrierId,administration,targetId} = (await get('/v1/presets/'+p.id)).json();
      const saved = await post('/v1/shares',{presetId,originNodeId,destinationNodeId,substanceId,carrierId,administration,targetId,speed:1,mode:'story'});
      expect(saved.statusCode).toBe(201);
      expect(saved.json().routeId).toBe(p.id);
    }
  });
});
