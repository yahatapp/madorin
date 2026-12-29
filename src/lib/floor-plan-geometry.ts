import type {
  BuildingBlockRect,
  BuildingFloorConfig,
  BuildingShapeParams,
  BuildingShapeType,
  FloorPlanDocument,
  LandConfig,
} from "@/types/floor-plan";
import { HALF_SHAKU_MODULE_MM, JO_TO_SQM, TSUBO_TO_SQM } from "@/types/floor-plan";

export interface RectMm {
  xMm: number;
  yMm: number;
  widthMm: number;
  depthMm: number;
}

const MIN_LEG_MM = 1820;

export function snapToGrid(valueMm: number, stepMm: number): number {
  if (!Number.isFinite(stepMm) || stepMm <= 0) {
    return Math.round(valueMm);
  }
  return Math.round(valueMm / stepMm) * stepMm;
}

export function formatJo(widthMm: number, depthMm: number): number {
  const areaSqm = (Math.max(0, widthMm) * Math.max(0, depthMm)) / 1_000_000;
  return Math.round((areaSqm / JO_TO_SQM) * 10) / 10;
}

export function generateBuildingBlocks(
  shapeType: BuildingShapeType,
  boundingWidthMm: number,
  boundingDepthMm: number,
  shapeParams?: BuildingShapeParams,
  existingBlocks?: BuildingBlockRect[],
): BuildingBlockRect[] {
  const w = Math.max(MIN_LEG_MM, Math.round(boundingWidthMm));
  const d = Math.max(MIN_LEG_MM, Math.round(boundingDepthMm));

  if (shapeType === "custom_blocks") {
    return normalizeCustomBlocks(existingBlocks, w, d).blocks;
  }

  if (shapeType === "rect") {
    return [{ id: "block-main", xMm: 0, yMm: 0, widthMm: w, depthMm: d }];
  }

  if (shapeType === "l_shape") {
    const corner = shapeParams?.notchCorner ?? "NE";
    const maxNotchW = Math.max(HALF_SHAKU_MODULE_MM, w - MIN_LEG_MM);
    const maxNotchD = Math.max(HALF_SHAKU_MODULE_MM, d - MIN_LEG_MM);
    const nw = Math.min(
      Math.max(HALF_SHAKU_MODULE_MM, Math.round(shapeParams?.notchWidthMm ?? w * 0.35)),
      maxNotchW,
    );
    const nd = Math.min(
      Math.max(HALF_SHAKU_MODULE_MM, Math.round(shapeParams?.notchDepthMm ?? d * 0.35)),
      maxNotchD,
    );

    if (w <= MIN_LEG_MM || d <= MIN_LEG_MM) {
      return [{ id: "block-main", xMm: 0, yMm: 0, widthMm: w, depthMm: d }];
    }

    switch (corner) {
      case "NE":
        return [
          { id: "block-l-1", xMm: 0, yMm: 0, widthMm: w - nw, depthMm: nd },
          { id: "block-l-2", xMm: 0, yMm: nd, widthMm: w, depthMm: d - nd },
        ];
      case "NW":
        return [
          { id: "block-l-1", xMm: nw, yMm: 0, widthMm: w - nw, depthMm: nd },
          { id: "block-l-2", xMm: 0, yMm: nd, widthMm: w, depthMm: d - nd },
        ];
      case "SE":
        return [
          { id: "block-l-1", xMm: 0, yMm: 0, widthMm: w, depthMm: d - nd },
          { id: "block-l-2", xMm: 0, yMm: d - nd, widthMm: w - nw, depthMm: nd },
        ];
      case "SW":
        return [
          { id: "block-l-1", xMm: 0, yMm: 0, widthMm: w, depthMm: d - nd },
          { id: "block-l-2", xMm: nw, yMm: d - nd, widthMm: w - nw, depthMm: nd },
        ];
    }
  }

  // u_shape
  const side = shapeParams?.uOpeningSide ?? "S";
  if (side === "N" || side === "S") {
    const maxOpenW = Math.max(HALF_SHAKU_MODULE_MM, w - MIN_LEG_MM * 2);
    if (w <= MIN_LEG_MM * 2 || d <= MIN_LEG_MM) {
      return [{ id: "block-main", xMm: 0, yMm: 0, widthMm: w, depthMm: d }];
    }
    const ow = Math.min(
      Math.max(HALF_SHAKU_MODULE_MM, Math.round(shapeParams?.uOpeningWidthMm ?? w * 0.34)),
      maxOpenW,
    );
    const maxOpenD = Math.max(HALF_SHAKU_MODULE_MM, d - MIN_LEG_MM);
    const od = Math.min(
      Math.max(HALF_SHAKU_MODULE_MM, Math.round(shapeParams?.uOpeningDepthMm ?? d * 0.38)),
      maxOpenD,
    );
    const leftW = Math.round((w - ow) / 2);
    const rightX = leftW + ow;
    const rightW = w - rightX;

    if (side === "S") {
      return [
        { id: "block-u-spine", xMm: 0, yMm: 0, widthMm: w, depthMm: d - od },
        { id: "block-u-left", xMm: 0, yMm: d - od, widthMm: leftW, depthMm: od },
        { id: "block-u-right", xMm: rightX, yMm: d - od, widthMm: rightW, depthMm: od },
      ];
    }
    return [
      { id: "block-u-left", xMm: 0, yMm: 0, widthMm: leftW, depthMm: od },
      { id: "block-u-right", xMm: rightX, yMm: 0, widthMm: rightW, depthMm: od },
      { id: "block-u-spine", xMm: 0, yMm: od, widthMm: w, depthMm: d - od },
    ];
  } else {
    const maxOpenD = Math.max(HALF_SHAKU_MODULE_MM, d - MIN_LEG_MM * 2);
    if (d <= MIN_LEG_MM * 2 || w <= MIN_LEG_MM) {
      return [{ id: "block-main", xMm: 0, yMm: 0, widthMm: w, depthMm: d }];
    }
    const od = Math.min(
      Math.max(HALF_SHAKU_MODULE_MM, Math.round(shapeParams?.uOpeningDepthMm ?? d * 0.34)),
      maxOpenD,
    );
    const maxOpenW = Math.max(HALF_SHAKU_MODULE_MM, w - MIN_LEG_MM);
    const ow = Math.min(
      Math.max(HALF_SHAKU_MODULE_MM, Math.round(shapeParams?.uOpeningWidthMm ?? w * 0.38)),
      maxOpenW,
    );
    const topD = Math.round((d - od) / 2);
    const bottomY = topD + od;
    const bottomD = d - bottomY;

    if (side === "E") {
      return [
        { id: "block-u-spine", xMm: 0, yMm: 0, widthMm: w - ow, depthMm: d },
        { id: "block-u-top", xMm: w - ow, yMm: 0, widthMm: ow, depthMm: topD },
        { id: "block-u-bottom", xMm: w - ow, yMm: bottomY, widthMm: ow, depthMm: bottomD },
      ];
    }
    return [
      { id: "block-u-top", xMm: 0, yMm: 0, widthMm: ow, depthMm: topD },
      { id: "block-u-bottom", xMm: 0, yMm: bottomY, widthMm: ow, depthMm: bottomD },
      { id: "block-u-spine", xMm: ow, yMm: 0, widthMm: w - ow, depthMm: d },
    ];
  }
}

export function normalizeCustomBlocks(
  rawBlocks: BuildingBlockRect[] | undefined,
  fallbackWidthMm: number,
  fallbackDepthMm: number,
): { blocks: BuildingBlockRect[]; boundingWidthMm: number; boundingDepthMm: number } {
  const valid = (rawBlocks ?? [])
    .filter((b) => b.widthMm > 0 && b.depthMm > 0)
    .map((b, idx) => ({
      id: b.id || `block-custom-${idx + 1}`,
      xMm: Math.round(b.xMm),
      yMm: Math.round(b.yMm),
      widthMm: Math.max(HALF_SHAKU_MODULE_MM, Math.round(b.widthMm)),
      depthMm: Math.max(HALF_SHAKU_MODULE_MM, Math.round(b.depthMm)),
    }));

  if (valid.length === 0) {
    const w = Math.max(HALF_SHAKU_MODULE_MM, Math.round(fallbackWidthMm));
    const d = Math.max(HALF_SHAKU_MODULE_MM, Math.round(fallbackDepthMm));
    return {
      blocks: [{ id: "block-custom-1", xMm: 0, yMm: 0, widthMm: w, depthMm: d }],
      boundingWidthMm: w,
      boundingDepthMm: d,
    };
  }

  const minX = Math.min(...valid.map((b) => b.xMm));
  const minY = Math.min(...valid.map((b) => b.yMm));
  const shifted = valid.map((b) => ({
    ...b,
    xMm: b.xMm - minX,
    yMm: b.yMm - minY,
  }));
  const maxX = Math.max(...shifted.map((b) => b.xMm + b.widthMm));
  const maxY = Math.max(...shifted.map((b) => b.yMm + b.depthMm));

  return {
    blocks: shifted,
    boundingWidthMm: maxX,
    boundingDepthMm: maxY,
  };
}

export function getFloorBlocks(floorConfig: BuildingFloorConfig): BuildingBlockRect[] {
  if (floorConfig.blocks && floorConfig.blocks.length > 0) {
    return floorConfig.blocks;
  }
  return generateBuildingBlocks(
    floorConfig.shapeType,
    floorConfig.boundingWidthMm,
    floorConfig.boundingDepthMm,
    floorConfig.shapeParams,
  );
}

/**
 * 座標圧縮による厳密な矩形和集合面積 (mm^2)
 */
export function computeRectanglesUnionAreaMm2(rects: ReadonlyArray<RectMm>): number {
  const clean = rects.filter((r) => r.widthMm > 0 && r.depthMm > 0);
  if (clean.length === 0) return 0;

  const xs = Array.from(
    new Set(clean.flatMap((r) => [r.xMm, r.xMm + r.widthMm])),
  ).sort((a, b) => a - b);
  const ys = Array.from(
    new Set(clean.flatMap((r) => [r.yMm, r.yMm + r.depthMm])),
  ).sort((a, b) => a - b);

  let area = 0;
  for (let xi = 0; xi < xs.length - 1; xi++) {
    const x0 = xs[xi];
    const x1 = xs[xi + 1];
    const dx = x1 - x0;
    if (dx <= 0) continue;

    for (let yi = 0; yi < ys.length - 1; yi++) {
      const y0 = ys[yi];
      const y1 = ys[yi + 1];
      const dy = y1 - y0;
      if (dy <= 0) continue;

      const covered = clean.some(
        (r) =>
          r.xMm <= x0 &&
          r.xMm + r.widthMm >= x1 &&
          r.yMm <= y0 &&
          r.yMm + r.depthMm >= y1,
      );
      if (covered) {
        area += dx * dy;
      }
    }
  }
  return area;
}

export function isPointInRects(xMm: number, yMm: number, rects: ReadonlyArray<RectMm>): boolean {
  const eps = 1; // 1mm tolerance
  return rects.some(
    (r) =>
      xMm >= r.xMm - eps &&
      xMm <= r.xMm + r.widthMm + eps &&
      yMm >= r.yMm - eps &&
      yMm <= r.yMm + r.depthMm + eps,
  );
}

export function getSetbackRectMm(land: LandConfig): RectMm | null {
  const sb = Math.max(0, Math.round(land.frontRoad.setbackMm));
  if (sb <= 0) return null;

  switch (land.frontRoad.direction) {
    case "N":
      return { xMm: 0, yMm: 0, widthMm: land.widthMm, depthMm: Math.min(sb, land.depthMm) };
    case "S":
      return {
        xMm: 0,
        yMm: Math.max(0, land.depthMm - sb),
        widthMm: land.widthMm,
        depthMm: Math.min(sb, land.depthMm),
      };
    case "W":
      return { xMm: 0, yMm: 0, widthMm: Math.min(sb, land.widthMm), depthMm: land.depthMm };
    case "E":
      return {
        xMm: Math.max(0, land.widthMm - sb),
        yMm: 0,
        widthMm: Math.min(sb, land.widthMm),
        depthMm: land.depthMm,
      };
  }
}

export interface PlanMetrics {
  lotAreaSqm: number;
  lotAreaTsubo: number;
  setbackAreaSqm: number;
  sharedAreaSqm: number;
  effectiveSiteAreaSqm: number;
  floor1AreaSqm: number;
  floor1AreaTsubo: number;
  floor2AreaSqm: number;
  floor2AreaTsubo: number;
  totalFloorAreaSqm: number;
  totalFloorAreaTsubo: number;
  buildingFootprintAreaSqm: number;
  buildingCoveragePct: number;
  floorAreaRatioPct: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computePlanMetrics(doc: FloorPlanDocument): PlanMetrics {
  const lotRect: RectMm = {
    xMm: 0,
    yMm: 0,
    widthMm: doc.land.widthMm,
    depthMm: doc.land.depthMm,
  };
  const lotAreaMm2 = Math.max(0, lotRect.widthMm * lotRect.depthMm);

  const setbackRect = getSetbackRectMm(doc.land);
  const exclusionRects: RectMm[] = [];
  if (setbackRect) {
    exclusionRects.push(setbackRect);
  }
  const sharedRects: RectMm[] = doc.land.frontRoad.sharedAreas.map((s) => ({
    xMm: s.xMm,
    yMm: s.yMm,
    widthMm: s.widthMm,
    depthMm: s.depthMm,
  }));
  exclusionRects.push(...sharedRects);

  const setbackAreaMm2 = setbackRect ? setbackRect.widthMm * setbackRect.depthMm : 0;
  const sharedAreaMm2 = computeRectanglesUnionAreaMm2(sharedRects);
  const excludedUnionMm2 = computeRectanglesUnionAreaMm2(
    exclusionRects.map((r) => ({
      xMm: Math.max(0, r.xMm),
      yMm: Math.max(0, r.yMm),
      widthMm: Math.max(0, Math.min(doc.land.widthMm, r.xMm + r.widthMm) - Math.max(0, r.xMm)),
      depthMm: Math.max(0, Math.min(doc.land.depthMm, r.yMm + r.depthMm) - Math.max(0, r.yMm)),
    })),
  );
  const effectiveSiteAreaMm2 = Math.max(0, lotAreaMm2 - excludedUnionMm2);

  const f1Blocks = getFloorBlocks(doc.building.floors[1]);
  const f2Blocks = getFloorBlocks(doc.building.floors[2]);
  const f1AreaMm2 = computeRectanglesUnionAreaMm2(f1Blocks);
  const f2AreaMm2 = computeRectanglesUnionAreaMm2(f2Blocks);

  const f1LotBlocks: RectMm[] = f1Blocks.map((b) => ({
    xMm: doc.building.floors[1].offsetXMm + b.xMm,
    yMm: doc.building.floors[1].offsetYMm + b.yMm,
    widthMm: b.widthMm,
    depthMm: b.depthMm,
  }));
  const f2LotBlocks: RectMm[] = f2Blocks.map((b) => ({
    xMm: doc.building.floors[2].offsetXMm + b.xMm,
    yMm: doc.building.floors[2].offsetYMm + b.yMm,
    widthMm: b.widthMm,
    depthMm: b.depthMm,
  }));
  const footprintAreaMm2 = computeRectanglesUnionAreaMm2([...f1LotBlocks, ...f2LotBlocks]);

  const lotAreaSqm = lotAreaMm2 / 1_000_000;
  const effectiveSiteAreaSqm = effectiveSiteAreaMm2 / 1_000_000;
  const floor1AreaSqm = f1AreaMm2 / 1_000_000;
  const floor2AreaSqm = f2AreaMm2 / 1_000_000;
  const totalFloorAreaSqm = floor1AreaSqm + floor2AreaSqm;
  const buildingFootprintAreaSqm = footprintAreaMm2 / 1_000_000;

  const denom = effectiveSiteAreaSqm > 0 ? effectiveSiteAreaSqm : lotAreaSqm;

  return {
    lotAreaSqm: round2(lotAreaSqm),
    lotAreaTsubo: round2(lotAreaSqm / TSUBO_TO_SQM),
    setbackAreaSqm: round2(setbackAreaMm2 / 1_000_000),
    sharedAreaSqm: round2(sharedAreaMm2 / 1_000_000),
    effectiveSiteAreaSqm: round2(effectiveSiteAreaSqm),
    floor1AreaSqm: round2(floor1AreaSqm),
    floor1AreaTsubo: round2(floor1AreaSqm / TSUBO_TO_SQM),
    floor2AreaSqm: round2(floor2AreaSqm),
    floor2AreaTsubo: round2(floor2AreaSqm / TSUBO_TO_SQM),
    totalFloorAreaSqm: round2(totalFloorAreaSqm),
    totalFloorAreaTsubo: round2(totalFloorAreaSqm / TSUBO_TO_SQM),
    buildingFootprintAreaSqm: round2(buildingFootprintAreaSqm),
    buildingCoveragePct: denom > 0 ? round1((buildingFootprintAreaSqm / denom) * 100) : 0,
    floorAreaRatioPct: denom > 0 ? round1((totalFloorAreaSqm / denom) * 100) : 0,
  };
}
