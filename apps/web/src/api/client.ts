import type {
  CatalogResponse,
  CreateShareRequest,
  PlanRouteRequest,
  PopularStatsResponse,
  ResolveRouteRequest,
  ResolveRouteResponse,
  ResolvedTrip,
  SearchResponse,
  ShareRecord,
  TelemetryEvent,
} from '@vein-taxi/contracts';
import {
  getCatalog as localGetCatalog,
  getPresetTrip as localGetPresetTrip,
  planPointToPointRoute as localPlanPointToPointRoute,
  resolveRoute as localResolveRoute,
  searchAnatomicalNodes as localSearchAnatomicalNodes,
} from '@vein-taxi/route-engine';

export interface ApiStatus {
  mode: 'api' | 'offline_fallback';
  label: string;
}

const LOCAL_SHARE_PREFIX = 'vein-taxi-share:';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function loadCatalog(): Promise<{ catalog: CatalogResponse; status: ApiStatus }> {
  try {
    const catalog = await fetchJson<CatalogResponse>('/v1/catalog');
    return { catalog, status: { mode: 'api', label: '后端引擎已连接' } };
  } catch {
    return {
      catalog: localGetCatalog(),
      status: { mode: 'offline_fallback', label: '本地离线内核' },
    };
  }
}

export async function loadPresetTrip(presetId: string): Promise<ResolvedTrip | null> {
  try {
    return await fetchJson<ResolvedTrip>(`/v1/presets/${encodeURIComponent(presetId)}`);
  } catch {
    return localGetPresetTrip(presetId);
  }
}

export async function resolveCustomRoute(req: ResolveRouteRequest): Promise<ResolveRouteResponse> {
  try {
    return await fetchJson<ResolveRouteResponse>('/v1/routes/resolve', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  } catch {
    return localResolveRoute(req);
  }
}

export async function planCustomPointToPointRoute(req: PlanRouteRequest): Promise<ResolveRouteResponse> {
  try {
    return await fetchJson<ResolveRouteResponse>('/v1/routes/plan', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  } catch {
    return localPlanPointToPointRoute(req);
  }
}

export async function searchAnatomicalLocations(query: string, limit = 16): Promise<SearchResponse> {
  try {
    return await fetchJson<SearchResponse>(
      `/v1/search?q=${encodeURIComponent(query)}&limit=${encodeURIComponent(String(limit))}`,
    );
  } catch {
    return localSearchAnatomicalNodes(query, limit);
  }
}

export async function createShareLink(req: CreateShareRequest): Promise<ShareRecord> {
  try {
    return await fetchJson<ShareRecord>('/v1/shares', {
      method: 'POST',
      body: JSON.stringify(req),
    });
  } catch {
    const code = Math.random().toString(36).slice(2, 10).toUpperCase();
    const record: ShareRecord = {
      code,
      createdAt: new Date().toISOString(),
      versions: { graphVersion: '2.0.0', modelVersion: '2.0.0', contentVersion: '2.0.0' },
      payload: req,
      routeId: req.presetId ?? `${req.originNodeId ?? req.substanceId}-${req.destinationNodeId ?? req.targetId ?? 'custom'}`,
      titleStory: '本地分享行程',
      titleAnatomy: '本地分享行程',
    };
    try {
      localStorage.setItem(LOCAL_SHARE_PREFIX + code, JSON.stringify(record));
    } catch {
      // ignore storage quota errors
    }
    return record;
  }
}

export async function loadShareLink(code: string): Promise<ShareRecord | null> {
  try {
    return await fetchJson<ShareRecord>(`/v1/shares/${encodeURIComponent(code)}`);
  } catch {
    try {
      const raw = localStorage.getItem(LOCAL_SHARE_PREFIX + code);
      return raw ? (JSON.parse(raw) as ShareRecord) : null;
    } catch {
      return null;
    }
  }
}

export async function reportEvent(event: Omit<TelemetryEvent, 'timestamp'>): Promise<void> {
  try {
    await fetch('/v1/events/batch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        events: [{ ...event, timestamp: new Date().toISOString() }],
      }),
    });
  } catch {
    // telemetry is strictly best-effort
  }
}

export async function loadPopularStats(): Promise<PopularStatsResponse | null> {
  try {
    return await fetchJson<PopularStatsResponse>('/v1/stats/popular');
  } catch {
    return null;
  }
}
