import React, { useState } from 'react';
import { Check, Download, RotateCcw, Share2, Sparkles, Star, X } from 'lucide-react';
import type { DisplayMode, ResolvedTrip } from '@vein-taxi/contracts';
import { formatDistance, formatSpeed } from '@vein-taxi/simulation';
import { generateTripPosterDataUrl } from '../utils/poster';
import { sfx } from '../utils/sound';

interface ArrivalModalProps {
  trip: ResolvedTrip;
  mode: DisplayMode;
  rating: number;
  shareUrl: string | null;
  shareCode: string | null;
  isSharing: boolean;
  onRate: (stars: number) => void;
  onCreateShare: () => void;
  onPosterExported: () => void;
  onReplay: () => void;
  onNewRide: () => void;
  onClose: () => void;
}

export const ArrivalModal: React.FC<ArrivalModalProps> = ({
  trip,
  mode,
  rating,
  shareUrl,
  shareCode,
  isSharing,
  onRate,
  onCreateShare,
  onPosterExported,
  onReplay,
  onNewRide,
  onClose,
}) => {
  const [posterUrl, setPosterUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const dist = formatDistance(trip.geometry.totalCm);
  const peak = formatSpeed(trip.geometry.peakSpeedCmps);

  const handleGeneratePoster = () => {
    sfx.tap();
    const url = generateTripPosterDataUrl(trip, mode, rating, shareCode);
    setPosterUrl(url);
    onPosterExported();
  };

  const handleDownloadPoster = () => {
    if (!posterUrl) return;
    const a = document.createElement('a');
    a.href = posterUrl;
    a.download = `血管打车_${trip.routeId}.png`;
    a.click();
  };

  const handleCopyShare = async () => {
    if (!shareUrl) {
      onCreateShare();
      return;
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      sfx.paySuccess();
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(5, 9, 20, 0.72)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16,
      }}
    >
      <div
        className="animate-float-in"
        style={{
          width: '100%',
          maxWidth: 450,
          maxHeight: '90vh',
          overflowY: 'auto',
          borderRadius: 28,
          background: '#ffffff',
          color: '#111827',
          padding: '22px 22px 20px',
          boxShadow: '0 24px 70px rgba(0,0,0,0.55)',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <button
          onClick={onClose}
          aria-label="关闭"
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            width: 32,
            height: 32,
            borderRadius: '50%',
            background: '#f1f5f9',
            color: '#475569',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <X size={16} />
        </button>

        <div
          style={{
            width: 60,
            height: 60,
            borderRadius: '50%',
            background: 'linear-gradient(135deg, #3b8bff 0%, #2563eb 100%)',
            boxShadow: '0 10px 24px rgba(37,99,235,0.34)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            fontSize: 28,
          }}
        >
          📍
        </div>

        <div style={{ marginTop: 12, fontSize: 22, fontWeight: 900, textAlign: 'center' }}>
          已到达 {mode === 'story' ? trip.booking.targetLabelStory : trip.booking.targetLabelAnatomy}
        </div>
        <div style={{ marginTop: 4, fontSize: 13, color: '#64748b' }}>
          {trip.booking.vehicleTier} · {trip.booking.driverName} · 模拟行程
        </div>

        {/* 3-Column Metrics */}
        <div
          style={{
            marginTop: 16,
            width: '100%',
            borderRadius: 18,
            background: '#f3f6fb',
            padding: '14px 8px',
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            textAlign: 'center',
          }}
        >
          {[
            { k: '全程', v: `${dist.value} ${dist.unit}` },
            { k: '模拟用时', v: `${trip.geometry.totalTauS.toFixed(0)} 秒` },
            { k: '最高流速', v: `${peak.value} ${peak.unit}` },
          ].map((item, idx) => (
            <div
              key={item.k}
              style={{
                borderLeft: idx === 1 ? '1px solid #e2e8f0' : undefined,
                borderRight: idx === 1 ? '1px solid #e2e8f0' : undefined,
              }}
            >
              <div style={{ fontSize: 11.5, color: '#64748b' }}>{item.k}</div>
              <div className="tabular-nums" style={{ fontSize: 18, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                {item.v}
              </div>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 12, fontSize: 13.5, fontWeight: 700, color: '#1f2937', textAlign: 'center', lineHeight: 1.5 }}>
          {mode === 'story' ? trip.booking.arrivalMechanismStory : trip.booking.arrivalMechanismAnatomy}
        </div>
        <div style={{ marginTop: 4, fontSize: 12, color: '#64748b', textAlign: 'center' }}>
          能量费 {trip.booking.atpCost} ATP（微血支付已结清）
          {trip.booking.arrivalWaitNote ? ` · ${trip.booking.arrivalWaitNote}` : ''}
        </div>

        {/* Interactive 5-Star Rating */}
        <div
          style={{
            marginTop: 14,
            width: '100%',
            borderRadius: 16,
            background: '#fff8eb',
            border: '1px solid #fde4b0',
            padding: '12px 14px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
          }}
        >
          <span style={{ fontSize: 13.5, fontWeight: 700, color: '#92400e' }}>
            给 {trip.booking.driverName} 打个分
          </span>
          <div style={{ display: 'flex', gap: 10 }}>
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                onClick={() => {
                  sfx.tap();
                  onRate(star);
                }}
                style={{ background: 'transparent', padding: 2 }}
              >
                <Star
                  size={28}
                  fill={star <= rating ? '#f59e0b' : 'none'}
                  color={star <= rating ? '#f59e0b' : '#cbd5e1'}
                />
              </button>
            ))}
          </div>
        </div>

        {/* Poster Preview if generated */}
        {posterUrl && (
          <div style={{ marginTop: 14, width: '100%', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <img
              src={posterUrl}
              alt="血管打车行程海报预览"
              style={{
                width: '100%',
                borderRadius: 14,
                border: '1px solid #e2e8f0',
                boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
              }}
            />
            <button
              onClick={handleDownloadPoster}
              style={{
                width: '100%',
                height: 42,
                borderRadius: 12,
                background: '#0f172a',
                color: '#ffffff',
                fontSize: 13.5,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
              }}
            >
              <Download size={16} />
              <span>下载高清 PNG 海报（发朋友圈 / 小红书）</span>
            </button>
          </div>
        )}

        {/* Share URL Box */}
        {shareUrl && (
          <div
            style={{
              marginTop: 12,
              width: '100%',
              padding: '8px 12px',
              borderRadius: 12,
              background: '#f1f5f9',
              fontSize: 12,
              color: '#334155',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{shareUrl}</span>
            <button
              onClick={handleCopyShare}
              style={{
                padding: '4px 10px',
                borderRadius: 8,
                background: '#2563eb',
                color: '#ffffff',
                fontSize: 11.5,
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              {copied ? '已复制' : '复制'}
            </button>
          </div>
        )}

        {/* Action Buttons */}
        <div style={{ marginTop: 14, width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            onClick={handleGeneratePoster}
            style={{
              height: 44,
              borderRadius: 14,
              background: 'linear-gradient(90deg, #2b70f6 0%, #3b82f6 100%)',
              color: '#ffffff',
              fontSize: 13.5,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Sparkles size={15} />
            <span>{posterUrl ? '刷新行程海报' : '生成行程海报'}</span>
          </button>

          <button
            onClick={shareUrl ? handleCopyShare : onCreateShare}
            disabled={isSharing}
            style={{
              height: 44,
              borderRadius: 14,
              background: '#eef4ff',
              color: '#2563eb',
              fontSize: 13.5,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            {copied ? <Check size={15} /> : <Share2 size={15} />}
            <span>{isSharing ? '生成中…' : copied ? '已复制短链' : shareUrl ? '复制分享短链' : '生成分享短链'}</span>
          </button>
        </div>

        <div style={{ marginTop: 8, width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            onClick={onReplay}
            style={{
              height: 40,
              borderRadius: 12,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              color: '#334155',
              fontSize: 13,
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 5,
            }}
          >
            <RotateCcw size={14} />
            <span>重播本趟</span>
          </button>
          <button
            onClick={onNewRide}
            style={{
              height: 40,
              borderRadius: 12,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              color: '#0f172a',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            换一条路线再玩
          </button>
        </div>
      </div>
    </div>
  );
};
