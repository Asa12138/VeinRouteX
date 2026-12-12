import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AdministrationId,
  CarrierId,
  CatalogResponse,
  DisplayMode,
  PopularStatsResponse,
  ResolvedTrip,
  SubstanceId,
  TargetRegionId,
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
  reportEvent,
  resolveCustomRoute,
} from './api/client';
import { ArrivalModal } from './components/ArrivalModal';
import { BookingPanel } from './components/BookingPanel';
import { InspectorSheet } from './components/InspectorSheet';
import { NavigationOverlay } from './components/NavigationOverlay';
import { type AppPhase, VascularMapView } from './components/VascularMapView';
import { ORGAN_INFOS } from './data/bodyShapes';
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

  const [clockSec, setClockSec] = useState(0);
  const [tau, setTau] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(2); // 1x
  const [dispatchProgress, setDispatchProgress] = useState(0);
  const [urged, setUrged] = useState(false);

  const [selectedOrganId, setSelectedOrganId] = useState<string | null>(null);
  const [selectedStation, setSelectedStation] = useState<TripStation | null>(null);
  const [showArrivalModal, setShowArrivalModal] = useState(false);
  const [rating, setRating] = useState(5);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareCode, setShareCode] = useState<string | null>(null);
  const [isSharing, setIsSharing] = useState(false);
  const [zoomBias, setZoomBias] = useState(1);

  const [cam, setCam] = useState<CameraState>(() => getOverviewCamera(viewport.w, viewport.h, true));

  const speedMultiplier = SPEED_OPTIONS[speedIdx];

  // Keep refs for smooth RAF loop without stale closures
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

  // Resize listener
  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Sync sound engine flag
  useEffect(() => {
    sfx.enabled = soundOn;
  }, [soundOn]);

  // Initial load: catalog + URL share/preset hydration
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
      const modeParam = params.get('mode');
      if (modeParam === 'anatomy' || modeParam === 'story') setMode(modeParam);

      if (code) {
        const rec = await loadShareLink(code);
        if (rec && alive) {
          setMode(rec.payload.mode);
          setRating(rec.payload.rating ?? 5);
          setShareCode(rec.code);
          setShareUrl(window.location.href);
          const resolved = rec.payload.presetId
            ? await loadPresetTrip(rec.payload.presetId)
            : await resolveCustomRoute({
                substanceId: rec.payload.substanceId,
                carrierId: rec.payload.carrierId,
                administration: rec.payload.administration,
                targetId: rec.payload.targetId,
                mode: rec.payload.mode,
              });
          if (resolved && resolved.status === 'supported' && alive) {
            setTrip(resolved);
            return;
          }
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

  // Precomputed simulation + geometry for current trip
  const sim = useMemo(
    () => (trip ? createSimulationModel(trip.simulation, trip.geometry.totalCm, trip.geometry.totalTauS) : null),
    [trip],
  );
  const routeGeom = useMemo(
    () => (trip ? createRouteGeometry(trip.geometry.controlPoints, 720) : null),
    [trip],
  );

  const u = useMemo(() => (sim ? sim.mapUAtTau(tau) : 0), [sim, tau]);

  // Reset share state when switching trips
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
    lastStationIdxRef.current = -1;
  }, []);

  const handleSelectPreset = useCallback(
    async (presetId: string) => {
      const loaded = await loadPresetTrip(presetId);
      if (loaded) activateTrip(loaded);
    },
    [activateTrip],
  );

  const handleResolveCustom = useCallback(
    async (
      substanceId: SubstanceId,
      carrierId: CarrierId,
      administration: AdministrationId,
      targetId: TargetRegionId,
    ) => {
      const res = await resolveCustomRoute({ substanceId, carrierId, administration, targetId, mode });
      if (res.status === 'supported') {
        activateTrip(res);
      } else {
        setUnsupportedError(res);
      }
    },
    [activateTrip, mode],
  );

  const startNavigation = useCallback(() => {
    if (!trip) return;
    setPhase('navigating');
    setTau(0);
    setIsPlaying(true);
    setFollowCamera(true);
    setShowArrivalModal(false);
    lastStationIdxRef.current = 0;
    void reportEvent({ type: 'trip_start', presetId: trip.presetId, routeId: trip.routeId, mode });
  }, [mode, trip]);

  const handleStartOrder = useCallback(
    (skipPay = false) => {
      if (!trip) return;
      setSelectedOrganId(null);
      setSelectedStation(null);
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

      // Dispatching progress
      if (st.phase === 'dispatching') {
        const rate = st.urged ? 0.65 : 0.32;
        const nextP = Math.min(1, st.dispatchProgress + dt * rate);
        setDispatchProgress(nextP);
        if (nextP >= 1) {
          startNavigation();
        }
      }

      // Navigation playback
      if (st.phase === 'navigating' && st.isPlaying) {
        const suggestedRate = sim.suggestedRateAtTau(st.tau);
        const effRate = suggestedRate * st.speedMultiplier;
        const nextTau = Math.min(trip.geometry.totalTauS, st.tau + dt * effRate);
        setTau(nextTau);

        // Station audio chime
        const passedIdx = trip.stations.reduce((acc, station, idx) => (nextTau >= station.tau ? idx : acc), 0);
        if (passedIdx > lastStationIdxRef.current && passedIdx > 0 && passedIdx < trip.stations.length - 1) {
          lastStationIdxRef.current = passedIdx;
          sfx.stationDing();
        }

        // Subtle heartbeat SFX when crossing heart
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

      // Camera target calculation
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

  // Station navigation helpers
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

  // Keyboard shortcuts for presentation & study mode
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
        setSelectedStation(null);
        setShowArrivalModal(false);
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
          background: '#0a0e18',
          color: '#dbeafe',
        }}
      >
        <div style={{ fontSize: 22, fontWeight: 800 }}>血管打车 · VeinRouteX</div>
        <div style={{ fontSize: 13, color: '#94a3b8' }}>正在加载人体解剖血管路网与生理引擎…</div>
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      {/* Main Interactive Vascular Body Map */}
      <VascularMapView
        trip={trip}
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
        selectedStationId={selectedStation?.nodeId ?? null}
        viewport={viewport}
        onSelectOrgan={(organId) => {
          sfx.tap();
          setSelectedStation(null);
          setSelectedOrganId(organId);
        }}
        onSelectStation={(station) => {
          sfx.tap();
          setSelectedOrganId(null);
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

      {/* Booking / Paying / Dispatching UI */}
      {(phase === 'booking' || phase === 'paying' || phase === 'dispatching') && (
        <BookingPanel
          catalog={catalog}
          trip={trip}
          phase={phase}
          mode={mode}
          apiStatusLabel={apiStatus.label}
          soundOn={soundOn}
          stats={stats}
          unsupportedError={unsupportedError}
          dispatchProgress={dispatchProgress}
          urged={urged}
          onSelectPreset={handleSelectPreset}
          onResolveCustom={handleResolveCustom}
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

      {/* Organ & Station Anatomy Inspector Drawer */}
      <InspectorSheet
        mode={mode}
        organ={selectedOrganId ? ORGAN_INFOS[selectedOrganId] ?? null : null}
        station={selectedStation}
        evidences={catalog.evidences}
        canJumpToStation={phase === 'navigating' || phase === 'arrived'}
        onJumpToStation={jumpToStationTau}
        onClose={() => {
          setSelectedOrganId(null);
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
