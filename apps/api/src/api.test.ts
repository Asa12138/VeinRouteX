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
    expect(catalog.nodes).toHaveLength(39);
    expect(catalog.presets).toHaveLength(6);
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
      expect(record.versions.graphVersion).toBe('1.0.0');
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
