import { getPresetById } from "@/config/presets";
import type {
  FloorLevel,
  FloorPlanDocument,
  PlacedElement,
  PlacementFloor,
} from "@/types/floor-plan";
import {
  getFloorBlocks,
  getSetbackRectMm,
  isPointInRects,
  type RectMm,
} from "./floor-plan-geometry";

export type ValidationIssueCode =
  | "element_overlap"
  | "outside_building"
  | "building_outside_lot"
  | "setback_intrusion"
  | "shared_area_intrusion"
  | "vehicle_outside_lot"
  | "vehicle_hits_building"
  | "stair_mismatch";

export interface ValidationIssue {
  id: string;
  code: ValidationIssueCode;
  severity: "warning" | "error";
  floor: PlacementFloor;
  elementIds: string[];
  message: string;
}

const OVERLAP_TOLERANCE_MM = 50;

function rectsOverlap(a: RectMm, b: RectMm, toleranceMm = OVERLAP_TOLERANCE_MM): boolean {
  const overlapX = Math.min(a.xMm + a.widthMm, b.xMm + b.widthMm) - Math.max(a.xMm, b.xMm);
  const overlapY = Math.min(a.yMm + a.depthMm, b.yMm + b.depthMm) - Math.max(a.yMm, b.yMm);
  return overlapX > toleranceMm && overlapY > toleranceMm;
}

function isRectFullyInsideRects(rect: RectMm, containerRects: ReadonlyArray<RectMm>): boolean {
  const x0 = rect.xMm;
  const x1 = rect.xMm + rect.widthMm;
  const y0 = rect.yMm;
  const y1 = rect.yMm + rect.depthMm;
  const xm = (x0 + x1) / 2;
  const ym = (y0 + y1) / 2;

  const samplePoints: Array<[number, number]> = [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
    [xm, y0],
    [xm, y1],
    [x0, ym],
    [x1, ym],
    [xm, ym],
  ];

  // Also sample a denser grid to catch L-shape/U-shape interior cutouts
  const steps = 4;
  for (let i = 1; i < steps; i++) {
    for (let j = 1; j < steps; j++) {
      samplePoints.push([x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * j) / steps]);
    }
  }

  return samplePoints.every(([px, py]) => isPointInRects(px, py, containerRects));
}

function getOtherFloor(floor: FloorLevel): FloorLevel {
  return floor === 1 ? 2 : 1;
}

/**
 * 要素の追加または更新を行う。syncAcrossFloors が有効な要素（階段等）は
 * 1F/2F 間で敷地絶対座標を一致させるように自動同期する。
 */
export function upsertElementWithSync(
  doc: FloorPlanDocument,
  element: PlacedElement,
): FloorPlanDocument {
  const preset = getPresetById(element.presetId);
  const shouldSync = Boolean(preset?.syncAcrossFloors) && (element.floor === 1 || element.floor === 2);

  let updatedEl: PlacedElement = element;
  if (shouldSync) {
    const existingGroupId =
      typeof element.params.syncGroupId === "string" && element.params.syncGroupId.length > 0
        ? element.params.syncGroupId
        : `sync-${element.id}`;
    updatedEl = {
      ...element,
      params: { ...element.params, syncGroupId: existingGroupId },
    };
  }

  const nextElements = [...doc.elements];
  const existingIdx = nextElements.findIndex((e) => e.id === updatedEl.id);
  if (existingIdx >= 0) {
    nextElements[existingIdx] = updatedEl;
  } else {
    nextElements.push(updatedEl);
  }

  if (shouldSync && (updatedEl.floor === 1 || updatedEl.floor === 2)) {
    const syncGroupId = String(updatedEl.params.syncGroupId);
    const thisFloorCfg = doc.building.floors[updatedEl.floor];
    const otherFloor = getOtherFloor(updatedEl.floor);
    const otherFloorCfg = doc.building.floors[otherFloor];

    const syncedX = Math.round(thisFloorCfg.offsetXMm + updatedEl.xMm - otherFloorCfg.offsetXMm);
    const syncedY = Math.round(thisFloorCfg.offsetYMm + updatedEl.yMm - otherFloorCfg.offsetYMm);

    const partnerIdx = nextElements.findIndex(
      (e) =>
        e.id !== updatedEl.id &&
        e.floor === otherFloor &&
        e.params.syncGroupId === syncGroupId,
    );

    if (partnerIdx >= 0) {
      nextElements[partnerIdx] = {
        ...nextElements[partnerIdx],
        presetId: updatedEl.presetId,
        label: updatedEl.label,
        category: updatedEl.category,
        xMm: syncedX,
        yMm: syncedY,
        widthMm: updatedEl.widthMm,
        depthMm: updatedEl.depthMm,
        rotationDeg: updatedEl.rotationDeg,
        params: { ...updatedEl.params, syncGroupId },
      };
    } else {
      nextElements.push({
        ...updatedEl,
        id: `${updatedEl.id}-sync-${otherFloor}f`,
        floor: otherFloor,
        xMm: syncedX,
        yMm: syncedY,
        params: { ...updatedEl.params, syncGroupId },
      });
    }
  }

  return {
    ...doc,
    elements: nextElements,
  };
}

/**
 * 要素を削除する。連動要素（階段等）は同じ syncGroupId を持つ反対階の要素も同時削除する。
 */
export function deleteElementWithSync(
  doc: FloorPlanDocument,
  elementId: string,
): FloorPlanDocument {
  const target = doc.elements.find((e) => e.id === elementId);
  if (!target) return doc;

  const syncGroupId =
    typeof target.params.syncGroupId === "string" && target.params.syncGroupId.length > 0
      ? target.params.syncGroupId
      : null;

  const nextElements = doc.elements.filter((el) => {
    if (el.id === elementId) return false;
    if (syncGroupId && el.params.syncGroupId === syncGroupId) return false;
    return true;
  });

  return {
    ...doc,
    elements: nextElements,
  };
}

/**
 * 非ブロッキングの整合性・干渉チェックを実行する。
 */
export function validateFloorPlan(doc: FloorPlanDocument): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const lotRect: RectMm = {
    xMm: 0,
    yMm: 0,
    widthMm: doc.land.widthMm,
    depthMm: doc.land.depthMm,
  };
  const setbackRect = getSetbackRectMm(doc.land);
  const sharedRects: RectMm[] = doc.land.frontRoad.sharedAreas.map((s) => ({
    xMm: s.xMm,
    yMm: s.yMm,
    widthMm: s.widthMm,
    depthMm: s.depthMm,
  }));

  // 1. Building blocks checks (1F & 2F)
  for (const floor of [1, 2] as const) {
    const fc = doc.building.floors[floor];
    const blocks = getFloorBlocks(fc);
    const lotBlocks: RectMm[] = blocks.map((b) => ({
      xMm: fc.offsetXMm + b.xMm,
      yMm: fc.offsetYMm + b.yMm,
      widthMm: b.widthMm,
      depthMm: b.depthMm,
    }));

    const outOfLot = lotBlocks.some(
      (b) =>
        b.xMm < -1 ||
        b.yMm < -1 ||
        b.xMm + b.widthMm > lotRect.widthMm + 1 ||
        b.yMm + b.depthMm > lotRect.depthMm + 1,
    );
    if (outOfLot) {
      issues.push({
        id: `bldg-lot-${floor}`,
        code: "building_outside_lot",
        severity: "error",
        floor,
        elementIds: [],
        message: `${floor}Fの建物外形が敷地境界からはみ出しています`,
      });
    }

    if (setbackRect && lotBlocks.some((b) => rectsOverlap(b, setbackRect, 1))) {
      issues.push({
        id: `bldg-setback-${floor}`,
        code: "setback_intrusion",
        severity: "error",
        floor,
        elementIds: [],
        message: `${floor}Fの建物がセットバック領域にかかっています`,
      });
    }

    for (const shared of doc.land.frontRoad.sharedAreas) {
      const sr: RectMm = {
        xMm: shared.xMm,
        yMm: shared.yMm,
        widthMm: shared.widthMm,
        depthMm: shared.depthMm,
      };
      if (lotBlocks.some((b) => rectsOverlap(b, sr, 1))) {
        issues.push({
          id: `bldg-shared-${floor}-${shared.id}`,
          code: "shared_area_intrusion",
          severity: "warning",
          floor,
          elementIds: [],
          message: `${floor}Fの建物が共用部分「${shared.label}」にかかっています`,
        });
      }
    }

    // 2. Floor elements inside building
    const floorElements = doc.elements.filter((el) => el.floor === floor);
    for (const el of floorElements) {
      const rect: RectMm = {
        xMm: el.xMm,
        yMm: el.yMm,
        widthMm: el.widthMm,
        depthMm: el.depthMm,
      };
      if (!isRectFullyInsideRects(rect, blocks)) {
        issues.push({
          id: `el-out-${el.id}`,
          code: "outside_building",
          severity: "warning",
          floor,
          elementIds: [el.id],
          message: `${floor}F「${el.label}」が建物外形からはみ出しています`,
        });
      }
    }

    // 3. Same-floor overlaps
    for (let i = 0; i < floorElements.length; i++) {
      for (let j = i + 1; j < floorElements.length; j++) {
        const a = floorElements[i];
        const b = floorElements[j];
        if (rectsOverlap(a, b, OVERLAP_TOLERANCE_MM)) {
          issues.push({
            id: `el-overlap-${a.id}-${b.id}`,
            code: "element_overlap",
            severity: "warning",
            floor,
            elementIds: [a.id, b.id],
            message: `${floor}F「${a.label}」と「${b.label}」が重なっています`,
          });
        }
      }
    }
  }

  // 4. Lot elements (vehicles etc.)
  const f1 = doc.building.floors[1];
  const f1LotBlocks: RectMm[] = getFloorBlocks(f1).map((b) => ({
    xMm: f1.offsetXMm + b.xMm,
    yMm: f1.offsetYMm + b.yMm,
    widthMm: b.widthMm,
    depthMm: b.depthMm,
  }));
  const lotElements = doc.elements.filter((el) => el.floor === "lot");

  for (const el of lotElements) {
    const rect: RectMm = {
      xMm: el.xMm,
      yMm: el.yMm,
      widthMm: el.widthMm,
      depthMm: el.depthMm,
    };

    if (
      rect.xMm < -1 ||
      rect.yMm < -1 ||
      rect.xMm + rect.widthMm > lotRect.widthMm + 1 ||
      rect.yMm + rect.depthMm > lotRect.depthMm + 1
    ) {
      issues.push({
        id: `lot-out-${el.id}`,
        code: "vehicle_outside_lot",
        severity: "error",
        floor: "lot",
        elementIds: [el.id],
        message: `「${el.label}」が敷地境界からはみ出しています`,
      });
    }

    if (f1LotBlocks.some((b) => rectsOverlap(rect, b, OVERLAP_TOLERANCE_MM))) {
      issues.push({
        id: `lot-bldg-${el.id}`,
        code: "vehicle_hits_building",
        severity: "error",
        floor: "lot",
        elementIds: [el.id],
        message: `「${el.label}」が1F建物と重なっています`,
      });
    }

    if (setbackRect && rectsOverlap(rect, setbackRect, 1)) {
      issues.push({
        id: `lot-setback-${el.id}`,
        code: "setback_intrusion",
        severity: "warning",
        floor: "lot",
        elementIds: [el.id],
        message: `「${el.label}」がセットバック領域にかかっています`,
      });
    }

    for (let si = 0; si < sharedRects.length; si++) {
      if (rectsOverlap(rect, sharedRects[si], 1)) {
        const shared = doc.land.frontRoad.sharedAreas[si];
        issues.push({
          id: `lot-shared-${el.id}-${shared.id}`,
          code: "shared_area_intrusion",
          severity: "warning",
          floor: "lot",
          elementIds: [el.id],
          message: `「${el.label}」が共用部分「${shared.label}」にかかっています`,
        });
      }
    }
  }

  for (let i = 0; i < lotElements.length; i++) {
    for (let j = i + 1; j < lotElements.length; j++) {
      const a = lotElements[i];
      const b = lotElements[j];
      if (rectsOverlap(a, b, OVERLAP_TOLERANCE_MM)) {
        issues.push({
          id: `lot-overlap-${a.id}-${b.id}`,
          code: "element_overlap",
          severity: "warning",
          floor: "lot",
          elementIds: [a.id, b.id],
          message: `敷地「${a.label}」と「${b.label}」が重なっています`,
        });
      }
    }
  }

  // 5. Stair sync check (for stairs loaded from external/legacy data)
  const stairs1 = doc.elements.filter(
    (el) => el.floor === 1 && Boolean(getPresetById(el.presetId)?.syncAcrossFloors),
  );
  const stairs2 = doc.elements.filter(
    (el) => el.floor === 2 && Boolean(getPresetById(el.presetId)?.syncAcrossFloors),
  );
  const f2 = doc.building.floors[2];
  for (const s1 of stairs1) {
    const abs1X = f1.offsetXMm + s1.xMm;
    const abs1Y = f1.offsetYMm + s1.yMm;
    const groupId = typeof s1.params.syncGroupId === "string" ? s1.params.syncGroupId : null;
    const partner = groupId
      ? stairs2.find((s2) => s2.params.syncGroupId === groupId)
      : stairs2.find((s2) => s2.presetId === s1.presetId);
    if (!partner) {
      issues.push({
        id: `stair-missing-2f-${s1.id}`,
        code: "stair_mismatch",
        severity: "warning",
        floor: 1,
        elementIds: [s1.id],
        message: `1F「${s1.label}」に対応する2F連動要素がありません`,
      });
    } else {
      const abs2X = f2.offsetXMm + partner.xMm;
      const abs2Y = f2.offsetYMm + partner.yMm;
      if (Math.abs(abs1X - abs2X) > 20 || Math.abs(abs1Y - abs2Y) > 20) {
        issues.push({
          id: `stair-mismatch-${s1.id}-${partner.id}`,
          code: "stair_mismatch",
          severity: "warning",
          floor: 1,
          elementIds: [s1.id, partner.id],
          message: `1Fと2Fの「${s1.label}」の敷地座標がズレています`,
        });
      }
    }
  }

  return issues;
}
