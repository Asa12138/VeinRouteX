import { LiveRide } from '../minitool/ExpressPanel';
import { nextSound, soundLabels, type SoundMode } from '../utils/voice';
import React, { useMemo } from 'react';
import {
  Compass,
  GitBranch,
  LogOut,
  Maximize,
  Minus,
  Navigation,
  Plus,
  Pause,
  Play,
  Presentation,
  Receipt,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DisplayMode, ManeuverIconKind, ResolvedTrip } from '@vein-taxi/contracts';
import { TRAFFIC_COLOR } from '@vein-taxi/geometry';
import { navSidebar } from '../utils/camera';
import { MAX_SCALE, scaleFromSlider, sliderFromScale } from '../utils/navigation';
import { type createSimulationModel, formatDistance, formatSpeed } from '@vein-taxi/simulation';

interface NavigationOverlayProps {
  trip: ResolvedTrip;
  sim: ReturnType<typeof createSimulationModel>;
  viewport: { w: number; h: number };
  scale: number;
  minScale: number;
  onZoom: (scale: number) => void;
  onCleanPlayback: () => void;
  mode: DisplayMode;
  tau: number;
  isPlaying: boolean;
  isArrived: boolean;
  speedMultiplier: number;
  followCamera: boolean;
  showScatter: boolean;
  presentationMode: boolean;
  soundMode: SoundMode;
  onExit: () => void;
  onTogglePlay: () => void;
  onSeekTau: (tau: number) => void;
  onPrevStation: () => void;
  onNextStation: () => void;
  onCycleSpeed: () => void;
  onToggleFollow: () => void;
  onToggleScatter: () => void;
  onToggleMode: () => void;
  onTogglePresentation: () => void;
  onToggleSound: () => void;
  onOpenReceipt: () => void;
}

const ManeuverSvg: React.FC<{ kind: ManeuverIconKind; size?: number }> = ({ kind, size = 44 }) => {
  const s = {
    stroke: '#ffffff',
    strokeWidth: 9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  let body: React.ReactNode;
  switch (kind) {
    case 'left':
      body = (
        <>
          <path d="M60 86V44C60 34 54 28 44 28H24" {...s} />
          <path d="M36 14L20 28L36 42" {...s} />
        </>
      );
      break;
    case 'right':
      body = (
        <>
          <path d="M40 86V44C40 34 46 28 56 28H76" {...s} />
          <path d="M64 14L80 28L64 42" {...s} />
        </>
      );
      break;
    case 'keepRight':
      body = (
        <>
          <path d="M42 88V58L64 30V16" {...s} />
          <path d="M52 26L64 12L76 26" {...s} />
          <path d="M42 58L30 42" {...s} stroke="rgba(255,255,255,0.4)" />
        </>
      );
      break;
    case 'check':
      body = (
        <>
          <rect x="18" y="30" width="64" height="44" rx="8" {...s} strokeWidth={7} />
          <path d="M18 46H82" {...s} strokeWidth={6} />
          <path d="M34 60h8M50 60h16" {...s} strokeWidth={6} />
        </>
      );
      break;
    case 'loop':
      body = (
        <>
          <path d="M50 88V64" {...s} />
          <path d="M50 64C30 64 24 46 30 34C38 18 62 18 70 34C76 46 70 58 58 62" {...s} />
          <path d="M66 50L58 62L72 66" {...s} />
        </>
      );
      break;
    case 'boost':
      body = (
        <>
          <path d="M50 86V22" {...s} />
          <path d="M30 42L50 20L70 42" {...s} />
          <path d="M30 64L50 44L70 64" {...s} strokeWidth={7} stroke="rgba(255,255,255,0.55)" />
        </>
      );
      break;
    case 'walk':
      body = (
        <>
          <circle cx="54" cy="18" r="8" fill="#fff" />
          <path d="M52 32L42 56L54 66L50 88M42 56L30 86M48 40L66 50M48 40L34 48" {...s} strokeWidth={7} />
        </>
      );
      break;
    case 'arrive':
      body = (
        <>
          <path d="M50 88C50 88 76 62 76 42A26 26 0 1 0 24 42C24 62 50 88 50 88Z" {...s} strokeWidth={7.5} />
          <circle cx="50" cy="42" r="10" fill="#fff" />
        </>
      );
      break;
    default:
      body = (
        <>
          <path d="M50 88V20" {...s} />
          <path d="M28 40L50 18L72 40" {...s} />
        </>
      );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      {body}
    </svg>
  );
};

export const NavigationOverlay = React.memo<NavigationOverlayProps>(({
  trip,
  sim,
  viewport,
  scale,
  minScale,
  onZoom,
  onCleanPlayback,
  mode,
  tau,
  isPlaying,
  isArrived,
  speedMultiplier,
  followCamera,
  showScatter,
  presentationMode,
  soundMode,
  onExit,
  onTogglePlay,
  onSeekTau,
  onPrevStation,
  onNextStation,
  onCycleSpeed,
  onToggleFollow,
  onToggleScatter,
  onToggleMode,
  onTogglePresentation,
  onToggleSound,
  onOpenReceipt,
}) => {
  const totalCm = trip.geometry.totalCm;
  const totalTau = trip.geometry.totalTauS;
  const curDist = sim.distAt(tau);
  const remDist = formatDistance(Math.max(0, totalCm - curDist));
  const curSpeed = formatSpeed(tau > 0 && !isArrived ? sim.speedAt(tau) : 0);
  const eta = Math.max(0, totalTau - tau);
  const progressFrac = totalCm > 0 ? Math.min(1, Math.max(0, curDist / totalCm)) : 0;

  // Active maneuver
  let mi = trip.maneuvers.findIndex((m) => tau < m.untilTau);
  if (mi < 0) mi = Math.max(0, trip.maneuvers.length - 1);
  const man = trip.maneuvers[mi];
  const nextMan = trip.maneuvers[Math.min(trip.maneuvers.length - 1, mi + 1)];
  const toNext = man ? formatDistance(Math.max(0, sim.distAt(man.untilTau) - curDist)) : { value: '0', unit: '厘米' };

  // Pulmonary tracker
  const pulm = trip.pulmonaryWindow;
  const fullBody = !followCamera && scale <= minScale;
  const showPulm = !fullBody && pulm && tau >= pulm.startTau && tau <= pulm.endTau;
  const pulmStageIdx = showPulm
    ? Math.max(
        0,
        pulm.stages.findIndex((st) => tau < st.untilTau),
      )
    : 0;
  const activePulmStage = showPulm
    ? pulm.stages[pulmStageIdx === -1 ? pulm.stages.length - 1 : pulmStageIdx]
    : null;

  // Active event toast card
  const activeEvent = trip.events.find((ev) => tau >= ev.startTau && tau <= ev.endTau);

  // Light column segments mapped by distance fraction
  const lightColumn = useMemo(() => {
    const sampleN = 120;
    const uToDist = (targetU: number) => {
      for (let i = 0; i <= sampleN; i++) {
        const t = (i / sampleN) * totalTau;
        if (sim.mapUAtTau(t) >= targetU) {
          return sim.distAt(t) / Math.max(1e-6, totalCm);
        }
      }
      return 1;
    };
    return trip.geometry.trafficRanges.map((r) => ({
      f0: uToDist(r.u0),
      f1: uToDist(r.u1),
      color: TRAFFIC_COLOR[r.kind],
    }));
  }, [sim, totalCm, totalTau, trip]);

  const toneBg: Record<string, string> = {
    jam: '#c8353a',
    work: '#ba661d',
    walk: '#2f6fe0',
    info: '#1f4e99',
  };

  const short = viewport.h < 620;
  const sidebar = navSidebar(viewport.w, viewport.h);
  const condensed = sidebar && viewport.h < 340;
  const showEvent = activeEvent && !presentationMode && !fullBody && !(short && showPulm && activeEvent.id === 'gas');
  const horizontal = !sidebar && viewport.h < 470;
  const zoom = sliderFromScale(scale, minScale);

  return (
    <div
      className={['nav-hud', short && 'nav-short', horizontal && 'nav-horizontal', sidebar && 'nav-side',
        condensed && 'nav-condensed'].filter(Boolean).join(' ')}
      style={sidebar ? { gridTemplateColumns: `${sidebar}px minmax(0,1fr)` } : undefined}
    >
      <div
        className="nav-directions"
        style={{
          maxWidth: presentationMode ? 540 : 460,
          margin: presentationMode ? '0' : '0 auto',
          width: '100%',
          pointerEvents: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {man && (
          <div
            style={{
              borderRadius: 20,
              background: 'rgba(24, 31, 46, 0.95)',
              border: '1px solid rgba(148, 175, 228, 0.16)',
              boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
              overflow: 'hidden',
            }}
          >
            {(trip.express || trip.poolWith || trip.incident) && <LiveRide trip={trip} tau={tau}/>}
            <div className="nav-turn">
              <div style={{ flexShrink: 0 }}>
                <ManeuverSvg kind={isArrived ? 'arrive' : man.icon} size={46} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                {isArrived ? (
                  <div style={{ fontSize: 22, fontWeight: 800, color: '#ffffff' }}>已到达观察终点</div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 5 }}>
                    <span className="tabular-nums" style={{ fontSize: 28, fontWeight: 900, color: '#ffffff', lineHeight: 1 }}>
                      {toNext.value}
                    </span>
                    <span style={{ fontSize: 13.5, fontWeight: 600, color: '#cbd5e1' }}>{toNext.unit}后</span>
                    <button type="button" className="nav-clean" onClick={onCleanPlayback}
                      title="清屏播放，轻点画面或按 Esc 恢复">
                      <Maximize size={15} aria-hidden="true" />
                      清屏播放
                    </button>
                  </div>
                )}
                <div
                  style={{
                    marginTop: 4,
                    fontSize: 15,
                    fontWeight: 700,
                    color: '#ffffff',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isArrived ? (
                    mode === 'story' ? trip.booking.targetLabelStory : trip.booking.targetLabelAnatomy
                  ) : (
                    <>
                      <span style={{ fontWeight: 500, color: '#b7c6e0', marginRight: 6 }}>
                        {mode === 'story' ? man.actionStory : man.actionAnatomy}
                      </span>
                      {mode === 'story' ? man.roadStory : man.roadAnatomy}
                    </>
                  )}
                </div>
              </div>
            </div>

            <div
              className="nav-then"
              style={{
                background: 'rgba(255,255,255,0.06)',
                padding: '7px 16px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
                fontSize: 12.5,
                color: '#dbeafe',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                <span style={{ color: '#94a3b8' }}>{isArrived ? '机制' : '随后'}</span>
                {nextMan && !isArrived && <ManeuverSvg kind={nextMan.icon} size={18} />}
                <span style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {isArrived
                    ? mode === 'story'
                      ? trip.booking.arrivalMechanismStory
                      : trip.booking.arrivalMechanismAnatomy
                    : mode === 'story'
                      ? nextMan?.roadStory
                      : nextMan?.roadAnatomy}
                </span>
              </div>
              <span
                style={{
                  fontSize: 11,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: mode === 'story' ? 'rgba(47,123,255,0.22)' : 'rgba(167,123,250,0.22)',
                  color: mode === 'story' ? '#93c5fd' : '#d8b4fe',
                  flexShrink: 0,
                }}
              >
                {mode === 'story' ? '科普梗' : '严谨解剖'}
              </span>
            </div>
          </div>
        )}

        {/* Pulmonary Circulation 3-Stage Bar */}
        {showPulm && activePulmStage && (
          <div
            className="animate-float-in nav-detail"
            style={{
              borderRadius: 16,
              background: 'rgba(22, 30, 46, 0.94)',
              border: '1px solid rgba(110, 220, 230, 0.28)',
              padding: '10px 14px',
              boxShadow: '0 10px 24px rgba(0,0,0,0.38)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 12, fontWeight: 700, flexWrap: 'wrap' }}>
              <span style={{ color: '#cbd5e1', paddingRight: 8, borderRight: '1px solid #475569' }}>肺循环</span>
              {pulm.stages.map((st, idx) => (
                <React.Fragment key={st.name}>
                  {idx > 0 && <span style={{ color: '#64748b' }}>→</span>}
                  <span
                    style={{
                      color: idx === (pulmStageIdx === -1 ? pulm.stages.length - 1 : pulmStageIdx) ? st.color : '#8b9ab5',
                      background:
                        idx === (pulmStageIdx === -1 ? pulm.stages.length - 1 : pulmStageIdx)
                          ? 'rgba(48, 68, 94, 0.9)'
                          : 'transparent',
                      padding: '2px 4px',
                      borderRadius: 6,
                    }}
                  >
                    {st.name}
                  </span>
                </React.Fragment>
              ))}
            </div>
            <div style={{ marginTop: 5, fontSize: 12, color: '#e2e8f0' }}>
              {mode === 'story' ? activePulmStage.detailStory : activePulmStage.detailAnatomy}
            </div>
          </div>
        )}

        {/* Active Traffic / Medical Event Card */}
        {showEvent && (
          <div
            className="animate-float-in nav-detail"
            style={{
              borderRadius: 16,
              background: toneBg[activeEvent.tone] ?? '#1f4e99',
              padding: '10px 14px',
              boxShadow: '0 10px 26px rgba(0,0,0,0.4)',
              color: '#ffffff',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 13.5, fontWeight: 800 }}>
                {mode === 'story' ? activeEvent.titleStory : activeEvent.titleAnatomy}
              </span>
              {activeEvent.remainingTargetTau !== undefined && (
                <span className="tabular-nums" style={{ fontSize: 11.5, fontWeight: 700, opacity: 0.95 }}>
                  剩余{' '}
                  {
                    formatDistance(
                      Math.max(0, sim.distAt(activeEvent.remainingTargetTau) - curDist),
                    ).value
                  }{' '}
                  {
                    formatDistance(
                      Math.max(0, sim.distAt(activeEvent.remainingTargetTau) - curDist),
                    ).unit
                  }
                </span>
              )}
            </div>
            <div style={{ fontSize: 12, opacity: 0.92, marginTop: 3, lineHeight: 1.4 }}>
              {mode === 'story' ? activeEvent.bodyStory : activeEvent.bodyAnatomy}
            </div>
          </div>
        )}
      </div>

      <div className="nav-actions">
        <div
          className="nav-traffic"
          style={{
            position: 'relative',
            width: 12,
            borderRadius: 999,
            background: 'rgba(15, 22, 36, 0.88)',
            border: '2px solid rgba(15, 22, 36, 0.92)',
            boxShadow: '0 6px 16px rgba(0,0,0,0.45)',
          }}
        >
          <div style={{ position: 'absolute', inset: 0, borderRadius: 999, overflow: 'hidden' }}>
            {lightColumn.map((seg, idx) => (
              <div
                key={idx}
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  bottom: `${(seg.f0 * 100).toFixed(2)}%`,
                  height: `${(Math.max(0.01, seg.f1 - seg.f0) * 100).toFixed(2)}%`,
                  background: seg.color,
                }}
              />
            ))}
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: `${(progressFrac * 100).toFixed(2)}%`,
                background: '#8a93a6',
              }}
            />
          </div>
          <div
            style={{
              position: 'absolute',
              left: -5,
              bottom: `calc(${(progressFrac * 100).toFixed(2)}% - 9px)`,
              width: 18,
              height: 18,
              borderRadius: '50%',
              background: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 2px 6px rgba(0,0,0,0.4)',
            }}
          >
            <div
              style={{
                width: 0,
                height: 0,
                borderLeft: '4px solid transparent',
                borderRight: '4px solid transparent',
                borderBottom: '8px solid #2f7bff',
              }}
            />
          </div>
        </div>

        {/* Floating Quick Buttons */}
        {[
          {
            label: followCamera ? '全览' : '跟车',
            active: !followCamera,
            icon: followCamera ? <Compass size={16} /> : <Navigation size={16} />,
            onClick: onToggleFollow,
          },
          {
            label: '分流',
            active: showScatter,
            icon: <GitBranch size={16} />,
            onClick: onToggleScatter,
          },
          {
            label: mode === 'story' ? '解剖' : '梗版',
            active: mode === 'anatomy',
            icon: <span style={{ fontSize: 12, fontWeight: 800 }}>{mode === 'story' ? '医' : '梗'}</span>,
            onClick: onToggleMode,
          },
          {
            label: '演示',
            title: '演示模式 · 隐藏事件卡，减小跟车倾角 (F)',
            pressed: presentationMode,
            active: presentationMode,
            icon: <Presentation size={15} />,
            onClick: onTogglePresentation,
          },
          {
            label: soundMode === 'voice' ? '语音' : soundMode === 'effects' ? '音效' : '静音',
            title: soundLabels[soundMode] + '，点击切换为' + soundLabels[nextSound[soundMode]],
            active: soundMode !== 'mute',
            icon: soundMode === 'voice' ? <Volume2 size={15} /> : soundMode === 'effects' ? <Volume1 size={15} /> : <VolumeX size={15} />,
            onClick: onToggleSound,
          },
        ].map((btn) => (
          <button
            key={btn.label}
            title={btn.title}
            aria-label={btn.title}
            aria-pressed={btn.pressed}
            onClick={btn.onClick}
            className={btn.active ? 'is-active' : undefined}
          >
            {btn.icon}
            <span>{btn.label}</span>
          </button>
        ))}
      </div>

      <div className="nav-dock">
        <div className="nav-tools">
          <div className="nav-speed">
            <span className="nav-speed-value tabular-nums">
              {curSpeed.value} <small>{curSpeed.unit}</small>
            </span>
            <button onClick={onCycleSpeed} title="点击切换倍速" aria-label={`切换倍速，当前 ${speedMultiplier} 倍`}>
              <span className="tabular-nums">{speedMultiplier}×</span> 倍速
            </button>
          </div>
          <div className="nav-zoom">
            <button onClick={() => onZoom(scale / 1.35)} disabled={scale <= minScale} aria-label="缩小地图">
              <Minus size={18} />
            </button>
            <input
              type="range"
              aria-label="地图缩放"
              aria-valuetext={`全览的 ${(scale / minScale).toFixed(1)} 倍`}
              min={0}
              max={100}
              step={0.1}
              value={zoom}
              onChange={(e) => onZoom(scaleFromSlider(Number(e.target.value), minScale))}
            />
            <button onClick={() => onZoom(scale * 1.35)} disabled={scale >= MAX_SCALE} aria-label="放大地图">
              <Plus size={18} />
            </button>
          </div>
        </div>

        <div className="nav-controls">
          <div className="nav-progress tabular-nums">
            <span>{tau.toFixed(1)}s</span>
            <input
              type="range"
              min={0}
              max={totalTau}
              step={0.05}
              value={Math.min(totalTau, tau)}
              onChange={(e) => onSeekTau(Number(e.target.value))}
              aria-label="行程进度"
            />
            <span>{totalTau.toFixed(0)}s</span>
          </div>
          <div className="nav-playback">
            <button className="nav-exit" onClick={onExit}>
              <LogOut size={18} />
              退出
            </button>
            <div className="nav-info">
              {isArrived ? <strong>已到达目的地</strong> : (
                <div className="nav-eta">
                  <span><span className="nav-remaining">剩余 </span><b className="tabular-nums">{remDist.value}</b> {remDist.unit}</span>
                  <span><span className="nav-remaining-mobile">剩余 </span><b className="tabular-nums">{Math.ceil(eta)}</b> 秒</span>
                </div>
              )}
              <div className="nav-shortcuts">空格暂停 · ←/→ 切站 · 点击站点查看解剖卡</div>
            </div>
            <button onClick={onPrevStation} title="上一站 (←)" aria-label="上一站">
              <SkipBack size={18} />
            </button>
            <button className="nav-play" onClick={onTogglePlay} title="播放/暂停 (Space)"
              aria-label={isPlaying ? '暂停' : isArrived ? '重播' : '播放'}>
              {isPlaying ? <Pause size={20} /> : <Play size={20} />}
            </button>
            <button onClick={onNextStation} title="下一站 (→)" aria-label="下一站">
              <SkipForward size={18} />
            </button>
            <button className="nav-receipt" onClick={onOpenReceipt} title="查看行程单与海报" aria-label="查看行程单与海报">
              <Receipt size={19} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
