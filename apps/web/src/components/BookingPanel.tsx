import React, { useState } from 'react';
import {
  Car,
  CheckCircle2,
  Compass,
  Delete,
  Flame,
  Presentation,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type {
  AdministrationId,
  CarrierId,
  CatalogResponse,
  ContentPackId,
  DisplayMode,
  PopularStatsResponse,
  ResolvedTrip,
  SubstanceId,
  TargetRegionId,
  UnsupportedRouteResponse,
} from '@vein-taxi/contracts';
import { formatDistance } from '@vein-taxi/simulation';
import type { AppPhase } from './VascularMapView';
import { sfx } from '../utils/sound';

interface BookingPanelProps {
  catalog: CatalogResponse;
  trip: ResolvedTrip;
  phase: AppPhase;
  mode: DisplayMode;
  apiStatusLabel: string;
  soundOn: boolean;
  stats: PopularStatsResponse | null;
  unsupportedError: UnsupportedRouteResponse | null;
  dispatchProgress: number;
  urged: boolean;
  onSelectPreset: (presetId: string) => void;
  onResolveCustom: (
    substanceId: SubstanceId,
    carrierId: CarrierId,
    administration: AdministrationId,
    targetId: TargetRegionId,
  ) => void;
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

export const BookingPanel: React.FC<BookingPanelProps> = ({
  catalog,
  trip,
  phase,
  mode,
  apiStatusLabel,
  soundOn,
  stats,
  unsupportedError,
  dispatchProgress,
  urged,
  onSelectPreset,
  onResolveCustom,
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
  const [tab, setTab] = useState<'presets' | 'custom'>('presets');
  const [packFilter, setPackFilter] = useState<'all' | ContentPackId>('all');
  const [payMethod, setPayMethod] = useState<'weixue' | 'zhifubao'>('weixue');
  const [payStep, setPayStep] = useState<'method' | 'keypad' | 'success'>('method');
  const [digits, setDigits] = useState<string[]>([]);

  // Custom builder state
  const [subId, setSubId] = useState<SubstanceId>(trip.substanceId);
  const [carId, setCarId] = useState<CarrierId>(trip.carrierId);
  const [admId, setAdmId] = useState<AdministrationId>(trip.administration);
  const [tgtId, setTgtId] = useState<TargetRegionId>(trip.targetId);

  const playCounts = new Map<string, number>((stats?.topPresets ?? []).map((p) => [p.presetId, p.count]));

  const filteredPresets = catalog.presets.filter((p) => packFilter === 'all' || p.contentPack === packFilter);

  const dist = formatDistance(trip.geometry.totalCm);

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

  const handleApplyCustom = () => {
    sfx.tap();
    onResolveCustom(subId, carId, admId, tgtId);
  };

  return (
    <>
      {/* Top Floating Origin / Destination Bar */}
      {phase === 'booking' && (
        <div
          style={{
            position: 'fixed',
            top: 12,
            left: 12,
            right: 12,
            maxWidth: 520,
            margin: '0 auto',
            zIndex: 40,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
            pointerEvents: 'none',
          }}
        >
          {/* Brand + Quick controls pill row */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, pointerEvents: 'auto' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 12px',
                borderRadius: 999,
                background: 'rgba(14, 20, 34, 0.88)',
                border: '1px solid rgba(140, 175, 240, 0.22)',
                backdropFilter: 'blur(12px)',
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 800, color: '#ffffff' }}>血管打车</span>
              <span style={{ fontSize: 11, color: '#7fc0ff', fontWeight: 600 }}>VeinRouteX</span>
              <span
                style={{
                  fontSize: 10.5,
                  padding: '2px 6px',
                  borderRadius: 999,
                  background: 'rgba(30, 201, 115, 0.16)',
                  color: '#6ee7b7',
                }}
              >
                {apiStatusLabel}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                onClick={onToggleMode}
                style={{
                  padding: '6px 11px',
                  borderRadius: 999,
                  background: mode === 'story' ? 'rgba(47, 123, 255, 0.9)' : 'rgba(167, 123, 250, 0.9)',
                  color: '#ffffff',
                  fontSize: 12,
                  fontWeight: 700,
                }}
              >
                {mode === 'story' ? '科普梗模式' : '严谨解剖模式'}
              </button>
              <button
                onClick={onTogglePresentation}
                title="16:9 演示模式"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 999,
                  background: 'rgba(18, 26, 44, 0.88)',
                  border: '1px solid rgba(148, 175, 228, 0.2)',
                  color: '#dbeafe',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Presentation size={15} />
              </button>
              <button
                onClick={onToggleSound}
                title="开关音效"
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 999,
                  background: 'rgba(18, 26, 44, 0.88)',
                  border: '1px solid rgba(148, 175, 228, 0.2)',
                  color: soundOn ? '#93c5fd' : '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
              </button>
            </div>
          </div>

          {/* White Gaode-style Origin/Destination Summary Card */}
          <div
            style={{
              pointerEvents: 'auto',
              borderRadius: 18,
              background: 'rgba(255, 255, 255, 0.97)',
              color: '#111827',
              padding: '12px 14px',
              boxShadow: '0 12px 32px rgba(0, 0, 0, 0.36)',
              display: 'flex',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 7, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#1ec973', flexShrink: 0 }} />
                <span style={{ fontSize: 13.5, fontWeight: 600, color: '#1e293b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {mode === 'story' ? trip.booking.originLabelStory : trip.booking.originLabelAnatomy}
                </span>
              </div>
              <div style={{ height: 1, background: '#edf0f5', marginLeft: 17 }} />
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#ef3b48', flexShrink: 0 }} />
                <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {mode === 'story' ? trip.booking.targetLabelStory : trip.booking.targetLabelAnatomy}
                </span>
              </div>
            </div>
            <button
              onClick={onFocusOverview}
              title="全身全景"
              style={{
                padding: '8px 10px',
                borderRadius: 12,
                background: '#f1f5f9',
                color: '#2563eb',
                fontSize: 11.5,
                fontWeight: 700,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 2,
                flexShrink: 0,
              }}
            >
              <Compass size={16} />
              <span>全景</span>
            </button>
          </div>
        </div>
      )}

      {/* Bottom Ride-Hailing Drawer (Booking Phase) */}
      {phase === 'booking' && (
        <div
          style={{
            position: 'fixed',
            left: 12,
            right: 12,
            bottom: 12,
            maxWidth: 520,
            margin: '0 auto',
            zIndex: 45,
            borderRadius: 24,
            background: 'rgba(255, 255, 255, 0.98)',
            color: '#111827',
            boxShadow: '0 -10px 42px rgba(0, 0, 0, 0.45)',
            padding: '14px 16px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            maxHeight: '50vh',
          }}
        >
          {/* Mode Tabs */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                onClick={() => {
                  sfx.tap();
                  setTab('presets');
                }}
                style={{
                  padding: '6px 13px',
                  borderRadius: 999,
                  background: tab === 'presets' ? '#e8f1ff' : '#f3f5f9',
                  color: tab === 'presets' ? '#2563eb' : '#475569',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Car size={14} />
                <span>精选专车 (6)</span>
              </button>
              <button
                onClick={() => {
                  sfx.tap();
                  setTab('custom');
                }}
                style={{
                  padding: '6px 13px',
                  borderRadius: 999,
                  background: tab === 'custom' ? '#e8f1ff' : '#f3f5f9',
                  color: tab === 'custom' ? '#2563eb' : '#475569',
                  fontSize: 13,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                }}
              >
                <Sparkles size={14} />
                <span>自由拼单</span>
              </button>
            </div>

            {tab === 'presets' && (
              <div style={{ display: 'flex', gap: 4 }}>
                {[
                  { id: 'all', label: '全部' },
                  { id: 'circulation_basic', label: '循环' },
                  { id: 'pharma_special', label: '药物' },
                ].map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setPackFilter(f.id as 'all' | ContentPackId)}
                    style={{
                      padding: '4px 8px',
                      borderRadius: 8,
                      fontSize: 11.5,
                      fontWeight: 600,
                      background: packFilter === f.id ? '#1e293b' : '#f1f5f9',
                      color: packFilter === f.id ? '#ffffff' : '#64748b',
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Tab Content: Presets List */}
          {tab === 'presets' ? (
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 8, paddingRight: 2 }}>
              {filteredPresets.map((p) => {
                const selected = trip.presetId === p.id;
                const count = playCounts.get(p.id) ?? 0;
                const pDist = formatDistance(p.totalCm);
                return (
                  <button
                    key={p.id}
                    onClick={() => {
                      sfx.tap();
                      onSelectPreset(p.id);
                    }}
                    style={{
                      textAlign: 'left',
                      borderRadius: 15,
                      border: selected ? '2px solid #2563eb' : '1.5px solid #e6ebf2',
                      background: selected ? '#f2f7ff' : '#fafbfd',
                      padding: '10px 12px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 11,
                    }}
                  >
                    <div
                      style={{
                        width: 42,
                        height: 42,
                        borderRadius: 12,
                        background: p.accentColor,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        fontWeight: 800,
                        fontSize: 16,
                        flexShrink: 0,
                      }}
                    >
                      {p.substanceId === 'ibuprofen'
                        ? '💊'
                        : p.substanceId === 'rbc_oxygen'
                          ? '🩸'
                          : p.substanceId === 'caffeine'
                            ? '☕'
                            : '💉'}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
                          {mode === 'story' ? p.titleStory : p.titleAnatomy}
                        </span>
                        {p.badge && (
                          <span
                            style={{
                              fontSize: 10.5,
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
                        {count > 0 && (
                          <span
                            style={{
                              fontSize: 10.5,
                              color: '#ea580c',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 2,
                              fontWeight: 600,
                            }}
                          >
                            <Flame size={11} />
                            {count}
                          </span>
                        )}
                      </div>
                      <div
                        style={{
                          fontSize: 12,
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
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div className="tabular-nums" style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                        {p.atpCost}
                      </div>
                      <div style={{ fontSize: 10.5, fontWeight: 700, color: '#64748b', marginTop: 2 }}>ATP</div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* Tab Content: Custom Physiological Builder */
            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 9, paddingRight: 2 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
                  <span>乘客（分子/细胞）</span>
                  <select
                    value={subId}
                    onChange={(e) => {
                      const next = e.target.value as SubstanceId;
                      setSubId(next);
                      const sub = catalog.substances.find((s) => s.id === next);
                      if (sub) setCarId(sub.defaultCarrierId);
                    }}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: '1.5px solid #dbe2ee',
                      background: '#f8fafc',
                      color: '#0f172a',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {catalog.substances.map((s) => (
                      <option key={s.id} value={s.id}>
                        {mode === 'story' ? s.storyNameZh : s.nameZh}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
                  <span>载具（运输方式）</span>
                  <select
                    value={carId}
                    onChange={(e) => setCarId(e.target.value as CarrierId)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: '1.5px solid #dbe2ee',
                      background: '#f8fafc',
                      color: '#0f172a',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {catalog.carriers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {mode === 'story' ? c.storyNameZh : c.nameZh}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
                  <span>上车途径</span>
                  <select
                    value={admId}
                    onChange={(e) => setAdmId(e.target.value as AdministrationId)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: '1.5px solid #dbe2ee',
                      background: '#f8fafc',
                      color: '#0f172a',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {catalog.administrations.map((a) => (
                      <option key={a.id} value={a.id}>
                        {mode === 'story' ? a.storyNameZh : a.nameZh}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5, fontWeight: 700, color: '#475569' }}>
                  <span>跟踪观察目标</span>
                  <select
                    value={tgtId}
                    onChange={(e) => setTgtId(e.target.value as TargetRegionId)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 10,
                      border: '1.5px solid #dbe2ee',
                      background: '#f8fafc',
                      color: '#0f172a',
                      fontSize: 13,
                      fontWeight: 600,
                    }}
                  >
                    {catalog.targets.map((t) => (
                      <option key={t.id} value={t.id}>
                        {mode === 'story' ? t.storyNameZh : t.nameZh}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <button
                onClick={handleApplyCustom}
                style={{
                  padding: '9px 12px',
                  borderRadius: 12,
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                校验生理合法性并规划血管路线
              </button>

              {unsupportedError && (
                <div
                  style={{
                    borderRadius: 14,
                    background: '#fff5f5',
                    border: '1.5px solid #fecaca',
                    padding: '10px 12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#b91c1c', fontWeight: 800, fontSize: 13 }}>
                    <ShieldAlert size={16} />
                    <span>医学安检拦截：{unsupportedError.title}</span>
                  </div>
                  <div style={{ fontSize: 12, color: '#7f1d1d', lineHeight: 1.5 }}>
                    {mode === 'story' ? unsupportedError.explanationStory : unsupportedError.explanationAnatomy}
                  </div>
                  {unsupportedError.suggestedPresetIds.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 2 }}>
                      {unsupportedError.suggestedPresetIds.map((sid) => {
                        const preset = catalog.presets.find((pr) => pr.id === sid);
                        if (!preset) return null;
                        return (
                          <button
                            key={sid}
                            onClick={() => {
                              sfx.tap();
                              onSelectPreset(sid);
                              setTab('presets');
                            }}
                            style={{
                              padding: '4px 9px',
                              borderRadius: 8,
                              background: '#fee2e2',
                              color: '#991b1b',
                              fontSize: 11.5,
                              fontWeight: 700,
                            }}
                          >
                            试试：{preset.titleStory} →
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Primary Call Taxi CTA */}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', paddingTop: 2 }}>
            <button
              onClick={() => {
                sfx.orderPlaced();
                onStartOrder(false);
              }}
              style={{
                flex: 1,
                height: 46,
                borderRadius: 999,
                background: 'linear-gradient(90deg, #2b70f6 0%, #3b82f6 100%)',
                color: '#ffffff',
                fontSize: 15,
                fontWeight: 800,
                boxShadow: '0 8px 20px rgba(43, 112, 246, 0.35)',
              }}
            >
              叫 {trip.booking.vehicleTier} · {trip.booking.atpCost} ATP
            </button>
            <button
              onClick={() => {
                sfx.driverAccepted();
                onStartOrder(true);
              }}
              title="跳过支付直接发车"
              style={{
                height: 46,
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
          <div style={{ fontSize: 11, color: '#64748b', textAlign: 'center', lineHeight: 1.35 }}>
            镜头跟踪其中一辆分子专车（模拟 {dist.value}
            {dist.unit} · {trip.geometry.totalTauS} 秒）· 点击地图器官可看解剖百科
          </div>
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
            backdropFilter: 'blur(4px)',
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

                {/* 6 Password Dots */}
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

                {/* 3x4 Numeric Keypad */}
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
};
