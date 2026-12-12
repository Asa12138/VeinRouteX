import { isMini } from '../minitool/platform';
import React from 'react';
import { BookOpen, ExternalLink, Flag, MapPin, Navigation, X } from 'lucide-react';
import type {
  AnatomicalNode,
  CatalogEvidence,
  CatalogOrgan,
  DisplayMode,
  TripStation,
} from '@vein-taxi/contracts';

interface InspectorSheetProps {
  mode: DisplayMode;
  organ: CatalogOrgan | null;
  node: AnatomicalNode | null;
  station: TripStation | null;
  evidences: Record<string, CatalogEvidence>;
  canJumpToStation: boolean;
  onJumpToStation?: (tau: number) => void;
  onSetOrigin: (nodeId: string) => void;
  onSetDestination: (nodeId: string) => void;
  onClose: () => void;
}

const REGION_ZH: Record<string, string> = {
  head: '头颅与脑',
  neck: '颈部',
  thorax: '胸腔心肺',
  abdomen: '腹腔脏器',
  pelvis: '盆腔与泌尿',
  upper_limb: '上肢手臂',
  lower_limb: '下肢腿足',
};

const KIND_ZH: Record<string, string> = {
  organ: '脏器',
  chamber: '心腔',
  junction: '血管干道 / 分叉',
  capillary_bed: '毛细血管床',
  entry: '入血 / 给药口',
  target: '观察靶点',
  work: '狭窄 / 施工段',
};

export const InspectorSheet: React.FC<InspectorSheetProps> = ({
  mode,
  organ,
  node,
  station,
  evidences,
  canJumpToStation,
  onJumpToStation,
  onSetOrigin,
  onSetDestination,
  onClose,
}) => {
  if (!organ && !node && !station) return null;

  const targetNodeId = station?.nodeId ?? node?.id ?? organ?.primaryNodeId ?? null;

  const title = station
    ? mode === 'story'
      ? station.nameStory
      : station.nameAnatomy
    : node
      ? mode === 'story'
        ? node.storyNameZh
        : node.nameZh
      : mode === 'story'
        ? organ!.storyNameZh
        : organ!.nameZh;

  const subTitle = station
    ? mode === 'story'
      ? `正式解剖名：${station.nameAnatomy}`
      : `科普俗称：${station.nameStory}`
    : node
      ? `${mode === 'story' ? `解剖名：${node.nameZh}` : `俗称：${node.storyNameZh}`} · ${node.nameEn}`
      : `${mode === 'story' ? `解剖名：${organ!.nameZh}` : `俗称：${organ!.storyNameZh}`} · ${organ!.nameEn}`;

  const body = station
    ? mode === 'story'
      ? station.summaryStory
      : station.summaryAnatomy
    : node
      ? mode === 'story'
        ? node.summaryStory
        : node.summaryAnatomy
      : mode === 'story'
        ? organ!.summaryStory
        : organ!.summaryAnatomy;

  const uberonId = station?.uberonId ?? node?.uberonId ?? organ?.uberonId;
  const fmaId = station?.fmaId ?? node?.fmaId ?? organ?.fmaId;
  const note = station?.physiologyNote ?? node?.physiologyNote ?? organ?.fact;
  const regionLabel = (node?.region ?? organ?.region) ? REGION_ZH[node?.region ?? organ!.region] : null;
  const kindLabel = node ? KIND_ZH[node.kind] : organ ? '人体器官' : null;
  const diameterMm = node?.diameterMm;
  const aliases = node?.aliases ?? organ?.aliases ?? [];

  const rawEvidenceIds = station?.evidenceIds ?? node?.evidenceIds ?? organ?.evidenceIds ?? [];
  const evidenceList = rawEvidenceIds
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
        maxWidth: 460,
        maxHeight: '90%',
        overflowY: 'auto',
        margin: '0 auto',
        zIndex: 90,
        background: 'rgba(15, 22, 38, 0.97)',
        border: '1px solid rgba(140, 178, 255, 0.32)',
        borderRadius: 22,
        padding: '16px 18px',
        boxShadow: '0 24px 56px rgba(0, 0, 0, 0.68)',
        backdropFilter: 'blur(16px)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 17, fontWeight: 800, color: '#ffffff' }}>{title}</span>
            {regionLabel && (
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(56, 189, 248, 0.16)',
                  color: '#7dd3fc',
                }}
              >
                {regionLabel}
              </span>
            )}
            {kindLabel && (
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 999,
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#cbd5e1',
                }}
              >
                {kindLabel}
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, color: '#94a7cc', marginTop: 4 }}>{subTitle}</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
            {uberonId && (
              <span
                style={{
                  fontSize: 10.5,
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
                  fontSize: 10.5,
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
            {diameterMm !== undefined && (
              <span
                style={{
                  fontSize: 10.5,
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: 6,
                  background: 'rgba(251, 191, 36, 0.16)',
                  color: '#fde68a',
                }}
              >
                参考管径 ≈ {diameterMm} mm
              </span>
            )}
          </div>
        </div>
        <button
          onClick={onClose}
          aria-label="关闭解剖卡片"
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

      <p style={{ margin: '10px 0 0', fontSize: 13, lineHeight: 1.58, color: '#e2ebff' }}>{body}</p>

      {note && (
        <div
          style={{
            marginTop: 9,
            padding: '8px 11px',
            borderRadius: 11,
            background: 'rgba(30, 201, 115, 0.1)',
            border: '1px solid rgba(30, 201, 115, 0.22)',
            fontSize: 12,
            color: '#a7f3d0',
            lineHeight: 1.48,
          }}
        >
          💡 {note}
        </div>
      )}

      {aliases.length > 0 && (
        <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 5, alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: '#7b8fb5' }}>可搜关键词：</span>
          {aliases.slice(0, 6).map((a) => (
            <span
              key={a}
              style={{
                fontSize: 11,
                padding: '2px 6px',
                borderRadius: 6,
                background: 'rgba(255,255,255,0.06)',
                color: '#cbd5e1',
              }}
            >
              {a}
            </span>
          ))}
        </div>
      )}

      {/* One-Click Origin / Destination Actions */}
      {targetNodeId && (
        <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <button
            onClick={() => {
              onSetOrigin(targetNodeId);
              onClose();
            }}
            style={{
              height: 40,
              borderRadius: 12,
              background: 'rgba(22, 163, 74, 0.22)',
              border: '1px solid rgba(34, 197, 94, 0.45)',
              color: '#86efac',
              fontSize: 13,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Navigation size={14} />
            <span>从这里上车（起点）</span>
          </button>
          <button
            onClick={() => {
              onSetDestination(targetNodeId);
              onClose();
            }}
            style={{
              height: 40,
              borderRadius: 12,
              background: 'rgba(239, 68, 68, 0.22)',
              border: '1px solid rgba(248, 113, 113, 0.45)',
              color: '#fca5a5',
              fontSize: 13,
              fontWeight: 800,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
            }}
          >
            <Flag size={14} />
            <span>打车去这里（终点）</span>
          </button>
        </div>
      )}

      {evidenceList.length > 0 && (
        <div style={{ marginTop: 11, display: 'flex', flexDirection: 'column', gap: 5 }}>
          <div style={{ fontSize: 11, color: '#8ba0c9', display: 'flex', alignItems: 'center', gap: 5 }}>
            <BookOpen size={12} />
            <span>权威参考依据（HuBMAP HRA-VCCF / OpenStax / NCBI）</span>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {evidenceList.slice(0, 4).map((ev) => (
              isMini ? <span key={ev.id} style={{ color: '#93c5fd', fontSize: 12 }}>{ev.source} · {ev.title}</span> :
              <a
                key={ev.id}
                href={ev.url}
                target="_blank"
                rel="noreferrer"
                style={{
                  fontSize: 11,
                  color: '#93c5fd',
                  textDecoration: 'none',
                  padding: '3px 8px',
                  borderRadius: 7,
                  background: 'rgba(255,255,255,0.06)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                <span>{ev.title}</span>
                <ExternalLink size={10} />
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
            marginTop: 10,
            width: '100%',
            padding: '9px 14px',
            borderRadius: 12,
            background: 'linear-gradient(90deg, #2b70f6 0%, #3b82f6 100%)',
            color: '#ffffff',
            fontSize: 13,
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
          }}
        >
          <MapPin size={14} />
          <span>跳转到此站点继续演示（t = {station.tau.toFixed(1)}s）</span>
        </button>
      )}
    </div>
  );
};
