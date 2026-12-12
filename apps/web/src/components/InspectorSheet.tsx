import React from 'react';
import { BookOpen, ExternalLink, MapPin, X } from 'lucide-react';
import type { CatalogEvidence, DisplayMode, TripStation } from '@vein-taxi/contracts';
import type { OrganInspectorInfo } from '../data/bodyShapes';

interface InspectorSheetProps {
  mode: DisplayMode;
  organ: OrganInspectorInfo | null;
  station: TripStation | null;
  evidences: Record<string, CatalogEvidence>;
  canJumpToStation: boolean;
  onJumpToStation?: (tau: number) => void;
  onClose: () => void;
}

export const InspectorSheet: React.FC<InspectorSheetProps> = ({
  mode,
  organ,
  station,
  evidences,
  canJumpToStation,
  onJumpToStation,
  onClose,
}) => {
  if (!organ && !station) return null;

  const title = station
    ? mode === 'story'
      ? station.nameStory
      : station.nameAnatomy
    : mode === 'story'
      ? organ!.nameStory
      : organ!.nameAnatomy;

  const subTitle = station
    ? mode === 'story'
      ? `正式解剖名：${station.nameAnatomy}`
      : `科普俗称：${station.nameStory}`
    : mode === 'story'
      ? `正式解剖名：${organ!.nameAnatomy}`
      : `科普俗称：${organ!.nameStory}`;

  const body = station
    ? mode === 'story'
      ? station.summaryStory
      : station.summaryAnatomy
    : mode === 'story'
      ? organ!.summaryStory
      : organ!.summaryAnatomy;

  const uberonId = station ? station.uberonId : organ?.uberonId;
  const fmaId = station?.fmaId;
  const note = station?.physiologyNote ?? organ?.fact;
  const evidenceList = (station?.evidenceIds ?? [])
    .map((id) => evidences[id])
    .filter((item): item is CatalogEvidence => Boolean(item));

  return (
    <div
      className="animate-float-in"
      style={{
        position: 'fixed',
        left: 16,
        right: 16,
        bottom: 16,
        maxWidth: 440,
        margin: '0 auto',
        zIndex: 85,
        background: 'rgba(18, 25, 42, 0.96)',
        border: '1px solid rgba(140, 178, 255, 0.28)',
        borderRadius: 22,
        padding: '18px 20px',
        boxShadow: '0 22px 50px rgba(0, 0, 0, 0.62)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 17, fontWeight: 800, color: '#ffffff' }}>{title}</span>
            {uberonId && (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: 'rgba(47, 123, 255, 0.2)',
                  color: '#8cc4ff',
                  fontFamily: 'monospace',
                }}
              >
                {uberonId}
              </span>
            )}
            {fmaId && (
              <span
                style={{
                  fontSize: 11,
                  fontWeight: 600,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: 'rgba(167, 123, 250, 0.18)',
                  color: '#cbb3ff',
                  fontFamily: 'monospace',
                }}
              >
                {fmaId}
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, color: '#94a7cc', marginTop: 4 }}>{subTitle}</div>
        </div>
        <button
          onClick={onClose}
          aria-label="关闭站点卡片"
          style={{
            width: 30,
            height: 30,
            borderRadius: 999,
            background: 'rgba(255,255,255,0.08)',
            color: '#cbd5e1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          }}
        >
          <X size={16} />
        </button>
      </div>

      <p style={{ margin: '12px 0 0', fontSize: 13.5, lineHeight: 1.6, color: '#e2ebff' }}>{body}</p>

      {note && (
        <div
          style={{
            marginTop: 10,
            padding: '9px 12px',
            borderRadius: 12,
            background: 'rgba(30, 201, 115, 0.1)',
            border: '1px solid rgba(30, 201, 115, 0.22)',
            fontSize: 12.5,
            color: '#a7f3d0',
            lineHeight: 1.5,
          }}
        >
          💡 {note}
        </div>
      )}

      {evidenceList.length > 0 && (
        <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div style={{ fontSize: 11.5, color: '#8ba0c9', display: 'flex', alignItems: 'center', gap: 5 }}>
            <BookOpen size={13} />
            <span>解剖与生理参考依据（HRA-VCCF / OpenStax / NCBI）</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            {evidenceList.map((ev) => (
              <a
                key={ev.id}
                href={ev.url}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontSize: 11.5,
                  color: '#93c5fd',
                  textDecoration: 'none',
                  padding: '4px 9px',
                  borderRadius: 8,
                  background: 'rgba(255,255,255,0.06)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <span>{ev.title}</span>
                <ExternalLink size={11} />
              </a>
            ))}
          </div>
        </div>
      )}

      {station && canJumpToStation && onJumpToStation && (
        <button
          onClick={() => {
            onJumpToStation(station.tau);
            onClose();
          }}
          style={{
            marginTop: 14,
            width: '100%',
            padding: '10px 14px',
            borderRadius: 12,
            background: 'linear-gradient(90deg, #2b70f6 0%, #3b82f6 100%)',
            color: '#ffffff',
            fontSize: 13.5,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <MapPin size={15} />
          <span>跳转到此站点继续演示（t = {station.tau.toFixed(1)}s）</span>
        </button>
      )}
    </div>
  );
};
