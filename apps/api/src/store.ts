import { randomInt, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, writeFile, unlink } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { PopularStatsResponse, ShareRecord, TelemetryEvent } from '@vein-taxi/contracts';

export interface TripStore {
  createShare(data: Omit<ShareRecord, 'code' | 'createdAt'>): Promise<ShareRecord>;
  getShare(code: string): Promise<ShareRecord | null>;
  recordEvents(events: TelemetryEvent[]): Promise<void>;
  getStats(): Promise<PopularStatsResponse>;
}

interface State {
  shares: Record<string, ShareRecord>;
  stats: PopularStatsResponse;
}
const defaultPath = fileURLToPath(new URL('../data/local-store.json', import.meta.url));
const pending = new Map<string, Promise<void>>();
const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const shortCode = () => Array.from({ length: 8 }, () => alphabet[randomInt(alphabet.length)]).join('');

// Single-process JSON adapter. Serialize updates per file and atomically replace on success.
export function createLocalStore(storePath = defaultPath): TripStore {
  const path = resolve(storePath);
  async function load(): Promise<State> {
    try {
      return JSON.parse(await readFile(path, 'utf8'));
    } catch (err) {
      if (!(err instanceof Error) || !('code' in err) || err.code !== 'ENOENT') throw err;
      return { shares: {}, stats: { totalTripsStarted: 0, totalTripsCompleted: 0, totalPostersExported: 0, totalSharesCreated: 0, topPresets: [] } };
    }
  }
  function update<T>(change: (state: State) => T): Promise<T> {
    const previous = pending.get(path) ?? Promise.resolve();
    const write = previous.then(async () => {
      const state = await load();
      const result = change(state);
      await mkdir(dirname(path), { recursive: true });
      const tmp = path + '.' + randomUUID() + '.tmp';
      try {
        await writeFile(tmp, JSON.stringify(state), { mode: 0o600, flag: 'wx' });
        await rename(tmp, path);
      } catch (err) {
        await unlink(tmp).catch(() => { });
        throw err;
      }
      return result;
    });
    const done = write.then(() => { }, () => { }).finally(() => {
      if (pending.get(path) === done) pending.delete(path);
    });
    pending.set(path, done);
    return write;
  }
  return {
    createShare(data) {
      return update(({ shares, stats }) => {
        let code = shortCode();
        while (Object.hasOwn(shares, code)) code = shortCode();
        const record = { ...data, code, createdAt: new Date().toISOString() };
        shares[code] = record;
        stats.totalSharesCreated++;
        return record;
      });
    },
    async getShare(code) {
      const { shares } = await load();
      return Object.hasOwn(shares, code) ? shares[code] : null;
    },
    recordEvents(events) {
      return update(({ stats }) => {
        for (const { type, presetId } of events) {
          if (type === 'trip_start') {
            stats.totalTripsStarted++;
            if (presetId) {
              const item = stats.topPresets.find(p => p.presetId === presetId);
              if (item) item.count++;
              else stats.topPresets.push({ presetId, count: 1 });
            }
          }
          if (type === 'trip_complete') stats.totalTripsCompleted++;
          if (type === 'poster_export') stats.totalPostersExported++;
          // share_create is reported again after POST /shares. Only persisted records count.
        }
        stats.topPresets.sort((a, b) => b.count - a.count || a.presetId.localeCompare(b.presetId));
      });
    },
    async getStats() { return (await load()).stats; },
  };
}
