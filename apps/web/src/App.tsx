import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnatomicalNode,
  CatalogResponse,
  DisplayMode,
  PopularStatsResponse,
  ResolvedTrip,
  SubstanceId,
  TripStation,
  UnsupportedRouteResponse,
} from '@vein-taxi/contracts';
import { createRouteGeometry } from '@vein-taxi/geometry';
import { createSimulationModel } from '@vein-taxi/simulation';
import {
  type ApiStatus,
  createShareLink,
  loadCatalog,
  loadPopularStats,
  loadPresetTrip,
  loadShareLink,
  planCustomPointToPointRoute,
  reportEvent,
  resolveCustomRoute,
} from './api/client';
import { ArrivalModal } from './components/ArrivalModal';
import { BookingPanel } from './components/BookingPanel';
import { InspectorSheet } from './components/InspectorSheet';
import { NavigationOverlay } from './components/NavigationOverlay';
import {
  type AppPhase,
  DEFAULT_MAP_LAYERS,
  type MapLayers,
  VascularMapView,
} from './components/VascularMapView';
import {
  type CameraState,
  clamp,
  getFollowCamera,
  getOverviewCamera,
  lerp,
  lerpAngleDeg,
} from './utils/camera';
import { sfx } from './utils/sound';

const SPEED_OPTIONS = [0.25, 0.5, 1, 2, 4];

export const App: React.FC = () => {
  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 800,
  });

  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [apiStatus, setApiStatus] = useState<ApiStatus>({ mode: 'api', label: '连接中…' });
  const [stats, setStats] = useState<PopularStatsResponse | null>(null);
  const [trip, setTrip] = useState<ResolvedTrip | null>(null);
  const [unsupportedError, setUnsupportedError] = useState<UnsupportedRouteResponse | null>(null);

  const [phase, setPhase] = useState<AppPhase>('booking');
  const [mode, setMode] = useState<DisplayMode>('story');
  const [presentationMode, setPresentationMode] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [showScatter, setShowScatter] = useState(true);
  const [followCamera, setFollowCamera] = useState(true);
  const [layers, setLayers] = useState<MapLayers>(DEFAULT_MAP_LAYERS);
  const [pickMode, setPickMode] = useState<'origin' | 'destination' | null>(null);

  const [clockSec, setClockSec] = useState(0);
  const [tau, setTau] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2); // 1x
  const [dispatchProgress, setDispatchProgress] = useState(0);
  const [urged, setUrged] = useState(false);

  const [selectedOrganId, setSelectedOrganId] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<AnatomicalNode | null>(null);
  const [selectedStation, setSelectedStation] = useState<TripStation | null>(null);
  const [showArrivalModal, setShowArrivalModal] = useState(false);
  const [rating, setRating] = useState(5);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [zoomBias, setZoomBias] = useState(1);

  const [cam, setCam] = useState<CameraState>(() => getOverviewCamera(viewport.w, viewport.h, true));
  const speedMultiplier = SPEED_OPTIONS[speedIdx];

  const organMap = useMemo(() => new Map((catalog?.organs ?? []).map((o) => [o.id, o])), [catalog]);

  const stateRef = useRef({
    phase,
    isPlaying,
    speedMultiplier,
    urged,
    followCamera,
    presentationMode,
    viewport,
    zoomBias,
    tau,
    dispatchProgress,
  });
  stateRef.current = {
    phase,
    isPlaying,
    speedMultiplier,
    urged,
    followCamera,
    presentationMode,
    viewport,
    zoomBias,
    tau,
    dispatchProgress,
  };

  const lastStationIdxRef = useRef<number>(-1);
  const lastHeartCueRef = useRef<number>(0);

  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    sfx.enabled = soundOn;
  }, [soundOn]);

  // Initial load: catalog + URL share/preset/custom-O/D hydration
  useEffect(() => {
    let alive = true;
    (async () => {
      const [{ catalog: cat, status }, pop] = await Promise.all([loadCatalog(), loadPopularStats()]);
      if (!alive) return;
      setCatalog(cat);
      setApiStatus(status);
      setStats(pop);

      const params = new URLSearchParams(window.location.search);
      const code = params.get('s');
      const presetParam = params.get('p');
      const fromParam = params.get('from');
      const toParam = params.get('to');
      const modeParam = params.get('mode');
      if (modeParam === 'anatomy' || modeParam === 'story') setMode(modeParam);

      if (code) {
        const rec = await loadShareLink(code);
        if (rec && alive) {
          setMode(rec.payload.mode);
          setRating(rec.payload.rating ?? 5);
          setShareCode(rec.code);
          setShareUrl(window.location.href);
          let resolved: ResolvedTrip | null = null;
          if (rec.payload.presetId) {
            resolved = await loadPresetTrip(rec.payload.presetId);
          } else if (rec.payload.originNodeId && rec.payload.destinationNodeId) {
            const res = await planCustomPointToPointRoute({
              originNodeId: rec.payload.originNodeId,
              destinationNodeId: rec.payload.destinationNodeId,
              substanceId: rec.payload.substanceId,
              carrierId: rec.payload.carrierId,
              mode: rec.payload.mode,
            });
            if (res.status === 'supported') resolved = res;
          } else if (rec.payload.administration && rec.payload.administration !== 'custom_node' && rec.payload.targetId) {
            const res = await resolveCustomRoute({
              substanceId: rec.payload.substanceId,
              carrierId: rec.payload.carrierId,
              administration: rec.payload.administration,
              targetId: rec.payload.targetId as never,
              mode: rec.payload.mode,
            });
            if (res.status === 'supported') resolved = res;
          }
          if (resolved && alive) {
            setTrip(resolved);
            return;
          }
        }
      }

      if (fromParam && toParam) {
        const planned = await planCustomPointToPointRoute({
          originNodeId: fromParam,
          destinationNodeId: toParam,
          mode: modeParam === 'anatomy' ? 'anatomy' : 'story',
        });
        if (planned.status === 'supported' && alive) {
          setTrip(planned);
          return;
        }
      }

      const defaultPresetId = presetParam || cat.presets[0]?.id || 'ibu-temple-v1';
      const loaded = await loadPresetTrip(defaultPresetId);
      if (alive && loaded) {
        setTrip(loaded);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const sim = useMemo(
    () => (trip ? createSimulationModel(trip.simulation, trip.geometry.totalCm, trip.geometry.totalTauS) : null),
    [trip],
  );
  const routeGeom = useMemo(
    () => (trip ? createRouteGeometry(trip.geometry.controlPoints, 720) : null),
    [trip],
  );

  const u = useMemo(() => (sim ? sim.mapUAtTau(tau) : 0), [sim, tau]);

  const activateTrip = useCallback((nextTrip: ResolvedTrip) => {
    setTrip(nextTrip);
    setUnsupportedError(null);
    setPhase('booking');
    setTau(0);
    setIsPlaying(false);
    setDispatchProgress(0);
    setUrged(false);
    setShowArrivalModal(false);
    setShareUrl(null);
    setShareCode(null);
    setSelectedStation(null);
    setPickMode(null);
    lastStationIdxRef.current = -1;
  }, []);

  const handleSelectPreset = useCallback(
    async (presetId: string) => {
      const loaded = await loadPresetTrip(presetId);
      if (loaded) activateTrip(loaded);
    },
    [activateTrip],
  );

  const handlePlanPointToPoint = useCallback(
    async (originNodeId: string, destinationNodeId: string, substanceId?: SubstanceId) => {
      const res = await planCustomPointToPointRoute({
        originNodeId,
        destinationNodeId,
        substanceId: substanceId ?? trip?.substanceId ?? 'iv_tracer',
        mode,
        allowRoundTrip: true,
      });
      if (res.status === 'supported') {
        activateTrip(res);
        void reportEvent({ type: 'custom_plan', routeId: res.routeId, mode });
      } else {
        setUnsupportedError(res);
      }
    },
    [activateTrip, mode, trip?.substanceId],
  );

  const handleSwapEndpoints = useCallback(() => {
    if (!trip) return;
    void handlePlanPointToPoint(trip.destinationNodeId, trip.originNodeId, trip.substanceId);
  }, [handlePlanPointToPoint, trip]);

  const handleRandomTrip = useCallback(() => {
    if (!catalog) return;
    const pool = catalog.organs.map((o) => o.primaryNodeId);
    const extra = ['left_big_toe', 'right_big_toe', 'right_index_finger', 'left_index_finger', 'temple', 'arm_iv_entry', 'sublingual_mucosa', 'coronary_myocardium']
      .filter((id) => catalog.nodes.some((n) => n.id === id));
    const candidates = [...new Set([...pool, ...extra])];
    if (candidates.length < 2) return;
    const i = Math.floor(Math.random() * candidates.length);
    let j = Math.floor(Math.random() * candidates.length);
    if (j === i) j = (i + 1) % candidates.length;
    const substances: SubstanceId[] = ['iv_tracer', 'glucose', 'caffeine', 'ibuprofen', 'nitroglycerin'];
    const pickedSub = substances[Math.floor(Math.random() * substances.length)];
    void handlePlanPointToPoint(candidates[i], candidates[j], pickedSub);
  }, [catalog, handlePlanPointToPoint]);

  const handleFlyToOrgan = useCallback(
    (organId: string) => {
      const org = organMap.get(organId);
      if (!org) return;
      setFollowCamera(false);
      setSelectedNode(null);
      setSelectedStation(null);
      setSelectedOrganId(organId);
      setCam((prev) => ({
        ...prev,
        cx: org.x,
        cy: org.y,
        scale: clamp(Math.min(viewport.w, viewport.h) / 1450, 0.42, 0.92),
        rot: 0,
        tilt: 0,
        ax: viewport.w / 2,
        ay: viewport.h * 0.44,
      }));
    },
    [organMap, viewport.h, viewport.w],
  );

  const handleToggleLayer = useCallback((key: keyof MapLayers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const startNavigation = useCallback(() => {
    if (!trip) return;
    setPhase('navigating');
    setTau(0);
    setIsPlaying(true);
    setFollowCamera(true);
    setShowArrivalModal(false);
    setPickMode(null);
    lastStationIdxRef.current = 0;
    void reportEvent({ type: 'trip_start', presetId: trip.presetId, routeId: trip.routeId, mode });
  }, [mode, trip]);

  const handleStartOrder = useCallback(
    (skipPay = false) => {
      if (!trip) return;
      setSelectedOrganId(null);
      setSelectedNode(null);
      setSelectedStation(null);
      setPickMode(null);
      if (skipPay) {
        startNavigation();
      } else {
        setPhase('paying');
      }
    },
    [startNavigation, trip],
  );

  const handlePaymentComplete = useCallback(() => {
    setPhase('dispatching');
    setDispatchProgress(0);
    setUrged(false);
    sfx.driverAccepted();
  }, []);

  // Main 60 FPS Animation Loop
  useEffect(() => {
    if (!trip || !sim || !routeGeom) return;
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      const st = stateRef.current;

      setClockSec((c) => c + dt);

      if (st.phase === 'dispatching') {
        const rate = st.urged ? 0.65 : 0.32;
        const nextP = Math.min(1, st.dispatchProgress + dt * rate);
        setDispatchProgress(nextP);
        if (nextP >= 1) {
          startNavigation();
        }
      }

      if (st.phase === 'navigating' && st.isPlaying) {
        const suggestedRate = sim.suggestedRateAtTau(st.tau);
        const effRate = suggestedRate * st.speedMultiplier;
        const nextTau = Math.min(trip.geometry.totalTauS, st.tau + dt * effRate);
        setTau(nextTau);

        const passedIdx = trip.stations.reduce((acc, station, idx) => (nextTau >= station.tau ? idx : acc), 0);
        if (passedIdx > lastStationIdxRef.current && passedIdx > 0 && passedIdx < trip.stations.length - 1) {
          lastStationIdxRef.current = passedIdx;
          sfx.stationDing();
        }

        const chestStart = trip.cameraFocusHints.chestStartTau ?? -1;
        const chestEnd = trip.cameraFocusHints.chestEndTau ?? -1;
        if (chestStart >= 0 && nextTau >= chestStart && nextTau <= chestEnd && now - lastHeartCueRef.current > 1100) {
          lastHeartCueRef.current = now;
          sfx.heartbeat();
        }

        if (nextTau >= trip.geometry.totalTauS - 1e-4) {
          setPhase('arrived');
          setIsPlaying(false);
          setShowArrivalModal(true);
          sfx.arrive();
          void reportEvent({ type: 'trip_complete', presetId: trip.presetId, routeId: trip.routeId, mode });
          void loadPopularStats().then((p) => p && setStats(p));
        }
      }

      const curU = sim.mapUAtTau(st.tau);
      const carPt = routeGeom.pointAtU(curU);
      const heading = routeGeom.headingAtU(curU);
      const chestStart = trip.cameraFocusHints.chestStartTau ?? -1;
      const chestEnd = trip.cameraFocusHints.chestEndTau ?? -1;
      const inChest = chestStart >= 0 && st.tau >= chestStart && st.tau <= chestEnd;

      if (st.phase === 'booking' || st.phase === 'paying') {
        if (st.followCamera) {
          const target = getOverviewCamera(st.viewport.w, st.viewport.h, true);
          const alpha = 1 - Math.exp(-dt * 6.5);
          setCam((prev) => ({
            cx: lerp(prev.cx, target.cx, alpha),
            cy: lerp(prev.cy, target.cy, alpha),
            scale: lerp(prev.scale, target.scale, alpha),
            rot: lerpAngleDeg(prev.rot, target.rot, alpha),
            tilt: lerp(prev.tilt, target.tilt, alpha),
            persp: target.persp,
            ax: target.ax,
            ay: lerp(prev.ay, target.ay, alpha),
          }));
        }
      } else if (st.phase === 'dispatching') {
        const startPt = routeGeom.pointAtU(0);
        const targetScale = clamp((Math.min(st.viewport.w, st.viewport.h) / 900) * 1.15, 0.5, 1.5);
        const alpha = 1 - Math.exp(-dt * 4.5);
        setCam((prev) => ({
          cx: lerp(prev.cx, startPt.x, alpha),
          cy: lerp(prev.cy, startPt.y, alpha),
          scale: lerp(prev.scale, targetScale, alpha),
          rot: lerpAngleDeg(prev.rot, 0, alpha),
          tilt: lerp(prev.tilt, 12, alpha),
          persp: prev.persp,
          ax: st.viewport.w / 2,
          ay: lerp(prev.ay, st.viewport.h * 0.45, alpha),
        }));
      } else if ((st.phase === 'navigating' || st.phase === 'arrived') && st.followCamera) {
        const target = getFollowCamera(
          st.viewport.w,
          st.viewport.h,
          carPt,
          heading,
          inChest,
          st.phase === 'arrived',
          st.presentationMode,
          st.zoomBias,
        );
        const alpha = 1 - Math.exp(-dt * 5.2);
        setCam((prev) => ({
          cx: lerp(prev.cx, target.cx, alpha),
          cy: lerp(prev.cy, target.cy, alpha),
          scale: lerp(prev.scale, target.scale, alpha),
          rot: lerpAngleDeg(prev.rot, target.rot, alpha),
          tilt: lerp(prev.tilt, target.tilt, alpha),
          persp: target.persp,
          ax: target.ax,
          ay: lerp(prev.ay, target.ay, alpha),
        }));
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, routeGeom, sim, startNavigation, trip]);

  const jumpToStationTau = useCallback(
    (targetTau: number) => {
      if (!trip) return;
      const clamped = clamp(targetTau, 0, trip.geometry.totalTauS);
      setTau(clamped);
      if (phase === 'arrived' && clamped < trip.geometry.totalTauS) {
        setPhase('navigating');
        setShowArrivalModal(false);
      }
      sfx.tap();
    },
    [phase, trip],
  );

  const handlePrevStation = useCallback(() => {
    if (!trip) return;
    const prev = [...trip.stations].reverse().find((s) => s.tau < tau - 0.35);
    jumpToStationTau(prev ? prev.tau : 0);
  }, [jumpToStationTau, tau, trip]);

  const handleNextStation = useCallback(() => {
    if (!trip) return;
    const next = trip.stations.find((s) => s.tau > tau + 0.35);
    jumpToStationTau(next ? next.tau : trip.geometry.totalTauS);
  }, [jumpToStationTau, tau, trip]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'Space' && (phase === 'navigating' || phase === 'arrived')) {
        e.preventDefault();
        if (phase === 'arrived') {
          startNavigation();
        } else {
          setIsPlaying((p) => !p);
        }
      } else if (e.code === 'ArrowLeft' && (phase === 'navigating' || phase === 'arrived')) {
        e.preventDefault();
        handlePrevStation();
      } else if (e.code === 'ArrowRight' && (phase === 'navigating' || phase === 'arrived')) {
        e.preventDefault();
        handleNextStation();
      } else if (e.key.toLowerCase() === 'm') {
        setMode((prev) => (prev === 'story' ? 'anatomy' : 'story'));
      } else if (e.key.toLowerCase() === 'f') {
        setPresentationMode((p) => !p);
      } else if (e.code === 'Escape') {
        setSelectedOrganId(null);
        setSelectedNode(null);
        setSelectedStation(null);
        setShowArrivalModal(false);
        setPickMode(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNextStation, handlePrevStation, phase, startNavigation]);

  const handlePanZoom = useCallback((dxWorld: number, dyWorld: number, scaleFactor?: number) => {
    setFollowCamera(false);
    setCam((prev) => ({
      ...prev,
      cx: clamp(prev.cx + dxWorld, -600, 1680),
      cy: clamp(prev.cy + dyWorld, -200, 5000),
      scale: scaleFactor ? clamp(prev.scale * scaleFactor, 0.08, 3.6) : prev.scale,
      tilt: scaleFactor ? prev.tilt : lerp(prev.tilt, 0, 0.14),
    }));
  }, []);

  const handleToggleFollow = useCallback(() => {
    sfx.tap();
    setFollowCamera((prev) => {
      const next = !prev;
      if (!next) {
        setCam(getOverviewCamera(viewport.w, viewport.h, false));
      } else {
        setZoomBias(1);
      }
      return next;
    });
  }, [viewport.h, viewport.w]);

  const handleCreateShare = useCallback(async () => {
    if (!trip) return;
    setIsSharing(true);
    try {
      const rec = await createShareLink({
        presetId: trip.presetId,
        originNodeId: trip.originNodeId,
        destinationNodeId: trip.destinationNodeId,
        substanceId: trip.substanceId,
        carrierId: trip.carrierId,
        administration: trip.administration,
        targetId: trip.targetId,
        mode,
        speed: speedMultiplier,
        rating,
      });
      const url = `${window.location.origin}${window.location.pathname}?s=${rec.code}`;
      setShareCode(rec.code);
      setShareUrl(url);
      void loadPopularStats().then((p) => p && setStats(p));
      try {
        await navigator.clipboard.writeText(url);
      } catch {
        // user can click copy button
      }
      sfx.paySuccess();
    } finally {
      setIsSharing(false);
    }
  }, [mode, rating, speedMultiplier, trip]);

  const handleSelectOrganOnMap = useCallback(
    (organId: string) => {
      sfx.tap();
      const org = organMap.get(organId);
      if (pickMode && org && trip) {
        if (pickMode === 'origin') {
          void handlePlanPointToPoint(org.primaryNodeId, trip.destinationNodeId, trip.substanceId);
        } else {
          void handlePlanPointToPoint(trip.originNodeId, org.primaryNodeId, trip.substanceId);
        }
        setPickMode(null);
        return;
      }
      setSelectedNode(null);
      setSelectedStation(null);
      setSelectedOrganId(organId);
    },
    [handlePlanPointToPoint, organMap, pickMode, trip],
  );

  const handleSelectNodeOnMap = useCallback(
    (node: AnatomicalNode) => {
      sfx.tap();
      if (pickMode && trip) {
        if (pickMode === 'origin') {
          void handlePlanPointToPoint(node.id, trip.destinationNodeId, trip.substanceId);
        } else {
          void handlePlanPointToPoint(trip.originNodeId, node.id, trip.substanceId);
        }
        setPickMode(null);
        return;
      }
      setSelectedOrganId(null);
      setSelectedStation(null);
      setSelectedNode(node);
    },
    [handlePlanPointToPoint, pickMode, trip],
  );

  if (!catalog || !trip) {
    return (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 12,
          background: '#090d16',
          color: '#dbeafe',
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 800 }}>血管打车 · VeinRouteX V2</div>
        <div style={{ fontSize: 13, color: '#94a3b8' }}>正在加载全身闭环血管图谱（HRA-VCCF）与任意起终点导航引擎…</div>
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      {/* Whole-Body Interactive Multi-Organ + Full-Vessel Map */}
      <VascularMapView
        trip={trip}
        nodes={catalog.nodes}
        edges={catalog.edges}
        organs={catalog.organs}
        layers={layers}
        pickMode={pickMode}
        mode={mode}
        phase={phase}
        cam={cam}
        clockSec={clockSec}
        tau={tau}
        u={u}
        dispatchProgress={dispatchProgress}
        showScatter={showScatter}
        showTrafficColors={true}
        selectedOrganId={selectedOrganId}
        selectedNodeId={selectedNode?.id ?? null}
        selectedStationId={selectedStation?.nodeId ?? null}
        viewport={viewport}
        onSelectOrgan={handleSelectOrganOnMap}
        onSelectNode={handleSelectNodeOnMap}
        onSelectStation={(station) => {
          sfx.tap();
          setSelectedOrganId(null);
          setSelectedNode(null);
          setSelectedStation(station);
          void reportEvent({
            type: 'station_click',
            presetId: trip.presetId,
            routeId: trip.routeId,
            stationId: station.nodeId,
            mode,
          });
        }}
        onPanZoom={handlePanZoom}
      />

      {/* Booking / Paying / Dispatching UI with Free O/D Search */}
      {(phase === 'booking' || phase === 'paying' || phase === 'dispatching') && (
        <BookingPanel
          catalog={catalog}
          trip={trip}
          phase={phase}
          mode={mode}
          apiStatusLabel={apiStatus.label}
          soundOn={soundOn}
          stats={stats}
          layers={layers}
          pickMode={pickMode}
          unsupportedError={unsupportedError}
          dispatchProgress={dispatchProgress}
          urged={urged}
          onSelectPreset={handleSelectPreset}
          onPlanPointToPoint={handlePlanPointToPoint}
          onSwapEndpoints={handleSwapEndpoints}
          onRandomTrip={handleRandomTrip}
          onSetPickMode={setPickMode}
          onToggleLayer={handleToggleLayer}
          onFlyToOrgan={handleFlyToOrgan}
          onToggleMode={() => {
            sfx.tap();
            setMode((m) => (m === 'story' ? 'anatomy' : 'story'));
          }}
          onToggleSound={() => setSoundOn((s) => !s)}
          onTogglePresentation={() => {
            sfx.tap();
            setPresentationMode((p) => !p);
          }}
          onStartOrder={handleStartOrder}
          onCancelPayment={() => setPhase('booking')}
          onPaymentComplete={handlePaymentComplete}
          onUrgeDriver={() => {
            sfx.tap();
            setUrged(true);
          }}
          onSkipDispatch={startNavigation}
          onFocusOverview={() => {
            sfx.tap();
            setFollowCamera(true);
            setCam(getOverviewCamera(viewport.w, viewport.h, true));
          }}
        />
      )}

      {/* Live Navigation HUD */}
      {(phase === 'navigating' || phase === 'arrived') && (
        <NavigationOverlay
          trip={trip}
          mode={mode}
          tau={tau}
          isPlaying={isPlaying}
          isArrived={phase === 'arrived'}
          speedMultiplier={speedMultiplier}
          followCamera={followCamera}
          showScatter={showScatter}
          presentationMode={presentationMode}
          soundOn={soundOn}
          onExit={() => {
            sfx.tap();
            setPhase('booking');
            setIsPlaying(false);
            setTau(0);
            setShowArrivalModal(false);
            setFollowCamera(true);
          }}
          onTogglePlay={() => {
            sfx.tap();
            if (phase === 'arrived') {
              startNavigation();
            } else {
              setIsPlaying((p) => !p);
            }
          }}
          onSeekTau={jumpToStationTau}
          onPrevStation={handlePrevStation}
          onNextStation={handleNextStation}
          onCycleSpeed={() => {
            sfx.tap();
            setSpeedIdx((i) => (i + 1) % SPEED_OPTIONS.length);
          }}
          onToggleFollow={handleToggleFollow}
          onToggleScatter={() => {
            sfx.tap();
            setShowScatter((s) => !s);
          }}
          onToggleMode={() => {
            sfx.tap();
            setMode((m) => (m === 'story' ? 'anatomy' : 'story'));
          }}
          onTogglePresentation={() => {
            sfx.tap();
            setPresentationMode((p) => !p);
          }}
          onToggleSound={() => setSoundOn((s) => !s)}
          onOpenReceipt={() => {
            sfx.tap();
            setShowArrivalModal(true);
          }}
        />
      )}

      {/* Whole-Body Organ / Vascular Node / Station Inspector with 1-Click Origin/Destination */}
      <InspectorSheet
        mode={mode}
        organ={selectedOrganId ? organMap.get(selectedOrganId) ?? null : null}
        node={selectedNode}
        station={selectedStation}
        evidences={catalog.evidences}
        canJumpToStation={phase === 'navigating' || phase === 'arrived'}
        onJumpToStation={jumpToStationTau}
        onSetOrigin={(nodeId) => {
          sfx.tap();
          void handlePlanPointToPoint(nodeId, trip.destinationNodeId, trip.substanceId);
        }}
        onSetDestination={(nodeId) => {
          sfx.tap();
          void handlePlanPointToPoint(trip.originNodeId, nodeId, trip.substanceId);
        }}
        onClose={() => {
          setSelectedOrganId(null);
          setSelectedNode(null);
          setSelectedStation(null);
        }}
      />

      {/* Arrival Receipt + Star Rating + Poster Export + Share Link Modal */}
      {showArrivalModal && (
        <ArrivalModal
          trip={trip}
          mode={mode}
          rating={rating}
          shareUrl={shareUrl}
          shareCode={shareCode}
          isSharing={isSharing}
          onRate={setRating}
          onCreateShare={handleCreateShare}
          onPosterExported={() => {
            void reportEvent({ type: 'poster_export', presetId: trip.presetId, routeId: trip.routeId, mode });
          }}
          onReplay={() => {
            sfx.tap();
            startNavigation();
          }}
          onNewRide={() => {
            sfx.tap();
            setShowArrivalModal(false);
            setPhase('booking');
            setTau(0);
            setFollowCamera(true);
          }}
          onClose={() => setShowArrivalModal(false)}
        />
      )}
    </div>
  );
};
