import { nextSound, soundLabels, type SoundMode } from '../utils/voice';
import React, { useMemo } from 'react';
import {
  Compass,
  GitBranch,
  LogOut,
  Navigation,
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
import { createSimulationModel, formatDistance, formatSpeed } from '@vein-taxi/simulation';

interface NavigationOverlayProps {
  trip: ResolvedTrip;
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

export const NavigationOverlay: React.FC<NavigationOverlayProps> = ({
  trip,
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
  const sim = useMemo(
    () => createSimulationModel(trip.simulation, trip.geometry.totalCm, trip.geometry.totalTauS),
    [trip],
  );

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
  const showPulm = pulm && tau >= pulm.startTau && tau <= pulm.endTau;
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

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 45, pointerEvents: 'none' }}>
      {/* Top Turn-by-Turn Gaode Panel */}
      <div
        style={{
          position: 'absolute',
          top: 12,
          left: 12,
          right: 12,
          maxWidth: presentationMode ? 540 : 460,
          margin: presentationMode ? '0' : '0 auto',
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
              backdropFilter: 'blur(12px)',
            }}
          >
            <div style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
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
            className="animate-float-in"
            style={{
              borderRadius: 16,
              background: 'rgba(22, 30, 46, 0.94)',
              border: '1px solid rgba(110, 220, 230, 0.28)',
              padding: '10px 14px',
              boxShadow: '0 10px 24px rgba(0,0,0,0.38)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, fontWeight: 700, flexWrap: 'wrap' }}>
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
                      padding: '2px 7px',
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
        {activeEvent && !presentationMode && (
          <div
            className="animate-float-in"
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

      {/* Right Light Column (光柱) + Quick Action Buttons */}
      <div
        style={{
          position: 'absolute',
          right: 12,
          top: '50%',
          transform: 'translateY(-54%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 10,
          pointerEvents: 'auto',
        }}
      >
        {/* Light Column */}
        <div
          style={{
            position: 'relative',
            width: 12,
            height: 150,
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
            label: '演讲',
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
            onClick={btn.onClick}
            style={{
              width: 46,
              height: 46,
              borderRadius: 13,
              background: btn.active ? 'rgba(47, 123, 255, 0.92)' : 'rgba(24, 31, 46, 0.92)',
              border: '1px solid rgba(148, 175, 228, 0.18)',
              color: '#f1f5ff',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 2,
              boxShadow: '0 6px 16px rgba(0,0,0,0.35)',
            }}
          >
            {btn.icon}
            <span style={{ fontSize: 10, fontWeight: 700 }}>{btn.label}</span>
          </button>
        ))}
      </div>

      {/* Left Speedometer + Clickable Speed Multiplier */}
      <div
        style={{
          position: 'absolute',
          left: 12,
          bottom: 132,
          display: 'flex',
          alignItems: 'flex-end',
          gap: 8,
          pointerEvents: 'auto',
        }}
      >
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: '50%',
            background: '#ffffff',
            boxShadow: '0 8px 22px rgba(0,0,0,0.42)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <span className="tabular-nums" style={{ fontSize: 22, fontWeight: 900, color: '#111827', lineHeight: 1 }}>
            {curSpeed.value}
          </span>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', marginTop: 2 }}>{curSpeed.unit}</span>
        </div>

        <button
          onClick={onCycleSpeed}
          title="点击切换倍速"
          style={{
            marginBottom: 8,
            padding: '7px 12px',
            borderRadius: 999,
            background:
              speedMultiplier < 1
                ? 'rgba(47, 123, 255, 0.94)'
                : speedMultiplier > 1
                  ? 'rgba(245, 183, 42, 0.95)'
                  : 'rgba(24, 31, 46, 0.92)',
            border: '1px solid rgba(255,255,255,0.16)',
            color: speedMultiplier > 1 ? '#111827' : '#ffffff',
            fontSize: 12.5,
            fontWeight: 800,
            boxShadow: '0 6px 16px rgba(0,0,0,0.35)',
          }}
        >
          <span className="tabular-nums">{speedMultiplier}×</span> 倍速
        </button>
      </div>

      {/* Bottom Interactive Control Bar */}
      <div
        style={{
          position: 'absolute',
          left: 12,
          right: 12,
          bottom: 12,
          maxWidth: 620,
          margin: '0 auto',
          pointerEvents: 'auto',
          borderRadius: 22,
          background: 'rgba(255, 255, 255, 0.98)',
          color: '#111827',
          boxShadow: '0 14px 36px rgba(0,0,0,0.45)',
          padding: '10px 14px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        {/* Scrubbable progress bar with station dots */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="tabular-nums" style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', width: 34 }}>
            {tau.toFixed(1)}s
          </span>
          <div style={{ position: 'relative', flex: 1, height: 18, display: 'flex', alignItems: 'center' }}>
            <input
              type="range"
              min={0}
              max={totalTau}
              step={0.05}
              value={Math.min(totalTau, tau)}
              onChange={(e) => onSeekTau(Number(e.target.value))}
              aria-label="行程进度"
              style={{ width: '100%', accentColor: '#2563eb', cursor: 'pointer' }}
            />
          </div>
          <span className="tabular-nums" style={{ fontSize: 11.5, fontWeight: 700, color: '#64748b', width: 34, textAlign: 'right' }}>
            {totalTau.toFixed(0)}s
          </span>
        </div>

        {/* Main bottom buttons & ETA */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button
            onClick={onExit}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 2,
              background: 'transparent',
              color: '#dc2626',
              padding: '2px 6px',
            }}
          >
            <LogOut size={18} />
            <span style={{ fontSize: 11, fontWeight: 700 }}>退出</span>
          </button>

          <div style={{ width: 1, height: 34, background: '#e5e7eb' }} />

          <div style={{ flex: 1, minWidth: 0 }}>
            {isArrived ? (
              <div style={{ fontSize: 15, fontWeight: 800, color: '#0f172a' }}>已到达目的地</div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'baseline', gap: 5, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12.5, fontWeight: 600, color: '#64748b' }}>剩余</span>
                <span className="tabular-nums" style={{ fontSize: 20, fontWeight: 900, color: '#0f172a' }}>
                  {remDist.value}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#334155' }}>{remDist.unit}</span>
                <span className="tabular-nums" style={{ fontSize: 20, fontWeight: 900, color: '#2563eb', marginLeft: 4 }}>
                  {Math.ceil(eta)}
                </span>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#2563eb' }}>秒</span>
              </div>
            )}
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 1 }}>
              空格暂停 · ←/→ 切站 · 点击站点查看解剖卡
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              onClick={onPrevStation}
              title="上一站 (←)"
              style={{
                width: 34,
                height: 34,
                borderRadius: 999,
                background: '#f1f5f9',
                color: '#1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SkipBack size={16} />
            </button>
            <button
              onClick={onTogglePlay}
              title="播放/暂停 (Space)"
              style={{
                width: 40,
                height: 40,
                borderRadius: 999,
                background: 'linear-gradient(90deg, #2b70f6 0%, #3b82f6 100%)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 12px rgba(37, 99, 235, 0.35)',
              }}
            >
              {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <button
              onClick={onNextStation}
              title="下一站 (→)"
              style={{
                width: 34,
                height: 34,
                borderRadius: 999,
                background: '#f1f5f9',
                color: '#1e293b',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SkipForward size={16} />
            </button>
            <button
              onClick={onOpenReceipt}
              title="查看行程单与海报"
              style={{
                width: 34,
                height: 34,
                borderRadius: 999,
                background: '#eef4ff',
                color: '#2563eb',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Receipt size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
