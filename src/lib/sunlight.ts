import type { SunlightSeason, SunlightTimeSlot } from "@/types/floor-plan";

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
