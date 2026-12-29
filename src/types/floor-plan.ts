/**
 * 家づくり間取り検討アプリ ドメイン型定義
 * 内部寸法はすべてミリメートル (mm) の整数値で保持し、尺モジュール (910mm / 455mm) との整合と誤差ゼロを保証する。
 */

export type CardinalDirection = "N" | "E" | "S" | "W";

export interface OrientationConfig {
  /** 北が上(0度)を基準とした時計回りの敷地回転角 (0..359) */
  northAngleDeg: number;
}

export interface SharedAreaRect {
  id: string;
  label: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
}

export interface FrontRoadConfig {
  /** 敷地のどちら側に前面道路が接しているか */
  direction: CardinalDirection;
  /** 前面道路の幅員 (mm) */
  widthMm: number;
  /** セットバック距離 (mm): 4000mm未満道路の場合、道路中心線から2000mm後退等を計算 */
  setbackMm: number;
  /** 4m未満道路の自動セットバック計算を有効にするか */
  autoSetback: boolean;
  /** 共用部分・旗竿通路・位置指定道路などの敷地内共用持分領域 */
  sharedAreas: SharedAreaRect[];
}

export interface LandConfig {
  /** 敷地の間口 (東西方向を基本とする幅, mm) */
  widthMm: number;
  /** 敷地の奥行 (南北方向を基本とする奥行, mm) */
  depthMm: number;
  frontRoad: FrontRoadConfig;
  orientation: OrientationConfig;
}

export type BuildingShapeType = "rect" | "l_shape" | "u_shape" | "custom_blocks";

export type FloorLevel = 1 | 2;

export type PlacementFloor = FloorLevel | "lot";

export interface BuildingBlockRect {
  id: string;
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
}

export type NotchCorner = "NE" | "NW" | "SE" | "SW";

export type UOpeningSide = "N" | "E" | "S" | "W";

export interface BuildingShapeParams {
  notchCorner?: NotchCorner;
  notchWidthMm?: number;
  notchDepthMm?: number;
  uOpeningSide?: UOpeningSide;
  uOpeningWidthMm?: number;
  uOpeningDepthMm?: number;
}

export type WindowType = "full" | "waist" | "high";

export interface PlacedWindow {
  id: string;
  floor: FloorLevel;
  /** 建物ローカル外形上の接する外壁方位 */
  wallSide: CardinalDirection;
  /** 外壁端（N/Sは左端X、E/Wは上端Y）からのオフセット (mm) */
  offsetAlongWallMm: number;
  /** 開口幅 (mm) */
  widthMm: number;
  /** 窓種別: 掃き出し / 腰窓 / 高窓 */
  windowType: WindowType;
  label?: string;
}

export interface BuildingFloorConfig {
  floor: FloorLevel;
  /** 建物外形タイプ */
  shapeType: BuildingShapeType;
  /** 敷地原点からのオフセットX (mm) */
  offsetXMm: number;
  /** 敷地原点からのオフセットY (mm) */
  offsetYMm: number;
  /** 外接矩形の幅 (mm) */
  boundingWidthMm: number;
  /** 外接矩形の奥行 (mm) */
  boundingDepthMm: number;
  /** L字・コの字形状の切り欠きパラメータ */
  shapeParams?: BuildingShapeParams;
  /** L字型・コの字型・カスタム構成用の矩形ブロック群 (建物ローカル座標 mm) */
  blocks: BuildingBlockRect[];
  /** 階高 (mm) — 簡易日当たりシミュレーションの影長さ算出にも利用 */
  floorHeightMm: number;
}

export interface BuildingConfig {
  floors: {
    1: BuildingFloorConfig;
    2: BuildingFloorConfig;
  };
  /** 屋根・最高高さ (mm) */
  totalHeightMm: number;
}

export type ElementCategory =
  | "room"
  | "wet_area"
  | "stairs"
  | "entrance"
  | "storage"
  | "vehicle"
  | "zone";

export type ParameterSpec =
  | {
      key: string;
      label: string;
      type: "number";
      unit: "mm" | "段" | "帖" | "枚";
      min: number;
      max: number;
      step: number;
      defaultValue: number;
    }
  | {
      key: string;
      label: string;
      type: "select";
      options: ReadonlyArray<{ label: string; value: string }>;
      defaultValue: string;
    }
  | {
      key: string;
      label: string;
      type: "boolean";
      defaultValue: boolean;
    };

export interface PresetDefinition {
  id: string;
  name: string;
  shortLabel: string;
  category: ElementCategory;
  allowedFloors: PlacementFloor[];
  defaultWidthMm: number;
  defaultDepthMm: number;
  minWidthMm: number;
  maxWidthMm: number;
  minDepthMm: number;
  maxDepthMm: number;
  /** 1Fと2Fで位置を揃えるべき要素か (例: 階段・PS・吹抜) */
  syncAcrossFloors?: boolean;
  /** 要素ごとに変更可能なパラメータ定義 */
  parameters: ParameterSpec[];
}

export interface PlacedElement {
  id: string;
  presetId: string;
  label: string;
  category: ElementCategory;
  floor: PlacementFloor;
  /** 建物ローカル座標 (floor: 1|2) または 敷地座標 (floor: "lot") の mm */
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
  rotationDeg: 0 | 90 | 180 | 270;
  params: Record<string, number | string | boolean>;
}

export type SunlightSeason = "winter_solstice" | "equinox" | "summer_solstice";

export type SunlightTimeSlot = "morning" | "noon" | "afternoon";

export interface SunlightSimulationState {
  enabled: boolean;
  season: SunlightSeason;
  timeSlot: SunlightTimeSlot;
}

export interface FloorPlanDocument {
  schemaVersion: 1;
  /** グリッドスナップ基本単位 (尺モジュール 455mm または メーターモジュール 500mm) */
  gridModuleMm: 455 | 500;
  land: LandConfig;
  building: BuildingConfig;
  elements: PlacedElement[];
  /** 外壁に配置する窓アイテム群（日当たり室内光帯シミュレーション用） */
  windows?: PlacedWindow[];
  sunlight: SunlightSimulationState;
}

export interface FloorPlanSummary {
  id: string;
  ownerLineUserId: string;
  title: string;
  shareToken: string;
  isShared: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FloorPlanDetail extends FloorPlanSummary {
  planData: FloorPlanDocument;
}

export const MAX_PLANS_PER_USER = 5;

export function resolveMaxPlansPerUser(raw?: string | null): number {
  if (raw === undefined || raw === null || raw.trim() === "") {
    return MAX_PLANS_PER_USER;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return MAX_PLANS_PER_USER;
  }
  return Math.min(parsed, MAX_PLANS_PER_USER);
}

export const SHAKU_MODULE_MM = 910;
export const HALF_SHAKU_MODULE_MM = 455;
export const TSUBO_TO_SQM = 3.305785;
export const JO_TO_SQM = 1.65289; // 江戸間/標準1820×910換算 (1坪 = 2帖)
