import { nextSound, soundLabels, type SoundMode } from '../utils/voice';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Car,
  Users,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Crosshair,
  Delete,
  Dices,
  Github,
  Info,
  Layers,
  Map as MapIcon,
  Presentation,
  Search,
  ShieldAlert,
  Volume1,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import type {
  BodyRegionId,
  CatalogResponse,
  DisplayMode,
  ResolvedTrip,
  SearchNodeResult,
  SubstanceId,
  UnsupportedRouteResponse,
} from '@vein-taxi/contracts';
import { formatDistance } from '@vein-taxi/simulation';
import { searchAnatomicalNodes } from '@vein-taxi/route-engine';
import type { AppPhase, MapLayers } from './VascularMapView';
import { version as appVersion } from '../../../package.json';
import { isMini, clientVersion } from '../minitool/platform';
import { Rider } from '../minitool/ExpressPanel';
import { companionFor, expressTrip, fareFor, featuredNames, isSpecial, lines, passengers, riderInfo, routeGroups } from '../minitool/express';
import release from '../../../minitool/release.json';
import { sfx } from '../utils/sound';

interface BookingPanelProps {
  onDismissError: () => void;
  onTogglePool: () => void;
  onBookExpress: (trip: ResolvedTrip) => void;
  onPanelsChange: (panels: { top: number; bottom: number }) => void;
  catalog: CatalogResponse;
  trip: ResolvedTrip;
  phase: AppPhase;
  mode: DisplayMode;
  soundMode: SoundMode;
  presentationMode: boolean;
  layers: MapLayers;
  pickMode: 'origin' | 'destination' | null;
  unsupportedError: UnsupportedRouteResponse | null;
  dispatchProgress: number;
  urged: boolean;
  onSelectPreset: (presetId: string) => void;
  onPlanPointToPoint: (originNodeId: string, destinationNodeId: string, substanceId?: SubstanceId) => void;
  onSwapEndpoints: () => void;
  onRandomTrip: () => void;
  onSetPickMode: (pickMode: 'origin' | 'destination' | null) => void;
  onToggleLayer: (key: keyof MapLayers) => void;
  onFlyToOrgan: (organId: string) => void;
  onToggleMode: () => void;
  onToggleSound: () => void;
  onTogglePresentation: () => void;
  onStartOrder: (skipPay?: boolean) => void;
  onCancelPayment: () => void;
  onPaymentComplete: () => void;
  onUrgeDriver: () => void;
  onSkipDispatch: () => void;
  onFocusOverview: () => void;
}

const REGION_ZH: Record<string, string> = {
  all: '全身',
  head: '头脑',
  neck: '颈部',
  thorax: '心肺',
  abdomen: '腹腔',
  pelvis: '盆腔',
  upper_limb: '上肢',
  lower_limb: '下肢',
};

const SUBSTANCE_EMOJI: Partial<Record<SubstanceId, string>> = {
  ibuprofen: '💊',
  rbc_oxygen: '🩸',
  iv_tracer: '💧',
  caffeine: '☕',
  nitroglycerin: '🫀',
  glucose: '🍬',
};

const organEmoji: Record<string,string> = {
  brain:'🧠', cerebellum:'🧠', scalp:'💆', sublingual:'👅', thyroid:'🦋', heart:'🫀',
  liver:'🧪', stomach:'🍽️', spleen:'🛡️', pancreas:'🍬', gallbladder:'💚', intestine:'🥨',
  colon:'🌀', adrenal:'⚡', bladder:'💧', eye:'👁️', kidney:'🫘', lung:'🫁', hand:'✋', foot:'🦶',
};
const shortNames: Partial<Record<SubstanceId,string>> = {rbc_oxygen:'红细胞',iv_tracer:'示踪剂'};

function RouteFare({cost, shared}: {cost:number; shared:boolean}) {
  return <div className="route-fare" style={{textAlign:'right',flexShrink:0}}>
    <div className="tabular-nums" style={{fontSize:16,fontWeight:800,color:'#0f172a',lineHeight:1}}>
      {fareFor(cost,shared)}
    </div>
    <div style={{fontSize:10,fontWeight:700,color:'#64748b',marginTop:2}}>ATP</div>
  </div>;
}

export const BookingPanel = React.memo<BookingPanelProps>(({
  onPanelsChange,
  catalog,
  trip,
  phase,
  mode,
  soundMode,
  presentationMode,
  layers,
  pickMode,
  unsupportedError,
  dispatchProgress,
  urged,
  onDismissError,
  onTogglePool,
  onBookExpress,
  onSelectPreset,
  onPlanPointToPoint,
  onSwapEndpoints,
  onRandomTrip,
  onSetPickMode,
  onToggleLayer,
  onFlyToOrgan,
  onToggleMode,
  onToggleSound,
  onTogglePresentation,
  onStartOrder,
  onCancelPayment,
  onPaymentComplete,
  onUrgeDriver,
  onSkipDispatch,
  onFocusOverview,
}) => {
  const [tab, setTab] = useState<'presets' | 'organs' | 'riders'>('presets');
  const [drawerCollapsed, setDrawerCollapsed] = useState(() => window.innerWidth < 900);
  const planner = useRef<HTMLDivElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const notice = useRef<HTMLDialogElement>(null);
  const [infoId,setInfoId] = useState<SubstanceId | null>(null);
  const details = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = details.current;
    if (!infoId || !dialog) return;
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
  }, [infoId]);
  const authorTop = useRef<HTMLDivElement>(null);
  const authorBottom = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!isMini || phase !== 'booking' || !authorTop.current || !authorBottom.current) return;
    return window.mountCreator(authorTop.current, authorBottom.current, {
      version: clientVersion(), key: 'veinroute.creatorSeen', rewardEnabled: release.rewardEnabled,
      atHome: () => !notice.current?.open && !details.current?.open,
    });
  }, [phase]);
  useEffect(() => {
    const a = planner.current;
    const b = drawer.current;
    if (!a || !b) return;
    const measure = () => {
      if (a.offsetHeight > window.innerHeight * 0.5) return;
      onPanelsChange({ top: a.offsetTop + a.offsetHeight, bottom: b.offsetHeight + (isMini && drawerCollapsed ? 4 : 10) });
    };
    measure();
    if (typeof ResizeObserver === 'function') {
      const observer = new ResizeObserver(measure);
      observer.observe(a);
      observer.observe(b);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [phase, onPanelsChange, drawerCollapsed, trip]);
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [packFilter, setPackFilter] = useState<'all' | typeof routeGroups[number]>('all');
  const [regionFilter, setRegionFilter] = useState<'all' | BodyRegionId>('all');
  const [payMethod, setPayMethod] = useState<'weixue' | 'zhifubao'>('weixue');
  const [payStep, setPayStep] = useState<'method' | 'keypad' | 'success'>('method');
  const [digits, setDigits] = useState<string[]>([]);

  // Interactive Origin / Destination Search Inputs
  const [activeField, setActiveField] = useState<'origin' | 'destination' | null>(null);
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const nodeMap = useMemo(() => new Map(catalog.nodes.map((n) => [n.id, n])), [catalog.nodes]);

  const currentOriginLabel = useMemo(() => {
    const nd = nodeMap.get(trip.originNodeId);
    if (!nd) return mode === 'story' ? trip.booking.originLabelStory : trip.booking.originLabelAnatomy;
    return mode === 'story' ? nd.storyNameZh : nd.nameZh;
  }, [mode, nodeMap, trip.booking.originLabelAnatomy, trip.booking.originLabelStory, trip.originNodeId]);

  const currentDestLabel = useMemo(() => {
    const nd = nodeMap.get(trip.destinationNodeId);
    if (!nd) return mode === 'story' ? trip.booking.targetLabelStory : trip.booking.targetLabelAnatomy;
    return mode === 'story' ? nd.storyNameZh : nd.nameZh;
  }, [mode, nodeMap, trip.booking.targetLabelAnatomy, trip.booking.targetLabelStory, trip.destinationNodeId]);

  // Keep input values synced with active trip when not actively typing
  useEffect(() => {
    if (activeField !== 'origin') setOriginText(currentOriginLabel);
  }, [activeField, currentOriginLabel]);

  useEffect(() => {
    if (activeField !== 'destination') setDestText(currentDestLabel);
  }, [activeField, currentDestLabel]);

  const searchResults = useMemo(() => {
    if (!activeField) return [];
    const raw = activeField === 'origin' ? originText : destText;
    const current = activeField === 'origin' ? currentOriginLabel : currentDestLabel;
    return searchAnatomicalNodes(raw.trim() === current ? '' : raw.trim(), 18).results;
  }, [activeField, currentDestLabel, currentOriginLabel, destText, originText]);

  const nameOf = (id:SubstanceId) => isSpecial(id) ? lines[id].name :
    shortNames[id] ?? catalog.substances.find(sub=>sub.id===id)?.nameZh ?? id;
  const riderIcon = (id:SubstanceId) => isSpecial(id) ? <Rider id={id} size={26}/> :
    <span aria-hidden="true">{SUBSTANCE_EMOJI[id]}</span>;
  const riderName = nameOf(trip.substanceId);
  const closeList = () => {setDrawerCollapsed(true); onFocusOverview();};
  const chooseRider = (id:SubstanceId) => {
    if (trip.substanceId !== id) onPlanPointToPoint(trip.originNodeId,trip.destinationNodeId,id);
    else onDismissError();
    closeList();
  };
  const infoButton = (id:SubstanceId) => (
    <button className="rider-info" aria-label={'查看'+nameOf(id)+'介绍'} aria-haspopup="dialog"
      onClick={()=>{sfx.tap();setInfoId(id);}}><Info size={16}/></button>
  );
  const filteredPresets = catalog.presets.filter(p => packFilter === 'all' ||
    packFilter === riderInfo[p.substanceId].group);
  const showRoutes = !drawerCollapsed && tab==='presets';
  const featuredRides = useMemo(() => showRoutes ? passengers.map(id=>({
    id, base:expressTrip(id,false,'clear')!
  })) : [], [showRoutes]);
  const filteredOrgans = catalog.organs.filter((o) => regionFilter === 'all' || o.region === regionFilter);
  const dist = formatDistance(trip.geometry.totalCm);

  const handleSelectSearchNode = (item: SearchNodeResult) => {
    sfx.tap();
    const field = activeField;
    setActiveField(null);
    if (field === 'origin') {
      onPlanPointToPoint(item.nodeId, trip.destinationNodeId, trip.substanceId);
    } else if (field === 'destination') {
      onPlanPointToPoint(trip.originNodeId, item.nodeId, trip.substanceId);
    }
  };

  const handleDigit = (d: string) => {
    sfx.tap();
    if (d === 'del') {
      setDigits((prev) => prev.slice(0, -1));
      return;
    }
    if (digits.length >= 6) return;
    const next = [...digits, d];
    setDigits(next);
    if (next.length === 6) {
      setPayStep('success');
      sfx.paySuccess();
      setTimeout(() => {
        setDigits([]);
        setPayStep('method');
        onPaymentComplete();
      }, 650);
    }
  };

  const summaryTags = useMemo(() => {
    const s = trip.routeSummary;
    if (!s) return [];
    const tags: Array<{ text: string; bg: string; color: string }> = [];
    tags.push({text: riderName + (trip.poolWith?' + '+trip.poolWith:''), bg:'#e6f0ff',color:'#185ac2'});
    if (trip.poolWith) tags.push({text:'拼车七五折',bg:'#dcfce7',color:'#116646'});
    if (isMini) {
      if (!trip.poolWith) tags.push(s.passesPulmonaryLoop
        ? {text:'经肺循环',bg:'#e0f2fe',color:'#0369a1'}
        : {text:s.vesselCount+' 段血管',bg:'#f1f5f9',color:'#334155'});
      return tags;
    }
    if (s.passesLiverFirstPass) {
      tags.push({ text: '过肝首过安检', bg: '#f3e8ff', color: '#7e22ce' });
    } else {
      tags.push({ text: '绕过肝脏首过', bg: '#ecfdf5', color: '#047857' });
    }
    if (s.passesPulmonaryLoop) {
      tags.push({ text: '经肺泡换气', bg: '#e0f2fe', color: '#0369a1' });
    }
    if (s.passesCoronary) {
      tags.push({ text: '冠状动脉灌注', bg: '#fef3c7', color: '#b45309' });
    }
    if (s.passesBrainBBB) {
      tags.push({ text: '血脑屏障站', bg: '#ede9fe', color: '#6d28d9' });
    }
    if (s.isRoundTrip) {
      tags.push({ text: '全身闭环往返', bg: '#ffe4e6', color: '#be123c' });
    }
    tags.push({ text: `跨 ${s.vesselCount} 段血管`, bg: '#f1f5f9', color: '#334155' });
    return tags;
  }, [trip.routeSummary, riderName, trip.poolWith]);

  return (
    <>
      {/* Top Floating Brand + Interactive Origin / Destination Planner */}
      {phase === 'booking' && (
        <div ref={planner} className={isMini ? "booking-panel" : "booking-panel web-planner"}
          style={{
            position: 'fixed',
            top: 10,
            left: 12,
            right: 12,
            maxWidth: 540,
            margin: '0 auto',
            zIndex: 50,
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
            pointerEvents: 'none',
          }}
        >
          {/* Brand + Quick controls row */}
          <div className={isMini ? 'mini-toolbar' : undefined} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6, pointerEvents: 'auto' }}>
            <div className="app-brand">
              <strong>血管打车</strong>
              <span className="app-version">v{isMini ? release.version : appVersion}</span>
              <span className="atlas-counts">
                {catalog.atlasStats.nodeCount}站·{catalog.atlasStats.edgeCount}血管
              </span>
            </div>
            {isMini && <div className="asa-top" ref={authorTop} />}
            {!isMini && (
              <a
                className="github-link"
                href="https://github.com/Asa12138/VeinRouteX"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="返回 GitHub 仓库（新标签页）"
                title="返回 GitHub 仓库"
              >
                <Github size={16} aria-hidden="true" />
                <span>GitHub</span>
              </a>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginLeft: 'auto', whiteSpace: 'nowrap' }}>
              <button
                onClick={onToggleMode}
                style={{
                  padding: '5px 10px',
                  borderRadius: 999,
                  background: mode === 'story' ? 'rgba(47, 123, 255, 0.92)' : 'rgba(167, 123, 250, 0.92)',
                  color: '#ffffff',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                {mode === 'story' ? '科普梗' : '严谨解剖'}
              </button>
              <button
                onClick={() => {
                  sfx.tap();
                  setShowLayerMenu((v) => !v);
                }}
                title="血管与器官图层"
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  background: showLayerMenu ? '#2563eb' : 'rgba(18, 26, 44, 0.9)',
                  border: '1px solid rgba(148, 175, 228, 0.22)',
                  color: '#dbeafe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Layers size={14} />
              </button>
              <button
                onClick={onTogglePresentation}
                title="演示模式 · 隐藏导航事件卡，减小跟车倾角 (F)"
                aria-label="演示模式"
                aria-pressed={presentationMode}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  background: presentationMode ? '#2563eb' : 'rgba(18, 26, 44, 0.9)',
                  border: '1px solid rgba(148, 175, 228, 0.22)',
                  color: '#dbeafe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Presentation size={14} />
              </button>
              <button
                onClick={onToggleSound}
                title={soundLabels[soundMode] + '，点击切换为' + soundLabels[nextSound[soundMode]]}
                aria-label={soundLabels[soundMode] + '，点击切换为' + soundLabels[nextSound[soundMode]]}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 999,
                  background: 'rgba(18, 26, 44, 0.9)',
                  border: '1px solid rgba(148, 175, 228, 0.22)',
                  color: soundMode !== 'mute' ? '#93c5fd' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {soundMode === 'voice' ? <Volume2 size={14} /> : soundMode === 'effects' ? <Volume1 size={14} /> : <VolumeX size={14} />}
              </button>
            </div>
          </div>

          {/* Collapsible Layer Control Popover */}
          {showLayerMenu && (
            <div
              className="animate-float-in"
              style={{
                pointerEvents: 'auto',
                borderRadius: 16,
                background: 'rgba(14, 21, 37, 0.96)',
                border: '1px solid rgba(140, 178, 255, 0.28)',
                padding: '10px 12px',
                color: '#e2ecff',
                boxShadow: '0 14px 36px rgba(0,0,0,0.52)',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, fontWeight: 700 }}>
                <span>全人体解剖图层（基于 HuBMAP HRA-VCCF {catalog.atlasStats.vccfVesselCount} 血管参考）</span>
                <button
                  onClick={() => setShowLayerMenu(false)}
                  style={{ background: 'transparent', color: '#94a3b8', display: 'flex' }}
                >
                  <X size={14} />
                </button>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {(
                  [
                    { k: 'arteries', label: '动脉网（红）', dot: '#d9536f' },
                    { k: 'veins', label: '静脉网（蓝）', dot: '#5582c4' },
                    { k: 'portal', label: '肝门静脉（紫）', dot: '#a875e8' },
                    { k: 'organs', label: '18+ 脏器', dot: '#34d399' },
                    { k: 'labels', label: '地标标注', dot: '#fbbf24' },
                    { k: 'skeleton', label: '骨骼轮廓', dot: '#94a3b8' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.k}
                    onClick={() => {
                      sfx.tap();
                      onToggleLayer(item.k);
                    }}
                    style={{
                      padding: '5px 10px',
                      borderRadius: 999,
                      fontSize: 11.5,
                      fontWeight: 700,
                      background: layers[item.k] ? 'rgba(47, 123, 255, 0.28)' : 'rgba(255,255,255,0.06)',
                      border: layers[item.k] ? '1px solid rgba(96, 165, 250, 0.6)' : '1px solid rgba(255,255,255,0.1)',
                      color: layers[item.k] ? '#ffffff' : '#94a3b8',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                    }}
                  >
                    <span style={{ width: 7, height: 7, borderRadius: '50%', background: item.dot }} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Map Pick Mode Helper Banner */}
          {pickMode && (
            <div
              className="animate-float-in"
              style={{
                pointerEvents: 'auto',
                borderRadius: 14,
                background: pickMode === 'origin' ? 'rgba(22, 163, 74, 0.95)' : 'rgba(220, 38, 38, 0.95)',
                color: '#ffffff',
                padding: '8px 12px',
                fontSize: 12.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxShadow: '0 10px 26px rgba(0,0,0,0.42)',
              }}
            >
              <span>
                🎯 请直接点击人体地图上的任意器官或血管站，设为【{pickMode === 'origin' ? '起点' : '目的地'}】
              </span>
              <button
                onClick={() => onSetPickMode(null)}
                style={{
                  padding: '3px 8px',
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.22)',
                  color: '#ffffff',
                  fontSize: 11.5,
                  fontWeight: 700,
                }}
              >
                取消
              </button>
            </div>
          )}

          {/* Gaode-style Interactive Free-Input Origin & Destination Card */}
          <div
            style={{
              pointerEvents: 'auto',
              borderRadius: 18,
              background: 'rgba(255, 255, 255, 0.98)',
              color: '#111827',
              padding: '10px 12px',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {/* Swap Button */}
              <button
                onClick={() => {
                  sfx.tap();
                  setActiveField(null);
                  onSwapEndpoints();
                }}
                title="互换起点与终点（查看反向生理回流路径）"
                style={{
                  width: 30,
                  height: 54,
                  borderRadius: 10,
                  background: '#f1f5f9',
                  color: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <ArrowUpDown size={15} />
              </button>

              {/* Two Editable Inputs */}
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 5, minWidth: 0 }}>
                {/* Origin Input */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '4px 8px',
                    borderRadius: 10,
                    background: activeField === 'origin' ? '#eff6ff' : '#f8fafc',
                    border: activeField === 'origin' ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                  }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#1ec973', flexShrink: 0 }} />
                  <input
                    type="text"
                    value={originText}
                    onFocus={() => {
                      setActiveField('origin');
                      onSetPickMode(null);
                    }}
                    onChange={(e) => setOriginText(e.target.value)}
                    onKeyDown={(e) => {
                      if (!e.nativeEvent.isComposing && e.key === 'Enter' && searchResults.length > 0) {
                        e.preventDefault();
                        handleSelectSearchNode(searchResults[0]);
                      }
                    }}
                    placeholder="输入起点：小肠 / 左脚大脚趾 / 舌下 / 胃 / 右臂..."
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontSize: 13,
                      fontWeight: 700,
                      color: '#0f172a',
                    }}
                  />
                  {activeField === 'origin' && originText && (
                    <button
                      onClick={() => setOriginText('')}
                      style={{ background: 'transparent', color: '#94a3b8', display: 'flex', padding: 2 }}
                    >
                      <X size={13} />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      sfx.tap();
                      setActiveField(null);
                      setDrawerCollapsed(true);
                      onSetPickMode(pickMode === 'origin' ? null : 'origin');
                    }}
                    title="在人体地图上点选起点"
                    style={{
                      background: pickMode === 'origin' ? '#16a34a' : '#e2e8f0',
                      color: pickMode === 'origin' ? '#ffffff' : '#475569',
                      borderRadius: 6,
                      padding: '3px 6px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      flexShrink: 0,
                    }}
                  >
                    <Crosshair size={11} />
                    <span>点图</span>
                  </button>
                </div>

                {/* Destination Input */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 7,
                    padding: '4px 8px',
                    borderRadius: 10,
                    background: activeField === 'destination' ? '#fef2f2' : '#f8fafc',
                    border: activeField === 'destination' ? '1.5px solid #ef4444' : '1px solid #e2e8f0',
                  }}
                >
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#ef3b48', flexShrink: 0 }} />
                  <input
                    type="text"
                    value={destText}
                    onFocus={() => {
                      setActiveField('destination');
                      onSetPickMode(null);
                    }}
                    onChange={(e) => setDestText(e.target.value)}
                    onKeyDown={(e) => {
                      if (!e.nativeEvent.isComposing && e.key === 'Enter' && searchResults.length > 0) {
                        e.preventDefault();
                        handleSelectSearchNode(searchResults[0]);
                      }
                    }}
                    placeholder="输入终点：太阳穴 / 冠状动脉 / 右手食指 / 眼睛 / 痛风..."
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontSize: 13,
                      fontWeight: 700,
                      color: '#0f172a',
                    }}
                  />
                  {activeField === 'destination' && destText && (
                    <button
                      onClick={() => setDestText('')}
                      style={{ background: 'transparent', color: '#94a3b8', display: 'flex', padding: 2 }}
                    >
                      <X size={13} />
                    </button>
                  )}
                  <button
                    onClick={() => {
                      sfx.tap();
                      setActiveField(null);
                      setDrawerCollapsed(true);
                      onSetPickMode(pickMode === 'destination' ? null : 'destination');
                    }}
                    title="在人体地图上点选终点"
                    style={{
                      background: pickMode === 'destination' ? '#dc2626' : '#e2e8f0',
                      color: pickMode === 'destination' ? '#ffffff' : '#475569',
                      borderRadius: 6,
                      padding: '3px 6px',
                      fontSize: 10.5,
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      flexShrink: 0,
                    }}
                  >
                    <Crosshair size={11} />
                    <span>点图</span>
                  </button>
                </div>
              </div>

              {/* Right Quick Actions: Random + Overview */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0 }}>
                <button
                  onClick={() => {
                    sfx.tap();
                    setActiveField(null);
                    onRandomTrip();
                  }}
                  title="随机盲盒：随机抽全身起点与终点"
                  style={{
                    padding: '5px 8px',
                    borderRadius: 9,
                    background: '#fff7ed',
                    border: '1px solid #fed7aa',
                    color: '#c2410c',
                    fontSize: 11,
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <Dices size={13} />
                  <span>盲盒</span>
                </button>
                <button
                  onClick={() => {
                    sfx.tap();
                    setActiveField(null);
                    if (window.innerWidth < 900) setDrawerCollapsed(true);
                  onFocusOverview();
                  }}
                  title="全身全景"
                  style={{
                    padding: '5px 8px',
                    borderRadius: 9,
                    background: '#f1f5f9',
                    color: '#2563eb',
                    fontSize: 11,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                >
                  <Compass size={13} />
                  <span>全景</span>
                </button>
              </div>
            </div>

            {/* Search Autocomplete Dropdown */}
            {activeField && (
              <div
                style={{
                  borderTop: '1px solid #e2e8f0',
                  paddingTop: 8,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 11.5, color: '#64748b' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700 }}>
                    <Search size={12} />
                    <span>
                      搜索全人体 100+ 器官/血管（支持中文、英文、症状如“痛风”“牙疼”“心梗”“胃疼”）
                    </span>
                  </span>
                  <button
                    onClick={() => setActiveField(null)}
                    style={{ background: 'transparent', color: '#2563eb', fontWeight: 700, fontSize: 11.5 }}
                  >
                    收起
                  </button>
                </div>

                <div style={{ maxHeight: 230, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {searchResults.length === 0 && (
                    <div style={{ padding: '12px 6px', fontSize: 12, color: '#64748b', textAlign: 'center' }}>
                      没有找到匹配部位，试试搜「大脚趾」「冠状动脉」「胃」「脾脏」「眼睛」「舌下」「右肾」
                    </div>
                  )}
                  {searchResults.map((item) => (
                    <button
                      key={item.nodeId}
                      onClick={() => handleSelectSearchNode(item)}
                      style={{
                        textAlign: 'left',
                        padding: '7px 9px',
                        borderRadius: 10,
                        background: '#f8fafc',
                        border: '1px solid #e6ebf2',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                            {mode === 'story' ? item.storyNameZh : item.nameZh}
                          </span>
                          <span style={{ fontSize: 11, color: '#64748b' }}>
                            {mode === 'story' ? item.nameZh : item.nameEn}
                          </span>
                          {item.matchedAlias && (
                            <span
                              style={{
                                fontSize: 10,
                                padding: '1px 5px',
                                borderRadius: 5,
                                background: '#fef3c7',
                                color: '#b45309',
                                fontWeight: 700,
                              }}
                            >
                              匹配:{item.matchedAlias}
                            </span>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
                        {item.region && (
                          <span
                            style={{
                              fontSize: 10,
                              padding: '2px 6px',
                              borderRadius: 6,
                              background: '#e0f2fe',
                              color: '#0369a1',
                              fontWeight: 700,
                            }}
                          >
                            {REGION_ZH[item.region] ?? item.region}
                          </span>
                        )}
                        <span
                          style={{
                            fontSize: 10.5,
                            fontWeight: 800,
                            color: activeField === 'origin' ? '#16a34a' : '#dc2626',
                          }}
                        >
                          设为{activeField === 'origin' ? '起点' : '终点'}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Quick Passenger / Substance Selector + Route Physiology Summary */}
            {!activeField && (
              <>
                {/* Live Physiological Route Summary Badges */}
                {summaryTags.length > 0 && (
                  <div className={isMini ? 'mini-summary' : undefined} style={{ display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
                    {summaryTags.map((t) => (
                      <span
                        key={t.text}
                        style={{
                          fontSize: 10.5,
                          fontWeight: 700,
                          padding: '2px 7px',
                          borderRadius: 6,
                          background: t.bg,
                          color: t.color,
                        }}
                      >
                        {t.text}
                      </span>
                    ))}
                    <span style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginLeft: 'auto' }}>
                      {dist.value}
                      {dist.unit} · {trip.geometry.totalTauS}秒
                    </span>
                  </div>
                )}

                {/* Unsupported Guardrail Alert */}
                {isMini && unsupportedError && (
                  <div role="alert" className="route-warning">
                    <ShieldAlert size={17}/>
                    <div><b>{unsupportedError.title}</b>
                      <div>{mode==='story'?unsupportedError.explanationStory:unsupportedError.explanationAnatomy}</div>
                    </div>
                    <button aria-label="关闭提示" onClick={onDismissError}><X size={17}/></button>
                  </div>
                )}
                {!isMini && unsupportedError && (
                  <div
                    style={{
                      borderRadius: 12,
                      background: '#fff5f5',
                      border: '1px solid #fecaca',
                      padding: '8px 10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 5,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, color: '#b91c1c', fontWeight: 800, fontSize: 12.5 }}>
                      <ShieldAlert size={14} />
                      <span>生理安检提示：{unsupportedError.title}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#7f1d1d', lineHeight: 1.45 }}>
                      {mode === 'story' ? unsupportedError.explanationStory : unsupportedError.explanationAnatomy}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        onClick={() => {
                          sfx.tap();
                          onPlanPointToPoint(trip.originNodeId, trip.destinationNodeId, 'iv_tracer');
                        }}
                        style={{
                          padding: '3px 8px',
                          borderRadius: 7,
                          background: '#2563eb',
                          color: '#ffffff',
                          fontSize: 11,
                          fontWeight: 700,
                        }}
                      >
                        改乘通用血浆示踪车继续 →
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* Bottom Collapsible Ride-Hailing & Whole-Body Organ Explorer Drawer */}
      {phase === 'booking' && (
        <div ref={drawer} data-open={!drawerCollapsed} className="booking-panel booking-drawer"
          style={{
            position: 'fixed',
            left: 12,
            right: 12,
            bottom: isMini && drawerCollapsed ? 4 : 10,
            maxWidth: 540,
            margin: '0 auto',
            zIndex: 45,
            borderRadius: 22,
            background: 'rgba(255, 255, 255, 0.98)',
            color: '#111827',
            boxShadow: '0 -10px 42px rgba(0, 0, 0, 0.45)',
            padding: drawerCollapsed ? '10px 14px 12px' : '10px 14px 14px',
            display: 'flex',
            flexDirection: 'column',
            gap: 9,
            maxHeight: drawerCollapsed ? 'none' : '54%',
          }}
        >
          {/* Drawer Header: Tabs + Collapse Toggle */}
          <div className="taxi-tabs">
            <div className="rider-tab">
              <button aria-expanded={!drawerCollapsed && tab==='riders'} onClick={()=>{
                sfx.tap(); setTab('riders'); setDrawerCollapsed(tab==='riders' && !drawerCollapsed);
              }}>乘客身份</button>
              {infoButton(trip.substanceId)}
            </div>
            {(['presets','organs'] as const).map(id=>
              <button key={id} aria-expanded={!drawerCollapsed && tab===id} onClick={()=>{
                sfx.tap(); setTab(id); setDrawerCollapsed(tab===id && !drawerCollapsed);
              }}>
                {id==='presets'?<Car size={15}/>:<MapIcon size={15}/>}
                {id==='presets'?'精选路线':'器官图鉴'}
              </button>)}
            <button aria-label={drawerCollapsed?'展开列表':'收起列表'} onClick={()=>setDrawerCollapsed(v=>!v)}>
              {drawerCollapsed?<ChevronUp size={18}/>:<ChevronDown size={18}/>}
            </button>
          </div>

          {/* Drawer Body */}
          {!drawerCollapsed && (
            <>
              {tab === 'riders' ? (
                <div className="rider-grid" style={{overflowY:'auto'}}>
                  {[...catalog.substances.map(sub=>sub.id),...passengers].map(id=>
                    <div className="rider-item" key={id}>
                      <button className="rider-pick" aria-pressed={id===trip.substanceId} onClick={()=>chooseRider(id)}>
                        {riderIcon(id)}{nameOf(id)}
                      </button>
                      {infoButton(id)}
                    </div>)}
                </div>
              ) : tab === 'presets' ? (
                <>
                  <div className="drawer-filter route-filter" style={{ display: 'flex', gap: 5 }}>
                    {[
                      { id: 'all', label: '全部 '+(catalog.presets.length+passengers.length) },
                      ...routeGroups.map(id=>({id,label:id})),
                    ].map((f) => (
                      <button
                        key={f.id}
                        aria-pressed={packFilter===f.id} onClick={() => setPackFilter(f.id as typeof packFilter)}
                        style={{
                          padding: '3.5px 9px',
                          borderRadius: 8,
                          fontSize: 11,
                          fontWeight: 700,
                          background: packFilter === f.id ? '#1e293b' : '#f1f5f9',
                          color: packFilter === f.id ? '#ffffff' : '#64748b',
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <div key={packFilter} className="route-list" style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7, paddingRight: 2 }}>
                    {featuredRides.filter(({id})=>packFilter==='all'||riderInfo[id].group===packFilter).map(({id,base})=>
                      <button className="special-route" key={id} aria-pressed={trip.substanceId===id && trip.originNodeId===lines[id].from && trip.destinationNodeId===lines[id].to}
                        onClick={()=>{sfx.tap();onBookExpress(base);closeList();}}>
                        <Rider id={id} size={36}/>
                        <span>{featuredNames[id]}<small>{lines[id].route}</small></span>
                        <RouteFare cost={base.booking.atpCost} shared={!!trip.poolWith}/>
                      </button>)}
                    {filteredPresets.map((p) => {
                      const selected = trip.presetId === p.id;
                      const pDist = formatDistance(p.totalCm);
                      return (
                        <button
                          key={p.id}
                          onClick={() => {
                            sfx.tap();
                            onSelectPreset(p.id);
                            closeList();
                          }}
                          style={{
                            textAlign: 'left',
                            borderRadius: 14,
                            border: selected ? '2px solid #2563eb' : '1.5px solid #e6ebf2',
                            background: selected ? '#f2f7ff' : '#fafbfd',
                            padding: '8px 11px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <div
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: 11,
                              background: p.accentColor,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 16,
                              flexShrink: 0,
                            }}
                          >
                            {SUBSTANCE_EMOJI[p.substanceId] ?? '🚗'}
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                              <span style={{ fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
                                {mode === 'story' ? p.titleStory : p.titleAnatomy}
                              </span>
                              {p.badge && (
                                <span
                                  style={{
                                    fontSize: 10,
                                    fontWeight: 700,
                                    padding: '1.5px 6px',
                                    borderRadius: 6,
                                    background: p.featured ? '#fff0d6' : '#e8f1ff',
                                    color: p.featured ? '#b45309' : '#2563eb',
                                  }}
                                >
                                  {p.badge}
                                </span>
                              )}
                            </div>
                            <div
                              style={{
                                fontSize: 11.5,
                                color: '#64748b',
                                marginTop: 2,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {mode === 'story' ? p.subtitleStory : p.subtitleAnatomy} · {pDist.value}
                              {pDist.unit} · {p.totalTauS}秒
                            </div>
                          </div>
                          <RouteFare cost={p.atpCost} shared={!!trip.poolWith}/>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  {/* Whole-Body Organ Explorer by Region */}
                  <div className="drawer-filter organ-filter" style={{ flexShrink:0, display: 'flex', gap: 4, overflowX: 'auto', paddingBottom: 2 }}>
                    {(['all', 'head', 'neck', 'thorax', 'abdomen', 'pelvis', 'upper_limb', 'lower_limb'] as const).map((r) => (
                      <button
                        key={r}
                        onClick={() => setRegionFilter(r)}
                        style={{
                          padding: '3.5px 8px',
                          borderRadius: 8,
                          fontSize: 11,
                          fontWeight: 700,
                          background: regionFilter === r ? '#1e293b' : '#f1f5f9',
                          color: regionFilter === r ? '#ffffff' : '#64748b',
                          flexShrink: 0,
                        }}
                      >
                        {REGION_ZH[r]}
                      </button>
                    ))}
                  </div>
                  <div className="organ-list" key={regionFilter} style={{ overflowY: 'auto', display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 7, paddingRight: 2 }}>
                    {filteredOrgans.map((org) => (
                      <div
                        key={org.id}
                        style={{
                          borderRadius: 13,
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          padding: '8px 10px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 6,
                        }}
                      >
                        <button
                          onClick={() => {
                            sfx.tap();
                            onFlyToOrgan(org.id);
                          }}
                          style={{ textAlign: 'left', background: 'transparent', padding: 0 }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span aria-hidden="true" style={{fontSize:18}}>{organEmoji[org.id.replace(/^(left|right)_/, '')] ?? '🧬'}</span>
                            <span style={{ fontSize: 13, fontWeight: 800, color: '#0f172a' }}>{org.nameZh}</span>
                          </div>
                          <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 2, fontFamily: 'monospace' }}>
                            {org.uberonId}
                          </div>
                        </button>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button
                            onClick={() => {
                              sfx.tap();
                              onPlanPointToPoint(org.primaryNodeId, trip.destinationNodeId, trip.substanceId);
                            }}
                            style={{
                              flex: 1,
                              padding: '3.5px 0',
                              borderRadius: 7,
                              background: '#dcfce7',
                              color: '#166534',
                              fontSize: 11,
                              fontWeight: 800,
                            }}
                          >
                            设为起点
                          </button>
                          <button
                            onClick={() => {
                              sfx.tap();
                              onPlanPointToPoint(trip.originNodeId, org.primaryNodeId, trip.substanceId);
                            }}
                            style={{
                              flex: 1,
                              padding: '3.5px 0',
                              borderRadius: 7,
                              background: '#fee2e2',
                              color: '#991b1b',
                              fontSize: 11,
                              fontWeight: 800,
                            }}
                          >
                            设为终点
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </>
          )}

          {/* Primary Call Taxi CTA */}
          <div className="taxi-actions" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button className="pool" aria-pressed={!!trip.poolWith} title={'与'+companionFor(trip.substanceId)+'拼车，车费七五折'}
              onClick={()=>{sfx.tap();onTogglePool();}}>
              <Users size={16}/>{trip.poolWith?'已拼车':'拼车'}
            </button>
            <button
              onClick={() => {
                sfx.orderPlaced();
                onStartOrder(false);
              }}
              style={{
                flex: 1,
                height: 44,
                borderRadius: 999,
                background: 'linear-gradient(90deg, #2b70f6 0%, #3b82f6 100%)',
                color: '#ffffff',
                fontSize: 14.5,
                fontWeight: 800,
                boxShadow: '0 8px 20px rgba(43, 112, 246, 0.35)',
              }}
            >
              叫车 · {trip.booking.atpCost} ATP
            </button>
            <button
              onClick={() => {
                sfx.driverAccepted();
                onStartOrder(true);
              }}
              title="跳过支付直接发车"
              style={{
                height: 44,
                padding: '0 14px',
                borderRadius: 999,
                background: '#eef4ff',
                color: '#2563eb',
                fontSize: 13,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: 4,
              }}
            >
              <Zap size={14} />
              <span>直发</span>
            </button>
          </div>
          <button className="notice-link" onClick={() => {
            if (typeof notice.current?.showModal === 'function') notice.current.showModal();
            else window.alert(catalog.disclaimer);
          }}>
            仅供科普参考与娱乐，请查阅专业资料 <strong>免责声明 ›</strong>
          </button>
          {isMini && <div className="asa-slot" ref={authorBottom} data-expanded={!drawerCollapsed} />}
          {infoId && <dialog ref={details} className="notice-dialog rider-dialog" aria-labelledby="rider-title"
            onKeyDown={e=>e.stopPropagation()} onClose={()=>setInfoId(null)}>
            <header>{riderIcon(infoId)}<h3 id="rider-title">{nameOf(infoId)}</h3>
              <small>{riderInfo[infoId].group}</small>
            </header>
            <p>{riderInfo[infoId].intro}</p>
            <div className="rider-companion"><Users size={16}/>可以与{companionFor(infoId)}拼车</div>
            <button onClick={()=>setInfoId(null)}>知道了</button>
          </dialog>}
          <dialog ref={notice} className="notice-dialog" aria-label="免责声明">
            <h3>免责声明</h3>
            <p>{catalog.disclaimer}</p>
            <strong>延伸阅读</strong>
            {Object.values(catalog.evidences).filter(e => ['circulation', 'heart', 'hra-vccf'].includes(e.id)).map(e => (
              isMini ? <p key={e.id}>{e.source} · {e.title}</p> :
              <a key={e.id} href={e.url} target="_blank" rel="noopener noreferrer">{e.source} · {e.title} ↗</a>
            ))}
            <button onClick={() => notice.current?.close()}>关闭</button>
          </dialog>
        </div>
      )}

      {/* Interactive ATP Payment Modal (微血支付 / 脂付宝 + 6-digit keypad) */}
      {phase === 'paying' && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 70,
            background: 'rgba(4, 8, 18, 0.64)',
            animation: 'shadeIn 0.26s cubic-bezier(0.22, 1, 0.36, 1)',
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'center',
            padding: 12,
          }}
        >
          <div
            className="animate-float-in"
            style={{
              width: '100%',
              maxWidth: 440,
              borderRadius: 28,
              background: '#ffffff',
              color: '#111827',
              padding: '20px 20px 22px',
              boxShadow: '0 -10px 44px rgba(0, 0, 0, 0.48)',
            }}
          >
            {payStep === 'method' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 17, fontWeight: 800 }}>支付能量费</span>
                  <button
                    onClick={() => {
                      setDigits([]);
                      onCancelPayment();
                    }}
                    style={{ background: 'transparent', color: '#2563eb', fontSize: 14, fontWeight: 600 }}
                  >
                    取消
                  </button>
                </div>

                <div style={{ textAlign: 'center', margin: '18px 0' }}>
                  <div style={{ fontSize: 13, color: '#64748b' }}>
                    {trip.booking.vehicleTier} · {mode === 'story' ? trip.titleStory : trip.titleAnatomy}
                  </div>
                  <div className="tabular-nums" style={{ marginTop: 4, fontSize: 42, fontWeight: 900, color: '#0f172a' }}>
                    {trip.booking.atpCost} <span style={{ fontSize: 18 }}>ATP</span>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', borderTop: '1px solid #eef1f6' }}>
                  {[
                    {
                      id: 'weixue' as const,
                      name: '微血支付',
                      sub: '线粒体余额充足（剩余 4.2 万 ATP）',
                      bg: '#19b963',
                      emoji: '🩸',
                    },
                    {
                      id: 'zhifubao' as const,
                      name: '脂付宝',
                      sub: '脂溶性过膜专用 · 零手续费',
                      bg: '#1677ff',
                      emoji: '🫧',
                    },
                  ].map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => {
                        sfx.tap();
                        setPayMethod(opt.id);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '14px 4px',
                        borderBottom: '1px solid #eef1f6',
                        background: 'transparent',
                        textAlign: 'left',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div
                          style={{
                            width: 40,
                            height: 40,
                            borderRadius: 11,
                            background: opt.bg,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: 20,
                          }}
                        >
                          {opt.emoji}
                        </div>
                        <div>
                          <div style={{ fontSize: 15, fontWeight: 700, color: '#0f172a' }}>{opt.name}</div>
                          <div style={{ fontSize: 12, color: '#64748b', marginTop: 1 }}>{opt.sub}</div>
                        </div>
                      </div>
                      <div
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: '50%',
                          border: payMethod === opt.id ? '6px solid #2563eb' : '2px solid #cbd5e1',
                        }}
                      />
                    </button>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                  <button
                    onClick={() => {
                      sfx.tap();
                      setDigits([]);
                      setPayStep('keypad');
                    }}
                    style={{
                      flex: 1,
                      height: 48,
                      borderRadius: 999,
                      background: payMethod === 'weixue' ? '#18b861' : '#1677ff',
                      color: '#ffffff',
                      fontSize: 15,
                      fontWeight: 800,
                    }}
                  >
                    用{payMethod === 'weixue' ? '微血支付' : '脂付宝'}付款
                  </button>
                  <button
                    onClick={() => {
                      sfx.paySuccess();
                      onPaymentComplete();
                    }}
                    style={{
                      height: 48,
                      padding: '0 14px',
                      borderRadius: 999,
                      background: '#f1f5f9',
                      color: '#334155',
                      fontSize: 13,
                      fontWeight: 700,
                    }}
                  >
                    免密
                  </button>
                </div>
                <div style={{ textAlign: 'center', marginTop: 10, fontSize: 11.5, color: '#94a3b8' }}>
                  这是模拟能量消耗，不会扣真血糖。
                </div>
              </>
            )}

            {payStep === 'keypad' && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 16, fontWeight: 800 }}>
                    {payMethod === 'weixue' ? '微血支付' : '脂付宝'}
                  </span>
                  <button
                    onClick={() => setPayStep('method')}
                    style={{ background: 'transparent', color: '#2563eb', fontSize: 13.5, fontWeight: 600 }}
                  >
                    返回
                  </button>
                </div>
                <div style={{ textAlign: 'center', marginTop: 10 }}>
                  <div className="tabular-nums" style={{ fontSize: 32, fontWeight: 900 }}>
                    {trip.booking.atpCost} ATP
                  </div>
                  <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 4 }}>
                    随便按 6 个数字就能付款，别输真血糖值
                  </div>
                </div>

                <div
                  style={{
                    margin: '14px 8px',
                    height: 50,
                    borderRadius: 12,
                    border: '1.5px solid #cbd5e1',
                    display: 'grid',
                    gridTemplateColumns: 'repeat(6, 1fr)',
                    overflow: 'hidden',
                  }}
                >
                  {Array.from({ length: 6 }, (_, i) => (
                    <div
                      key={i}
                      style={{
                        borderRight: i < 5 ? '1px solid #e2e8f0' : 'none',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {i < digits.length && (
                        <div style={{ width: 12, height: 12, borderRadius: '50%', background: '#0f172a' }} />
                      )}
                    </div>
                  ))}
                </div>

                <div
                  style={{
                    background: '#edf0f5',
                    borderRadius: 16,
                    padding: 8,
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 7,
                  }}
                >
                  {['1', '2', '3', '4', '5', '6', '7', '8', '9', '⚡', '0', 'del'].map((key) => (
                    <button
                      key={key}
                      onClick={() => {
                        if (key === '⚡') {
                          sfx.paySuccess();
                          setDigits([]);
                          setPayStep('method');
                          onPaymentComplete();
                        } else {
                          handleDigit(key);
                        }
                      }}
                      style={{
                        height: 46,
                        borderRadius: 10,
                        background: key === 'del' || key === '⚡' ? '#e2e8f0' : '#ffffff',
                        color: '#0f172a',
                        fontSize: key === '⚡' ? 13 : 20,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                      }}
                    >
                      {key === 'del' ? <Delete size={18} /> : key === '⚡' ? '免密' : key}
                    </button>
                  ))}
                </div>
              </>
            )}

            {payStep === 'success' && (
              <div style={{ padding: '28px 0', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
                <CheckCircle2 size={54} color="#18b861" />
                <div style={{ fontSize: 19, fontWeight: 800, color: '#0f172a' }}>ATP 支付成功</div>
                <div style={{ fontSize: 13, color: '#64748b' }}>正在为你呼叫 {trip.booking.driverName}…</div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Dispatching / Driver Approaching Floating Card */}
      {phase === 'dispatching' && (
        <div
          className="animate-float-in"
          style={{
            position: 'fixed',
            left: 12,
            right: 12,
            bottom: 16,
            maxWidth: 460,
            margin: '0 auto',
            zIndex: 55,
            borderRadius: 24,
            background: 'rgba(255, 255, 255, 0.98)',
            color: '#111827',
            padding: '16px 18px',
            boxShadow: '0 14px 40px rgba(0,0,0,0.45)',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 800, color: '#0f172a' }}>
                {dispatchProgress >= 0.98 ? '专车已到达上车点！' : `${trip.booking.driverName}已接单`}
              </div>
              <div style={{ fontSize: 12.5, color: '#475569', marginTop: 3 }}>
                {urged ? trip.booking.urgedNote : trip.booking.dispatchNote}
              </div>
            </div>
            <div
              style={{
                padding: '6px 10px',
                borderRadius: 12,
                background: '#eef4ff',
                color: '#2563eb',
                fontSize: 12,
                fontWeight: 800,
                flexShrink: 0,
              }}
            >
              {Math.max(0, Math.round((1 - dispatchProgress) * 100))}% 距上车点
            </div>
          </div>

          <div style={{ height: 6, borderRadius: 999, background: '#e2e8f0', overflow: 'hidden' }}>
            <div
              style={{
                width: `${Math.round(dispatchProgress * 100)}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #1ec973 0%, #2f7bff 100%)',
                transition: 'width 80ms linear',
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button
              onClick={onUrgeDriver}
              disabled={urged}
              style={{
                flex: 1,
                height: 42,
                borderRadius: 999,
                background: urged ? '#f1f5f9' : '#fff7ed',
                border: urged ? '1px solid #e2e8f0' : '1px solid #fed7aa',
                color: urged ? '#94a3b8' : '#c2410c',
                fontSize: 13.5,
                fontWeight: 700,
              }}
            >
              {urged ? '已催促 · 正在加速赶来' : '催一下司机'}
            </button>
            <button
              onClick={onSkipDispatch}
              style={{
                flex: 1,
                height: 42,
                borderRadius: 999,
                background: 'linear-gradient(90deg, #2b70f6 0%, #3b82f6 100%)',
                color: '#ffffff',
                fontSize: 13.5,
                fontWeight: 700,
              }}
            >
              立即上车出发 →
            </button>
          </div>
        </div>
      )}
    </>
  );
});
