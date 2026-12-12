import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Type } from '@sinclair/typebox';
import type { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import { ADMINISTRATIONS, CARRIERS, PRESET_SUMMARIES, SUBSTANCES, TARGETS, VERSIONS } from '@vein-taxi/content';
import { getCatalog, getPresetTrip, resolveRoute, planPointToPointRoute, searchAnatomicalNodes } from '@vein-taxi/route-engine';
import { createLocalStore, type TripStore } from './store';

const strict = { additionalProperties: false };
function oneOf<T extends string>(values: readonly T[]) {
  return Type.Union(values.map(v => Type.Literal(v)));
}
const mode = oneOf(['story', 'anatomy'] as const);
const carrierId = oneOf(CARRIERS.map(c => c.id));
const route = {
  substanceId: oneOf(SUBSTANCES.map(s => s.id)),
  administration: oneOf(ADMINISTRATIONS.map(a => a.id)),
  targetId: oneOf(TARGETS.map(t => t.id)),
};
const presetId = Type.Optional(oneOf(PRESET_SUMMARIES.map(p => p.id)));
const id = Type.String({ minLength: 1, maxLength: 160 });
const resolveBody = Type.Object({ ...route, carrierId: Type.Optional(carrierId), mode: Type.Optional(mode), graphVersion: Type.Optional(id) }, strict);
const endpoints = { originNodeId: id, destinationNodeId: id };
const planBody = Type.Object({
  ...endpoints, substanceId: Type.Optional(route.substanceId), carrierId: Type.Optional(carrierId),
  mode: Type.Optional(mode), allowRoundTrip: Type.Optional(Type.Boolean()), graphVersion: Type.Optional(id)
}, strict);
const searchQuery = Type.Object({
  q: Type.Optional(Type.String({maxLength:160})),
  limit: Type.Optional(Type.String({pattern:'^(?:[1-9][0-9]?|100)$'}))
}, strict);
const shareFields = {
  substanceId: route.substanceId, carrierId, presetId, mode, speed: Type.Number({ minimum: 0.25, maximum: 4 }),
  rating: Type.Optional(Type.Integer({ minimum: 1, maximum: 5 })), note: Type.Optional(Type.String({ maxLength: 500 }))
};
const shareBody = Type.Union([
  Type.Object({...shareFields,...route,originNodeId:Type.Optional(id),destinationNodeId:Type.Optional(id)},strict),
  Type.Object({...shareFields,...endpoints,administration:Type.Optional(Type.Literal('custom_node')),targetId:Type.Optional(id)},strict)
]);
const event = Type.Object({
  type: oneOf(['trip_start', 'trip_complete', 'poster_export', 'share_create', 'station_click', 'mode_switch','custom_plan'] as const),
  presetId, routeId: Type.Optional(id), stationId: Type.Optional(id), mode: Type.Optional(mode), timestamp: Type.String({ format: 'date-time' }),
}, strict);
const batchBody = Type.Object({ events: Type.Array(event, { minItems: 1, maxItems: 100 }) }, strict);

export function buildApp(options: { storePath?: string; store?: TripStore } = {}) {
  const store = options.store ?? createLocalStore(options.storePath);
  const app = Fastify({ ajv: { customOptions: { coerceTypes: false, removeAdditional: false } } }).withTypeProvider<TypeBoxTypeProvider>();
  app.register(cors);
  app.get('/health', async () => ({ ok: true, status: 'ok', versions: VERSIONS }));
  app.get('/v1/catalog', async () => getCatalog());
  app.get('/v1/presets/:id', { schema: { params: Type.Object({ id }, strict) } }, async (req, reply) =>
    getPresetTrip(req.params.id) ?? reply.code(404).send({ error: 'PRESET_NOT_FOUND' }));
  app.post('/v1/routes/resolve', { schema: { body: resolveBody } }, async req => resolveRoute(req.body));
  app.post('/v1/routes/plan', { schema: { body: planBody } }, async req => planPointToPointRoute(req.body));
  app.get('/v1/search', { schema: { querystring: searchQuery } }, async req =>
    searchAnatomicalNodes(req.query.q ?? '', Number(req.query.limit ?? 16)));
  app.post('/v1/shares', { schema: { body: shareBody } }, async (req, reply) => {
    const payload = req.body;
    if (!!payload.originNodeId !== !!payload.destinationNodeId) return reply.code(400).send({error:'INCOMPLETE_ENDPOINTS'});
    const trip = payload.administration === undefined || payload.administration === 'custom_node'
      ? payload.presetId ? getPresetTrip(payload.presetId)! : planPointToPointRoute({
          originNodeId:payload.originNodeId!,destinationNodeId:payload.destinationNodeId!,
          substanceId:payload.substanceId,carrierId:payload.carrierId
        })
      : resolveRoute({ ...payload, administration: payload.administration, targetId: TARGETS.find(t => t.id === payload.targetId)!.id });
    if (trip.status === 'unsupported') return reply.code(422).send(trip);
    if ((payload.presetId && payload.presetId !== trip.presetId) ||
        (payload.originNodeId && (payload.originNodeId !== trip.originNodeId || payload.destinationNodeId !== trip.destinationNodeId)) ||
        (payload.targetId && payload.targetId !== trip.targetId) || payload.substanceId !== trip.substanceId ||
        payload.carrierId !== trip.carrierId || (payload.administration && payload.administration !== trip.administration)) return reply.code(400).send({ error: 'PRESET_MISMATCH' });
    const { routeId, versions, titleStory, titleAnatomy } = trip;
    const record = await store.createShare({ routeId, versions, titleStory, titleAnatomy, payload });
    return reply.code(201).send(record);
  });
  app.get('/v1/shares/:code', { schema: { params: Type.Object({ code: Type.String({ pattern: '^[A-Za-z0-9]{8}$' }) }, strict) } },
    async (req, reply) => (await store.getShare(req.params.code.toUpperCase())) ?? reply.code(404).send({ error: 'SHARE_NOT_FOUND' }));
  app.post('/v1/events/batch', { schema: { body: batchBody } }, async (req, reply) => {
    await store.recordEvents(req.body.events);
    return reply.code(202).send({ accepted: req.body.events.length });
  });
  app.get('/v1/stats/popular', async () => store.getStats());
  return app;
}
