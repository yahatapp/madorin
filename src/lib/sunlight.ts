import type {
  BuildingFloorConfig,
  CardinalDirection,
  FloorLevel,
  PlacedElement,
  PlacedWindow,
  SunlightSeason,
  SunlightTimeSlot,
  WindowType,
} from "@/types/floor-plan";
import { getFloorBlocks, isPointInRects } from "./floor-plan-geometry";

export interface SolarPosition {
  /** 太陽方位角 (北=0°, 東=90°, 南=180°, 西=270°) */
  azimuthDeg: number;
  /** 太陽高度角 (度, 0..90) */
  altitudeDeg: number;
  /** 簡易影の倍率 (建物の高さに対して影が伸びる長さの係数 = 1 / tan(altitude)) */
  shadowLengthFactor: number;
  /** 表示用ラベル */
  label: string;
}

/**
 * 日本標準緯度（北緯約35度・東京/名古屋/大阪帯）における超簡易日当たりシミュレーション用の太陽位置テーブル
 */
const SOLAR_TABLE: Record<
  SunlightSeason,
  Record<SunlightTimeSlot, { azimuthDeg: number; altitudeDeg: number; label: string }>
> = {
  winter_solstice: {
    morning: { azimuthDeg: 126, altitudeDeg: 14, label: "冬至 朝 (8:00頃)" },
    noon: { azimuthDeg: 180, altitudeDeg: 31, label: "冬至 昼 (12:00頃)" },
    afternoon: { azimuthDeg: 234, altitudeDeg: 14, label: "冬至 夕 (16:00頃)" },
  },
  equinox: {
    morning: { azimuthDeg: 105, altitudeDeg: 28, label: "春秋分 朝 (8:00頃)" },
    noon: { azimuthDeg: 180, altitudeDeg: 55, label: "春秋分 昼 (12:00頃)" },
    afternoon: { azimuthDeg: 255, altitudeDeg: 28, label: "春秋分 夕 (16:00頃)" },
  },
  summer_solstice: {
    morning: { azimuthDeg: 84, altitudeDeg: 38, label: "夏至 朝 (8:00頃)" },
    noon: { azimuthDeg: 180, altitudeDeg: 78, label: "夏至 昼 (12:00頃)" },
    afternoon: { azimuthDeg: 276, altitudeDeg: 38, label: "夏至 夕 (16:00頃)" },
  },
};

export function getSolarPosition(
  season: SunlightSeason,
  timeSlot: SunlightTimeSlot,
  northAngleDeg = 0,
): SolarPosition {
  const base = SOLAR_TABLE[season][timeSlot];
  const rad = (base.altitudeDeg * Math.PI) / 180;
  const shadowLengthFactor = Number((1 / Math.tan(rad)).toFixed(2));
  const adjustedAzimuth = ((base.azimuthDeg + northAngleDeg) % 360 + 360) % 360;

  return {
    azimuthDeg: adjustedAzimuth,
    altitudeDeg: base.altitudeDeg,
    shadowLengthFactor,
    label: base.label,
  };
}

/**
 * 建物の高さ (mm) と季節・時間帯から、水平投影上の日影オフセット (dxMm, dyMm) を算出する。
 * キャンバス座標系は画面上=Y負方向、画面右=X正方向とする。
 */
export function computeShadowVectorMm(
  buildingHeightMm: number,
  solar: SolarPosition,
): { dxMm: number; dyMm: number; shadowLengthMm: number } {
  const shadowLengthMm = Math.round(buildingHeightMm * solar.shadowLengthFactor);
  // 太陽方位角の反対方向（+180度）へ影が落ちる
  const shadowAzimuthRad = (((solar.azimuthDeg + 180) % 360) * Math.PI) / 180;
  const dxMm = Math.round(Math.sin(shadowAzimuthRad) * shadowLengthMm);
  const dyMm = Math.round(-Math.cos(shadowAzimuthRad) * shadowLengthMm);
  return { dxMm, dyMm, shadowLengthMm };
}

/**
 * 道路幅員(mm)に基づく簡易セットバック距離(mm)の算出（建築基準法42条2項道路の標準目安: 中心線から2m後退）
 */
export function calculateRoadSetbackMm(roadWidthMm: number, autoSetback: boolean): number {
  if (!autoSetback || roadWidthMm >= 4000) {
    return 0;
  }
  return Math.max(0, Math.round((4000 - roadWidthMm) / 2));
}

export const WINDOW_HEIGHT_SPECS: Record<WindowType, { topMm: number; sillMm: number }> = {
  full: { topMm: 2000, sillMm: 0 },
  waist: { topMm: 2000, sillMm: 900 },
  high: { topMm: 2400, sillMm: 1800 },
};

export interface WindowSegmentMm {
  x1Mm: number;
  y1Mm: number;
  x2Mm: number;
  y2Mm: number;
  wallSide: CardinalDirection;
}

export interface PointMm {
  xMm: number;
  yMm: number;
}

export interface WindowLightPolygon {
  windowId: string;
  floor: FloorLevel;
  polygon: [PointMm, PointMm, PointMm, PointMm];
  intensity: number;
  incidence: number;
  reachMm: number;
}

export interface RoomIllumination {
  isSunlit: boolean;
  level: number;
}

const WALL_OUTWARD_NORMALS: Record<CardinalDirection, { nx: number; ny: number }> = {
  N: { nx: 0, ny: -1 },
  E: { nx: 1, ny: 0 },
  S: { nx: 0, ny: 1 },
  W: { nx: -1, ny: 0 },
};

/**
 * 窓の wallSide / offsetAlongWallMm / widthMm から、建物ローカル座標上の外壁線分を求める。
 * L字・コの字・カスタムブロックでは、指定位置に該当する最も外側のブロック辺へ吸着する。
 */
export function resolveWindowSegment(
  win: PlacedWindow,
  floorConfig: BuildingFloorConfig,
): WindowSegmentMm {
  const blocks = getFloorBlocks(floorConfig);
  const w = Math.max(300, Math.round(win.widthMm));
  const isHorizontal = win.wallSide === "N" || win.wallSide === "S";
  const spanMax = isHorizontal ? floorConfig.boundingWidthMm : floorConfig.boundingDepthMm;
  const clampedStart = Math.max(0, Math.min(Math.max(0, spanMax - w), Math.round(win.offsetAlongWallMm)));
  const center = clampedStart + w / 2;

  if (isHorizontal) {
    const candidates = blocks.filter((b) => center >= b.xMm && center <= b.xMm + b.widthMm);
    const pool = candidates.length > 0 ? candidates : blocks;
    const chosen =
      win.wallSide === "N"
        ? pool.reduce((best, b) => (b.yMm < best.yMm ? b : best), pool[0])
        : pool.reduce((best, b) => (b.yMm + b.depthMm > best.yMm + best.depthMm ? b : best), pool[0]);

    const xMin = chosen.xMm;
    const xMax = chosen.xMm + chosen.widthMm;
    const effW = Math.min(w, Math.max(100, xMax - xMin));
    const x1 = Math.max(xMin, Math.min(xMax - effW, clampedStart));
    const y = win.wallSide === "N" ? chosen.yMm : chosen.yMm + chosen.depthMm;
    return { x1Mm: Math.round(x1), y1Mm: Math.round(y), x2Mm: Math.round(x1 + effW), y2Mm: Math.round(y), wallSide: win.wallSide };
  }

  const candidates = blocks.filter((b) => center >= b.yMm && center <= b.yMm + b.depthMm);
  const pool = candidates.length > 0 ? candidates : blocks;
  const chosen =
    win.wallSide === "W"
      ? pool.reduce((best, b) => (b.xMm < best.xMm ? b : best), pool[0])
      : pool.reduce((best, b) => (b.xMm + b.widthMm > best.xMm + best.widthMm ? b : best), pool[0]);

  const yMin = chosen.yMm;
  const yMax = chosen.yMm + chosen.depthMm;
  const effW = Math.min(w, Math.max(100, yMax - yMin));
  const y1 = Math.max(yMin, Math.min(yMax - effW, clampedStart));
  const x = win.wallSide === "W" ? chosen.xMm : chosen.xMm + chosen.widthMm;
  return { x1Mm: Math.round(x), y1Mm: Math.round(y1), x2Mm: Math.round(x), y2Mm: Math.round(y1 + effW), wallSide: win.wallSide };
}

/**
 * 窓の位置・向き・種別と太陽位置から、室内へ差し込む直射光の光帯ポリゴン（建物ローカル座標）を算出する。
 */
export function computeWindowLightPolygon(
  win: PlacedWindow,
  floorConfig: BuildingFloorConfig,
  solar: SolarPosition,
): WindowLightPolygon | null {
  const azRad = (solar.azimuthDeg * Math.PI) / 180;
  // 太陽が存在する方向への単位ベクトル（画面上=北=-Y、右=東=+X）
  const sunDirX = Math.sin(azRad);
  const sunDirY = -Math.cos(azRad);
  const normal = WALL_OUTWARD_NORMALS[win.wallSide];
  const incidence = sunDirX * normal.nx + sunDirY * normal.ny;

  if (incidence <= 0.08) {
    return null;
  }

  const seg = resolveWindowSegment(win, floorConfig);
  const spec = WINDOW_HEIGHT_SPECS[win.windowType];
  const rayDirX = -sunDirX;
  const rayDirY = -sunDirY;

  const nearDistMm = Math.min(12000, Math.round(spec.sillMm * solar.shadowLengthFactor));
  const farDistMm = Math.min(12000, Math.round(spec.topMm * solar.shadowLengthFactor));
  const reachMm = Math.max(0, farDistMm - nearDistMm);

  const p1: PointMm = {
    xMm: Math.round(seg.x1Mm + rayDirX * nearDistMm),
    yMm: Math.round(seg.y1Mm + rayDirY * nearDistMm),
  };
  const p2: PointMm = {
    xMm: Math.round(seg.x2Mm + rayDirX * nearDistMm),
    yMm: Math.round(seg.y2Mm + rayDirY * nearDistMm),
  };
  const p3: PointMm = {
    xMm: Math.round(seg.x2Mm + rayDirX * farDistMm),
    yMm: Math.round(seg.y2Mm + rayDirY * farDistMm),
  };
  const p4: PointMm = {
    xMm: Math.round(seg.x1Mm + rayDirX * farDistMm),
    yMm: Math.round(seg.y1Mm + rayDirY * farDistMm),
  };

  const intensity = Math.min(1, Math.max(0.18, Number((incidence * 0.95).toFixed(2))));

  return {
    windowId: win.id,
    floor: win.floor,
    polygon: [p1, p2, p3, p4],
    intensity,
    incidence: Number(incidence.toFixed(2)),
    reachMm,
  };
}

function isPointInPolygon(px: number, py: number, polygon: ReadonlyArray<PointMm>): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].xMm;
    const yi = polygon[i].yMm;
    const xj = polygon[j].xMm;
    const yj = polygon[j].yMm;

    const intersect =
      yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) {
      inside = !inside;
    }
  }
  return inside;
}

/**
 * 5×5グリッドサンプルを用いて、各配置要素が室内光帯ポリゴンに入っている度合いを算出する。
 */
export function computeRoomIllumination(
  elements: ReadonlyArray<PlacedElement>,
  floorConfig: BuildingFloorConfig,
  windows: ReadonlyArray<PlacedWindow>,
  solar: SolarPosition,
): Record<string, RoomIllumination> {
  const blocks = getFloorBlocks(floorConfig);
  const floorWindows = windows.filter((w) => w.floor === floorConfig.floor);
  const lightPolys = floorWindows
    .map((w) => computeWindowLightPolygon(w, floorConfig, solar))
    .filter((p): p is WindowLightPolygon => p !== null);

  const result: Record<string, RoomIllumination> = {};
  const floorElements = elements.filter((el) => el.floor === floorConfig.floor);

  for (const el of floorElements) {
    if (lightPolys.length === 0) {
      result[el.id] = { isSunlit: false, level: 0 };
      continue;
    }
    let litScore = 0;
    const gridN = 5;
    const total = gridN * gridN;

    for (let gx = 0; gx < gridN; gx++) {
      const px = el.xMm + ((gx + 0.5) / gridN) * el.widthMm;
      for (let gy = 0; gy < gridN; gy++) {
        const py = el.yMm + ((gy + 0.5) / gridN) * el.depthMm;
        if (!isPointInRects(px, py, blocks)) continue;

        let bestIntensity = 0;
        for (const poly of lightPolys) {
          if (isPointInPolygon(px, py, poly.polygon)) {
            if (poly.intensity > bestIntensity) {
              bestIntensity = poly.intensity;
            }
          }
        }
        litScore += bestIntensity;
      }
    }

    const level = Math.min(1, Number((litScore / total).toFixed(2)));
    result[el.id] = {
      isSunlit: level >= 0.04,
      level,
    };
  }

  return result;
}
