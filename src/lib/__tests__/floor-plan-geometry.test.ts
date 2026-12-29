import { describe, expect, it } from "vitest";
import { createDefaultFloorPlan } from "@/config/presets";
import {
  computePlanMetrics,
  computeRectanglesUnionAreaMm2,
  generateBuildingBlocks,
  getSetbackRectMm,
  normalizeCustomBlocks,
} from "../floor-plan-geometry";

describe("floor-plan-geometry helpers", () => {
  it("generates non-overlapping L-shape and U-shape blocks with expected area", () => {
    const lBlocks = generateBuildingBlocks("l_shape", 8000, 6000, {
      notchCorner: "NE",
      notchWidthMm: 2000,
      notchDepthMm: 2000,
    });
    expect(lBlocks).toHaveLength(2);
    expect(computeRectanglesUnionAreaMm2(lBlocks)).toBe(8000 * 6000 - 2000 * 2000);

    const uBlocks = generateBuildingBlocks("u_shape", 9000, 6000, {
      uOpeningSide: "S",
      uOpeningWidthMm: 3000,
      uOpeningDepthMm: 2000,
    });
    expect(uBlocks).toHaveLength(3);
    expect(computeRectanglesUnionAreaMm2(uBlocks)).toBe(9000 * 6000 - 3000 * 2000);
  });

  it("computes exact union area for overlapping rectangles", () => {
    const area = computeRectanglesUnionAreaMm2([
      { xMm: 0, yMm: 0, widthMm: 4000, depthMm: 4000 },
      { xMm: 2000, yMm: 2000, widthMm: 4000, depthMm: 4000 },
    ]);
    expect(area).toBe(4000 * 4000 + 4000 * 4000 - 2000 * 2000);
  });

  it("normalizes custom blocks to origin and computes bounding box", () => {
    const norm = normalizeCustomBlocks(
      [
        { id: "a", xMm: 1000, yMm: 500, widthMm: 3000, depthMm: 2000 },
        { id: "b", xMm: 4000, yMm: 500, widthMm: 2000, depthMm: 4000 },
      ],
      4000,
      4000,
    );
    expect(norm.blocks[0].xMm).toBe(0);
    expect(norm.blocks[0].yMm).toBe(0);
    expect(norm.boundingWidthMm).toBe(5000);
    expect(norm.boundingDepthMm).toBe(4000);
  });

  it("computes setback rect and coverage/FAR deducting setback and shared areas", () => {
    const plan = createDefaultFloorPlan();
    plan.land.widthMm = 10000;
    plan.land.depthMm = 10000;
    plan.land.frontRoad.direction = "S";
    plan.land.frontRoad.setbackMm = 1000;
    plan.land.frontRoad.sharedAreas = [
      { id: "s1", label: "通路", xMm: 0, yMm: 0, widthMm: 1000, depthMm: 10000 },
    ];
    // Effective site area: 100 - (10 + 9) = 81 sqm
    const sb = getSetbackRectMm(plan.land);
    expect(sb).toEqual({ xMm: 0, yMm: 9000, widthMm: 10000, depthMm: 1000 });

    const metrics = computePlanMetrics(plan);
    expect(metrics.lotAreaSqm).toBe(100);
    expect(metrics.effectiveSiteAreaSqm).toBe(81);
    expect(metrics.buildingCoveragePct).toBeGreaterThan(0);
    expect(metrics.floorAreaRatioPct).toBeGreaterThan(metrics.buildingCoveragePct);
  });
});
