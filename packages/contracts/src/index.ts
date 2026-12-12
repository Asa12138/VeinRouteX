/**
 * Frozen shared contracts for VeinRouteX (血管打车) V2 Whole-Body Atlas Monorepo.
 * Shared across @vein-taxi/anatomy, route-engine, simulation, storytelling, content, api, and web.
 */

export type ContentPackId = 'circulation_basic' | 'pharma_special';
export type DisplayMode = 'story' | 'anatomy';

export interface VersionStamp {
  graphVersion: string;
  modelVersion: string;
  contentVersion: string;
}

export interface Vec2 {
  x: number;
  y: number;
}

export type Pt = [number, number];

export type TrafficKind = 'smooth' | 'slow' | 'jam' | 'severe' | 'work' | 'walk';
export type RoadKind = 'artery' | 'vein' | 'capillary' | 'heart' | 'tissue';
export type CirculationKind = 'systemic' | 'pulmonary' | 'portal' | 'microcirculation';
export type BodyRegionId = 'head' | 'neck' | 'thorax' | 'abdomen' | 'pelvis' | 'upper_limb' | 'lower_limb';

export type SubstanceId =
  | 'ibuprofen'
  | 'rbc_oxygen'
  | 'iv_tracer'
  | 'caffeine'
  | 'nitroglycerin'
  | 'glucose';

export type CarrierId = 'albumin' | 'erythrocyte' | 'free_plasma';

export type AdministrationId =
  | 'oral'
  | 'iv_arm'
  | 'pulmonary_circuit'
  | 'systemic_circuit'
  | 'sublingual'
  | 'inhaled';

export type TargetRegionId =
  | 'left_temple'
  | 'left_knee'
  | 'left_heart'
  | 'right_kidney'
  | 'head_vessels'
  | 'cerebral_capillary'
  | 'coronary_myocardium'
  | 'right_index_finger'
  | 'left_big_toe'
  | 'stomach'
  | 'spleen'
  | 'pancreas'
  | 'left_eye';

export type ManeuverIconKind =
  | 'straight'
  | 'left'
  | 'right'
  | 'keepRight'
  | 'check'
  | 'loop'
  | 'boost'
  | 'walk'
  | 'arrive';

export interface AnatomicalNode {
  id: string;
  nameZh: string;
  storyNameZh: string;
  nameEn: string;
  x: number;
  y: number;
  kind: 'organ' | 'chamber' | 'junction' | 'capillary_bed' | 'entry' | 'target' | 'work';
  side?: 'left' | 'right';
  region?: BodyRegionId;
  chestDetail?: boolean;
  organId?: string;
  /** Standard ontology IDs grounded in HuBMAP HRA-VCCF / UBERON / FMA */
  uberonId?: string;
  fmaId?: string;
  /** Searchable Chinese/English/colloquial/symptom aliases for free-form O/D input */
  aliases?: string[];
  searchable?: boolean;
  popularity?: number;
  diameterMm?: number;
  summaryStory: string;
  summaryAnatomy: string;
  physiologyNote?: string;
  evidenceIds: string[];
}

export interface VesselEdge {
  id: string;
  from: string;
  to: string;
  nameZh: string;
  storyNameZh: string;
  nameEn: string;
  kind: RoadKind;
  circulation: CirculationKind;
  oxygenated: boolean;
  major: boolean;
  /** Ordered world coordinates from `from` node to `to` node in 1080x4760 body map space */
  pts: Pt[];
  physiologicalLengthCm: number;
  nominalSpeedCmps: number;
  diameterMm?: number;
  traffic: TrafficKind;
  allowedCarriers: CarrierId[];
  uberonId?: string;
  fmaId?: string;
  vccfVesselName?: string;
  evidenceIds: string[];
  reviewStatus: 'approved' | 'draft';
}

export interface CatalogOrgan {
  id: string;
  nameZh: string;
  storyNameZh: string;
  nameEn: string;
  region: BodyRegionId;
  uberonId: string;
  fmaId?: string;
  /** Default anatomical node used when user clicks "设为起点" / "设为终点" on this organ */
  primaryNodeId: string;
  x: number;
  y: number;
  color: string;
  summaryStory: string;
  summaryAnatomy: string;
  fact: string;
  aliases: string[];
  evidenceIds: string[];
}

export interface CatalogEvidence {
  id: string;
  title: string;
  source: string;
  url: string;
  note: string;
}

export interface CatalogSubstance {
  id: SubstanceId;
  nameZh: string;
  storyNameZh: string;
  taglineStory: string;
  taglineAnatomy: string;
  contentPack: ContentPackId;
  defaultCarrierId: CarrierId;
  allowedCarriers: CarrierId[];
  allowedAdministrations: AdministrationId[];
  allowedTargets: TargetRegionId[];
  color: string;
  icon: 'pill' | 'rbc' | 'syringe' | 'coffee' | 'heart' | 'sugar';
}

export interface CatalogCarrier {
  id: CarrierId;
  nameZh: string;
  storyNameZh: string;
  driverName: string;
  descriptionStory: string;
  descriptionAnatomy: string;
  color: string;
}

export interface CatalogAdministration {
  id: AdministrationId;
  nameZh: string;
  storyNameZh: string;
  originNodeId: string;
  descriptionStory: string;
  descriptionAnatomy: string;
}

export interface CatalogTarget {
  id: TargetRegionId;
  nameZh: string;
  storyNameZh: string;
  nodeId: string;
  descriptionStory: string;
  descriptionAnatomy: string;
}

export interface CatalogPresetSummary {
  id: string;
  contentPack: ContentPackId;
  featured?: boolean;
  badge?: string;
  titleStory: string;
  titleAnatomy: string;
  subtitleStory: string;
  subtitleAnatomy: string;
  substanceId: SubstanceId;
  carrierId: CarrierId;
  administration: AdministrationId | 'custom_node';
  originNodeId?: string;
  destinationNodeId?: string;
  targetId: TargetRegionId;
  totalCm: number;
  totalTauS: number;
  atpCost: number;
  accentColor: string;
}

export interface AtlasStats {
  nodeCount: number;
  edgeCount: number;
  organCount: number;
  vccfVesselCount: number;
}

export interface CatalogResponse {
  versions: VersionStamp;
  disclaimer: string;
  atlasStats: AtlasStats;
  contentPacks: Array<{
    id: ContentPackId;
    nameZh: string;
    description: string;
    enabledByDefault: boolean;
  }>;
  substances: CatalogSubstance[];
  carriers: CatalogCarrier[];
  administrations: CatalogAdministration[];
  targets: CatalogTarget[];
  presets: CatalogPresetSummary[];
  evidences: Record<string, CatalogEvidence>;
  organs: CatalogOrgan[];
  nodes: AnatomicalNode[];
  edges: VesselEdge[];
}

export interface RouteControlPoint {
  x: number;
  y: number;
  t: number;
  nodeId?: string;
}

export interface TrafficRange {
  u0: number;
  u1: number;
  kind: TrafficKind;
  edgeId: string;
}

export interface ScatterBranch {
  id: string;
  labelStory: string;
  labelAnatomy: string;
  splitU: number;
  splitTau: number;
  pts: Pt[];
  color: string;
}

export interface ResolvedRouteSegment {
  edgeId: string;
  fromNodeId: string;
  toNodeId: string;
  nameZh: string;
  storyNameZh: string;
  kind: RoadKind;
  circulation: CirculationKind;
  oxygenated: boolean;
  traffic: TrafficKind;
  u0: number;
  u1: number;
  tau0: number;
  tau1: number;
  durationMs: number;
  lengthCm: number;
  diameterMm?: number;
  uberonId?: string;
  fmaId?: string;
}

export interface TripStation {
  nodeId: string;
  u: number;
  tau: number;
  x: number;
  y: number;
  nameStory: string;
  nameAnatomy: string;
  summaryStory: string;
  summaryAnatomy: string;
  physiologyNote?: string;
  uberonId?: string;
  fmaId?: string;
  evidenceIds: string[];
  highlightBadge?: string;
}

export interface TripManeuver {
  untilTau: number;
  icon: ManeuverIconKind;
  actionStory: string;
  roadStory: string;
  actionAnatomy: string;
  roadAnatomy: string;
}

export interface TripEventCard {
  id: string;
  startTau: number;
  endTau: number;
  tone: 'jam' | 'work' | 'walk' | 'info';
  titleStory: string;
  bodyStory: string;
  titleAnatomy: string;
  bodyAnatomy: string;
  remainingTargetTau?: number;
}

export interface PulmonaryStage {
  name: string;
  detailStory: string;
  detailAnatomy: string;
  color: string;
  untilTau: number;
}

export interface BookingMeta {
  originLabelStory: string;
  originLabelAnatomy: string;
  targetLabelStory: string;
  targetLabelAnatomy: string;
  vehicleTier: string;
  vehicleDesc: string;
  driverName: string;
  driverTitle: string;
  atpCost: number;
  rideBadgeColor: string;
  driverFrom: Vec2;
  dispatchNote: string;
  urgedNote: string;
  arrivalMechanismStory: string;
  arrivalMechanismAnatomy: string;
  arrivalWaitNote?: string;
}

export interface RoutePhysiologySummary {
  passesLiverFirstPass: boolean;
  passesPulmonaryLoop: boolean;
  passesHeart: boolean;
  passesCoronary: boolean;
  passesBrainBBB: boolean;
  passesKidney: boolean;
  isRoundTrip: boolean;
  vesselCount: number;
  organStops: string[];
}

export interface ResolvedTrip {
  routeId: string;
  presetId?: string;
  routeKind?: 'preset' | 'custom_combo' | 'point_to_point';
  status: 'supported';
  contentPack: ContentPackId;
  versions: VersionStamp;
  modelKind: 'illustrative' | 'teaching_l1';
  titleStory: string;
  titleAnatomy: string;
  subtitleStory: string;
  subtitleAnatomy: string;
  substanceId: SubstanceId;
  carrierId: CarrierId;
  administration: AdministrationId | 'custom_node';
  originNodeId: string;
  destinationNodeId: string;
  targetId: string;
  routeSummary: RoutePhysiologySummary;
  booking: BookingMeta;
  geometry: {
    controlPoints: RouteControlPoint[];
    totalCm: number;
    totalTauS: number;
    peakSpeedCmps: number;
    avgSpeedCmps: number;
    walkStartU?: number;
    trafficRanges: TrafficRange[];
    turnArrows: Array<{ u: number; nodeId?: string }>;
    pulmonaryCrossing?: { fromU: number; toU: number };
    scatterBranches: ScatterBranch[];
  };
  simulation: {
    speedKeys: Array<[number, number]>;
    uKnots: Array<[number, number]>;
    ratePlan: Array<[number, number]>;
    landmarksTau: Record<string, number>;
  };
  segments: ResolvedRouteSegment[];
  stations: TripStation[];
  maneuvers: TripManeuver[];
  events: TripEventCard[];
  pulmonaryWindow?: {
    startTau: number;
    endTau: number;
    stages: PulmonaryStage[];
  };
  cameraFocusHints: {
    chestStartTau?: number;
    chestEndTau?: number;
    overviewCy: number;
    overviewScale: number;
  };
  evidenceIds: string[];
  scientificNote: string;
}

export type UnsupportedReasonCode =
  | 'UNSUPPORTED_ADMINISTRATION'
  | 'CELL_CANNOT_CROSS_EPITHELIUM'
  | 'BARRIER_NOT_VERIFIED'
  | 'ROUTE_NOT_PHYSIOLOGICAL'
  | 'CONTENT_NOT_REVIEWED'
  | 'NODE_NOT_FOUND';

export interface UnsupportedRouteResponse {
  status: 'unsupported';
  code: UnsupportedReasonCode;
  title: string;
  explanationStory: string;
  explanationAnatomy: string;
  suggestedPresetIds: string[];
  allowedAdministrations?: AdministrationId[];
  allowedTargets?: TargetRegionId[];
  evidenceIds: string[];
}

export type ResolveRouteResponse = ResolvedTrip | UnsupportedRouteResponse;

export interface ResolveRouteRequest {
  substanceId: SubstanceId;
  carrierId?: CarrierId;
  administration: AdministrationId;
  targetId: TargetRegionId;
  mode?: DisplayMode;
  graphVersion?: string;
}

export interface PlanRouteRequest {
  originNodeId: string;
  destinationNodeId: string;
  substanceId?: SubstanceId;
  carrierId?: CarrierId;
  mode?: DisplayMode;
  allowRoundTrip?: boolean;
  graphVersion?: string;
}

export interface SearchNodeResult {
  nodeId: string;
  nameZh: string;
  storyNameZh: string;
  nameEn: string;
  kind: AnatomicalNode['kind'];
  region?: BodyRegionId;
  organId?: string;
  uberonId?: string;
  fmaId?: string;
  aliases: string[];
  matchedAlias?: string;
  score: number;
}

export interface SearchResponse {
  query: string;
  total: number;
  results: SearchNodeResult[];
}

export interface CreateShareRequest {
  presetId?: string;
  originNodeId?: string;
  destinationNodeId?: string;
  substanceId: SubstanceId;
  carrierId: CarrierId;
  administration?: AdministrationId | 'custom_node';
  targetId?: string;
  mode: DisplayMode;
  speed: number;
  rating?: number;
  note?: string;
}

export interface ShareRecord {
  code: string;
  createdAt: string;
  versions: VersionStamp;
  payload: CreateShareRequest;
  routeId: string;
  titleStory: string;
  titleAnatomy: string;
}

export interface TelemetryEvent {
  type: 'trip_start' | 'trip_complete' | 'poster_export' | 'share_create' | 'station_click' | 'mode_switch' | 'custom_plan';
  presetId?: string;
  routeId?: string;
  mode?: DisplayMode;
  stationId?: string;
  timestamp: string;
}

export interface EventBatchRequest {
  events: TelemetryEvent[];
}

export interface PopularStatsResponse {
  totalTripsStarted: number;
  totalTripsCompleted: number;
  totalPostersExported: number;
  totalSharesCreated: number;
  topPresets: Array<{ presetId: string; count: number }>;
}
