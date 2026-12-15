import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnatomicalNode,
  DisplayMode,
  ResolvedTrip,
  SubstanceId,
  TripStation,
  UnsupportedRouteResponse,
} from '@vein-taxi/contracts';
import { createRouteGeometry } from '@vein-taxi/geometry';
import { createSimulationModel } from '@vein-taxi/simulation';
import { getCatalog, getPresetTrip } from '@vein-taxi/route-engine';
import { readTrip, SPEED_OPTIONS } from './utils/share';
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
  interpolateCamera,
  keepVehicleInView,
  lerp,
} from './utils/camera';
import { layoutCatalog, layoutTrip } from './data/atlasLayout';
import { MAX_SCALE } from './utils/navigation';
import { sfx } from './utils/sound';
import { nextSound, readSound, saveSound, soundLabels, voice, voiceCues, type SoundMode } from './utils/voice';

import { dispatchTrip, planTrip, quoteTrip } from './minitool/express';
import { isMini } from './minitool/platform';

function readViewport() {
  const container = isMini ? document.getElementById('root') : null;
  return { w: container?.clientWidth || window.innerWidth, h: container?.clientHeight || window.innerHeight };
}

const catalog = layoutCatalog(getCatalog());
const organMap = new Map(catalog.organs.map(o => [o.id, o]));

export const App: React.FC = () => {
  const [viewport, setViewport] = useState(readViewport);
  const [initial] = useState(() => readTrip(isMini ? '' : window.location.search, catalog));
  const [invalidLink, setInvalidLink] = useState(initial.invalid);
  const [baseTrip, setTrip] = useState<ResolvedTrip>(initial.trip);
  const [pool, setPool] = useState(initial.pool);
  const sharedRoad = useRef(initial.road);
  const [ride, setRide] = useState<ResolvedTrip | null>(null);
  const quote = useMemo(() => quoteTrip(baseTrip, pool), [baseTrip, pool]);
  const [unsupportedError, setUnsupportedError] = useState<UnsupportedRouteResponse | null>(null);

  const [phase, setPhase] = useState<AppPhase>('booking');
  const currentTrip = (phase === 'navigating' || phase === 'arrived') && ride ? ride : quote;
  const trip = useMemo(() => layoutTrip(currentTrip), [currentTrip]);
  const [mode, setMode] = useState<DisplayMode>(initial.mode);
  const [presentationMode, setPresentationMode] = useState(false);
  const [cleanPlayback, setCleanPlayback] = useState(false);
  const [presentationNotice, setPresentationNotice] = useState(false);
  const [soundMode, setSoundMode] = useState<SoundMode>('voice');
  const [soundNotice, setSoundNotice] = useState(false);
  const soundTouched = useRef(false);
  const [showScatter, setShowScatter] = useState(true);
  const [followCamera, setFollowCamera] = useState(true);
  const [layers, setLayers] = useState<MapLayers>(DEFAULT_MAP_LAYERS);
  const [pickMode, setPickMode] = useState<'origin' | 'destination' | null>(null);

  const [clockSec, setClockSec] = useState(0);
  const [tau, setTau] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(initial.speedIdx);
  const [dispatchProgress, setDispatchProgress] = useState(0);
  const [urged, setUrged] = useState(false);

  const [selectedOrganId, setSelectedOrganId] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<AnatomicalNode | null>(null);
  const [selectedStation, setSelectedStation] = useState<TripStation | null>(null);
  const [showArrivalModal, setShowArrivalModal] = useState(false);
  const [rating, setRating] = useState(initial.rating);
  const [manualScale, setManualScale] = useState<number | null>(null);
  const overview = useMemo(() => getOverviewCamera(viewport.w, viewport.h, false), [viewport.w, viewport.h]);

  const [panels, setPanels] = useState({ top: 195, bottom: 140 });
  const [cam, setCam] = useState<CameraState>(() => getOverviewCamera(viewport.w, viewport.h, true));
  const speedMultiplier = SPEED_OPTIONS[speedIdx];

  const stateRef = useRef({
    phase,
    isPlaying,
    speedMultiplier,
    mode,
    urged,
    followCamera,
    presentationMode,
    panels,
    viewport,
    manualScale,
    tau,
    dispatchProgress,
  });
  stateRef.current = {
    phase,
    isPlaying,
    speedMultiplier,
    mode,
    urged,
    followCamera,
    presentationMode,
    panels,
    viewport,
    manualScale,
    tau,
    dispatchProgress,
  };

  const lastStationIdxRef = useRef<number>(-1);
  const lastHeartCueRef = useRef<number>(0);

  useEffect(() => {
    const st = stateRef.current;
    if (!st.followCamera && (st.phase === 'navigating' || st.phase === 'arrived')) {
      setCam(overview);
    }
  }, [overview]);

  useEffect(() => {
    const onResize = () => setViewport(readViewport());
    const observer = isMini && typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
    observer?.observe(document.getElementById('root')!);
    window.addEventListener('resize', onResize);
    window.addEventListener('minitoolresize', onResize);
    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('minitoolresize', onResize);
    };
  }, []);

  useEffect(() => {
    let disposed = false;
    void readSound().then(value => {
      if (disposed || soundTouched.current) return;
      setSoundMode(value);
      if (value !== 'mute') voice.preloadStart();
    });
    const hide = () => { if (document.hidden) voice.stop(); };
    document.addEventListener('visibilitychange', hide);
    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', hide);
      voice.stop();
    };
  }, []);

  useEffect(() => {
    sfx.enabled = soundMode !== 'mute';
    voice.enabled = soundMode === 'voice';
    if (!voice.enabled) voice.stop();
  }, [soundMode]);

  useEffect(() => {
    if (!soundNotice) return;
    const timer = window.setTimeout(() => setSoundNotice(false), 1250);
    return () => clearTimeout(timer);
  }, [soundMode, soundNotice]);

  const toggleSound = useCallback(() => {
    soundTouched.current = true;
    const value = nextSound[soundMode];
    setSoundMode(value);
    setSoundNotice(true);
    setPresentationNotice(false);
    void saveSound(value);
    if (value === 'voice') {
      voice.enabled = true;
      voice.prime();
    }
  }, [soundMode]);

  const togglePresentation = useCallback(() => {
    sfx.tap();
    setPresentationMode(active => !active);
    setPresentationNotice(true);
    setSoundNotice(false);
  }, []);

  useEffect(() => {
    if (!presentationNotice) return;
    const timer = window.setTimeout(() => setPresentationNotice(false), 2000);
    return () => clearTimeout(timer);
  }, [presentationMode, presentationNotice]);

  useEffect(() => {
    if (phase === 'booking' || (phase === 'navigating' && !isPlaying)) voice.stop();
  }, [phase, isPlaying]);

  useEffect(() => { voice.stop(); }, [mode]);

  const sim = useMemo(
    () => createSimulationModel(trip.simulation, trip.geometry.totalCm, trip.geometry.totalTauS),
    [trip],
  );
  const cues = useMemo(() => voiceCues(trip, speedMultiplier, showScatter, sim.suggestedRateAtTau),
    [trip, speedMultiplier, showScatter, sim]);
  const routeGeom = useMemo(
    () => createRouteGeometry(trip.geometry.controlPoints, 720),
    [trip],
  );

  const u = useMemo(() => sim.mapUAtTau(tau), [sim, tau]);

  const activateTrip = useCallback((nextTrip: ResolvedTrip) => {
    voice.stop();
    setCleanPlayback(false);
    sharedRoad.current = undefined;
    setTrip(nextTrip);
    setRide(null);
    setUnsupportedError(null);
    setPhase('booking');
    setTau(0);
    setIsPlaying(false);
    setDispatchProgress(0);
    setUrged(false);
    setShowArrivalModal(false);
    setInvalidLink(false);
    setSelectedStation(null);
    setPickMode(null);
    lastStationIdxRef.current = -1;
  }, []);

  const handleSelectPreset = useCallback(
    (presetId: string) => {
      const loaded = getPresetTrip(presetId);
      if (loaded) activateTrip(loaded);
    },
    [activateTrip],
  );

  const handlePlanPointToPoint = useCallback(
    (originNodeId: string, destinationNodeId: string, substanceId?: SubstanceId) => {
      const res = planTrip({
        originNodeId,
        destinationNodeId,
        substanceId: substanceId ?? trip.substanceId,
        mode,
        allowRoundTrip: true,
      });
      if (res.status === 'supported') {
        activateTrip(res);
      } else {
        setUnsupportedError(res);
      }
    },
    [activateTrip, mode, trip.substanceId],
  );

  const handleSwapEndpoints = useCallback(() => {
    handlePlanPointToPoint(trip.destinationNodeId, trip.originNodeId, trip.substanceId);
  }, [handlePlanPointToPoint, trip]);

  const handleRandomTrip = useCallback(() => {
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
    handlePlanPointToPoint(candidates[i], candidates[j], pickedSub);
  }, [handlePlanPointToPoint]);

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
        ax: viewport.w >= 900 ? (viewport.w + 484) / 2 : viewport.w / 2,
        ay: viewport.h * 0.46,
      }));
    },
    [viewport.h, viewport.w],
  );

  const handleToggleLayer = useCallback((key: keyof MapLayers) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const startNavigation = useCallback(() => {
    const st = stateRef.current;
    if (st.phase === 'booking' || st.phase === 'dispatching') {
      setRide(dispatchTrip(quote, catalog.substances, sharedRoad.current));
      sharedRoad.current = undefined;
    }
    if (st.phase !== 'dispatching') voice.stop();
    const pickup = st.phase === 'dispatching' && st.mode === 'story' && st.speedMultiplier <= 1
      && trip.carrierId === 'albumin' && trip.originNodeId === 'villi';
    voice.play(trip.poolWith && st.mode==='story' && st.speedMultiplier<=1 ? 'pool' : pickup ? 'pickup' : 'start', st.mode);
    setInvalidLink(false);
    if (st.phase === 'arrived' || (st.phase === 'booking' && !st.followCamera)) {
      setCam(getOverviewCamera(st.viewport.w, st.viewport.h, false));
    }
    setPhase('navigating');
    setTau(0);
    setCleanPlayback(false);
    setManualScale(null);
    setIsPlaying(true);
    setFollowCamera(true);
    setShowArrivalModal(false);
    setPickMode(null);
    lastStationIdxRef.current = 0;
  }, [trip, quote]);

  const handleStartOrder = useCallback(
    (skipPay = false) => {
      setSelectedOrganId(null);
      setSelectedNode(null);
      setSelectedStation(null);
      setPickMode(null);
      if (skipPay) {
        startNavigation();
      } else {
        voice.prime();
        setPhase('paying');
      }
    },
    [startNavigation],
  );

  const handlePaymentComplete = useCallback(() => {
    setPhase('dispatching');
    setDispatchProgress(0);
    setUrged(false);
    sfx.driverAccepted();
  }, []);

  // Freeze only the completed ride behind its receipt. An in-progress trip
  // still runs when the user opens the receipt to check it.
  const coveredAtArrival = phase === 'arrived' && showArrivalModal;
  useEffect(() => {
    if (coveredAtArrival) return;
    let rafId = 0;
    let lastTs = performance.now();
    let nextFrameAt = 0;
    let lastInterval = 0;

    const tick = (now: number) => {
      if (document.hidden) return;
      const st = stateRef.current;
      const animating = st.isPlaying || st.phase === 'dispatching';
      const interval = 1000 / (animating ? 60 : 30);
      if (interval !== lastInterval) {
        nextFrameAt = now;
        lastInterval = interval;
      }
      if (now < nextFrameAt - 1) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      nextFrameAt = Math.max(nextFrameAt, now - interval / 2) + interval;
      const dt = clamp((now - lastTs) / 1000, 0, 0.08);
      lastTs = now;

      setClockSec((c) => c + dt);

      if (st.phase === 'dispatching') {
        const rate = st.urged ? 0.65 : 0.32;
        const nextP = Math.min(1, st.dispatchProgress + dt * rate);
        setDispatchProgress(nextP);
        if (nextP >= 1) {
          startNavigation();
        }
      }

      let frameTau = st.tau;
      if (st.phase === 'navigating' && st.isPlaying) {
        const suggestedRate = sim.suggestedRateAtTau(st.tau);
        const effRate = suggestedRate * st.speedMultiplier;
        const nextTau = Math.min(trip.geometry.totalTauS, st.tau + dt * effRate);
        frameTau = nextTau;
        setTau(nextTau);
        for (const cue of cues) {
          if (st.tau < cue.at && nextTau >= cue.at) voice.play(cue.clip, st.mode);
        }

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
          setCleanPlayback(false);
          setIsPlaying(false);
          setShowArrivalModal(true);
          voice.play('arrive', st.mode);
          sfx.arrive();
        }
      }

      if (st.phase === 'booking' || st.phase === 'paying') {
        if (st.followCamera) {
          const target = getOverviewCamera(st.viewport.w, st.viewport.h, true, st.panels);
          const alpha = 1 - Math.exp(-dt * 6.5);
          setCam(prev => interpolateCamera(prev, target, alpha));
        }
      } else if (st.phase === 'dispatching') {
        const startPt = routeGeom.pointAtU(0);
        const targetScale = clamp((Math.min(st.viewport.w, st.viewport.h) / 900) * 1.15, 0.5, 1.5);
        const alpha = 1 - Math.exp(-dt * 4.5);
        setCam(prev => interpolateCamera(prev, {
          cx: startPt.x, cy: startPt.y, scale: targetScale, rot: 0, tilt: 12,
          ax: st.viewport.w / 2, ay: st.viewport.h * 0.45,
        }, alpha));
      } else if ((st.phase === 'navigating' || st.phase === 'arrived') && st.followCamera) {
        const curU = sim.mapUAtTau(frameTau);
        const { chestStartTau, chestEndTau } = trip.cameraFocusHints;
        const inChest = frameTau >= (chestStartTau ?? Infinity) && frameTau <= (chestEndTau ?? -1);
        const car = routeGeom.pointAtU(curU);
        const target = getFollowCamera(
          st.viewport.w,
          st.viewport.h,
          car,
          routeGeom.headingAtU(curU),
          inChest,
          st.phase === 'arrived',
          st.presentationMode,
          st.manualScale,
        );
        const alpha = 1 - Math.exp(-dt * 5.2);
        setCam(prev => keepVehicleInView(
          interpolateCamera(prev, target, alpha, st.speedMultiplier), car, st.viewport,
        ));
      }

      rafId = requestAnimationFrame(tick);
    };

    const syncVisibility = () => {
      cancelAnimationFrame(rafId);
      lastTs = performance.now();
      nextFrameAt = 0;
      if (!document.hidden) rafId = requestAnimationFrame(tick);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, [coveredAtArrival, cues, routeGeom, sim, startNavigation, trip]);

  const jumpToStationTau = useCallback(
    (targetTau: number) => {
      const clamped = clamp(targetTau, 0, trip.geometry.totalTauS);
      voice.stop();
      lastStationIdxRef.current = trip.stations.reduce((idx, s, i) => s.tau <= clamped ? i : idx, 0);
      setTau(clamped);
      const st = stateRef.current;
      if (st.followCamera) {
        const car = routeGeom.pointAtU(sim.mapUAtTau(clamped));
        setCam(prev => keepVehicleInView(prev, car, st.viewport));
      }
      if (phase === 'arrived' && clamped < trip.geometry.totalTauS) {
        setPhase('navigating');
        setShowArrivalModal(false);
      }
      sfx.tap();
    },
    [phase, trip, routeGeom, sim],
  );

  const handlePrevStation = useCallback(() => {
    const { tau } = stateRef.current;
    const prev = [...trip.stations].reverse().find((s) => s.tau < tau - 0.35);
    jumpToStationTau(prev ? prev.tau : 0);
  }, [jumpToStationTau, trip]);

  const handleNextStation = useCallback(() => {
    const { tau } = stateRef.current;
    const next = trip.stations.find((s) => s.tau > tau + 0.35);
    jumpToStationTau(next ? next.tau : trip.geometry.totalTauS);
  }, [jumpToStationTau, trip]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (cleanPlayback) {
        if (e.code === 'Escape' || e.code === 'Space') {
          e.preventDefault();
          setCleanPlayback(false);
          if (e.code === 'Space') setIsPlaying(false);
        }
        return;
      }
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
        togglePresentation();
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
  }, [cleanPlayback, handleNextStation, handlePrevStation, phase, startNavigation, togglePresentation]);

  const handleZoom = useCallback((scale: number) => {
    const next = clamp(scale, overview.scale, MAX_SCALE);
    setManualScale(next);
    const st = stateRef.current;
    const car = routeGeom.pointAtU(sim.mapUAtTau(st.tau));
    setCam(prev => {
      if (!st.followCamera) return { ...prev, scale: next };
      // Zoom around the vehicle so changing the slider cannot throw it off the map.
      const ratio = prev.scale / next;
      return { ...prev, scale: next, cx: lerp(car.x, prev.cx, ratio), cy: lerp(car.y, prev.cy, ratio) };
    });
  }, [overview.scale, routeGeom, sim]);

  const handlePanZoom = useCallback((dxWorld: number, dyWorld: number, scaleFactor?: number) => {
    if (scaleFactor && (phase === 'navigating' || phase === 'arrived')) {
      handleZoom(cam.scale * scaleFactor);
      return;
    }
    setFollowCamera(false);
    setCam((prev) => ({
      ...prev,
      cx: clamp(prev.cx + dxWorld, -600, 1680),
      cy: clamp(prev.cy + dyWorld, -200, 5000),
      scale: scaleFactor ? clamp(prev.scale * scaleFactor, 0.035, MAX_SCALE) : prev.scale,
      tilt: scaleFactor ? prev.tilt : lerp(prev.tilt, 0, 0.14),
    }));
  }, [cam.scale, handleZoom, phase]);

  const handleToggleFollow = useCallback(() => {
    sfx.tap();
    if (followCamera) setCam(overview);
    setManualScale(null);
    setFollowCamera(!followCamera);
  }, [followCamera, overview]);

  const handleSelectOrganOnMap = useCallback(
    (organId: string) => {
      sfx.tap();
      const org = organMap.get(organId);
      if (pickMode && org) {
        if (pickMode === 'origin') {
          handlePlanPointToPoint(org.primaryNodeId, trip.destinationNodeId, trip.substanceId);
        } else {
          handlePlanPointToPoint(trip.originNodeId, org.primaryNodeId, trip.substanceId);
        }
        setPickMode(null);
        return;
      }
      setSelectedNode(null);
      setSelectedStation(null);
      setSelectedOrganId(organId);
    },
    [handlePlanPointToPoint, pickMode, trip],
  );

  const handleSelectNodeOnMap = useCallback(
    (node: AnatomicalNode) => {
      sfx.tap();
      if (pickMode) {
        if (pickMode === 'origin') {
          handlePlanPointToPoint(node.id, trip.destinationNodeId, trip.substanceId);
        } else {
          handlePlanPointToPoint(trip.originNodeId, node.id, trip.substanceId);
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

  const toggleMode = useCallback(() => {
    sfx.tap();
    setMode(m => m === 'story' ? 'anatomy' : 'story');
  }, []);

  const bookingActions = useMemo(() => ({
    onDismissError: () => setUnsupportedError(null),
    onTogglePool: () => setPool(v => !v),
    onCancelPayment: () => setPhase('booking'),
    onUrgeDriver: () => {
      sfx.tap();
      voice.play('urge', mode);
      setUrged(true);
    },
    onFocusOverview: () => {
      sfx.tap();
      setFollowCamera(true);
      setCam(getOverviewCamera(viewport.w, viewport.h, true, panels));
    },
  }), [mode, viewport, panels]);

  const navigationActions = useMemo(() => ({
    onCleanPlayback: () => {
      setSoundNotice(false);
      setPresentationNotice(false);
      setSelectedOrganId(null);
      setSelectedNode(null);
      setSelectedStation(null);
      setCleanPlayback(true);
      setIsPlaying(true);
    },
    onExit: () => {
      sfx.tap();
      setPhase('booking');
      setIsPlaying(false);
      setTau(0);
      setShowArrivalModal(false);
      setFollowCamera(true);
    },
    onTogglePlay: () => {
      sfx.tap();
      if (phase === 'arrived') {
        startNavigation();
      } else {
        setIsPlaying((p) => !p);
      }
    },
    onCycleSpeed: () => {
      sfx.tap();
      setSpeedIdx((i) => (i + 1) % SPEED_OPTIONS.length);
    },
    onToggleScatter: () => {
      sfx.tap();
      setShowScatter((s) => !s);
    },
    onOpenReceipt: () => {
      sfx.tap();
      setShowArrivalModal(true);
    },
  }), [phase, startNavigation]);

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}>
      {(soundNotice || presentationNotice) && (
        <div role="status" style={{
          position: 'absolute', top: '40%', left: '50%', transform: 'translateX(-50%)', zIndex: 120,
          background: 'rgba(12,24,44,.94)', color: '#fff', fontSize: 13, fontWeight: 700,
          padding: '9px 16px', borderRadius: 24, pointerEvents: 'none', whiteSpace: 'nowrap',
        }}>{soundNotice ? soundLabels[soundMode] : presentationMode
          ? '演示已开启 · 隐藏事件卡，减小跟车倾角'
          : '演示已关闭 · 恢复事件卡和跟车视角'}</div>
      )}
      {invalidLink && (
        <button onClick={() => setInvalidLink(false)} style={{
          position: 'absolute', zIndex: 100, top: '38%', left: '50%', transform: 'translateX(-50%)',
          background: '#14233d', color: '#fff', padding: 14, borderRadius: 12, width: 'min(90%, 360px)',
        }}>
          分享链接已失效，已切换到默认路线。点击关闭
        </button>
      )}
      {/* Whole-Body Interactive Multi-Organ + Full-Vessel Map */}
      <VascularMapView
        trip={trip}
        routeGeom={routeGeom}
        cleanPlayback={cleanPlayback}
        nodes={catalog.nodes}
        edges={catalog.edges}
        organs={catalog.organs}
        layers={layers}
        pickMode={pickMode}
        mode={mode}
        phase={phase}
        cam={cleanPlayback ? { ...cam, ax: viewport.w / 2 } : cam}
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
        }}
        onPanZoom={handlePanZoom}
      />

      {/* Booking / Paying / Dispatching UI with Free O/D Search */}
      {(phase === 'booking' || phase === 'paying' || phase === 'dispatching') && (
        <BookingPanel
          presentationMode={presentationMode}
          onBookExpress={activateTrip}
          onPanelsChange={setPanels}
          catalog={catalog}
          trip={trip}
          phase={phase}
          mode={mode}
          soundMode={soundMode}
          layers={layers}
          pickMode={pickMode}
          unsupportedError={unsupportedError}
          dispatchProgress={Math.round(dispatchProgress * 100) / 100}
          urged={urged}
          onSelectPreset={handleSelectPreset}
          onPlanPointToPoint={handlePlanPointToPoint}
          onSwapEndpoints={handleSwapEndpoints}
          onRandomTrip={handleRandomTrip}
          onSetPickMode={setPickMode}
          onToggleLayer={handleToggleLayer}
          onFlyToOrgan={handleFlyToOrgan}
          onToggleMode={toggleMode}
          onToggleSound={toggleSound}
          onTogglePresentation={togglePresentation}
          onStartOrder={handleStartOrder}
          onPaymentComplete={handlePaymentComplete}
          onSkipDispatch={startNavigation}
          {...bookingActions}
        />
      )}

      {/* Match the HUD to its 0.05s slider step. Map and simulation keep full precision. */}
      {cleanPlayback ? (
        <button
          type="button"
          className="nav-restore"
          aria-label="恢复导航界面"
          onClick={() => setCleanPlayback(false)}
        />
      ) : (phase === 'navigating' || phase === 'arrived') && (
        <NavigationOverlay
          trip={trip}
          sim={sim}
          viewport={viewport}
          scale={isPlaying && followCamera && manualScale === null ? Math.round(cam.scale * 1000) / 1000 : cam.scale}
          minScale={overview.scale}
          onZoom={handleZoom}
          mode={mode}
          tau={isPlaying ? Math.floor(tau * 20) / 20 : tau}
          isPlaying={isPlaying}
          isArrived={phase === 'arrived'}
          speedMultiplier={speedMultiplier}
          followCamera={followCamera}
          showScatter={showScatter}
          presentationMode={presentationMode}
          soundMode={soundMode}
          onSeekTau={jumpToStationTau}
          onPrevStation={handlePrevStation}
          onNextStation={handleNextStation}
          onToggleFollow={handleToggleFollow}
          onToggleMode={toggleMode}
          onTogglePresentation={togglePresentation}
          onToggleSound={toggleSound}
          {...navigationActions}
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
          handlePlanPointToPoint(nodeId, trip.destinationNodeId, trip.substanceId);
        }}
        onSetDestination={(nodeId) => {
          sfx.tap();
          handlePlanPointToPoint(trip.originNodeId, nodeId, trip.substanceId);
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
          speed={speedMultiplier}
          onRate={setRating}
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
