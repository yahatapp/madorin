import { describe, expect, it } from "vitest";
import { createDefaultFloorPlan } from "@/config/presets";
import { generateBuildingBlocks } from "../floor-plan-geometry";
import {
  calculateRoadSetbackMm,
  computeRoomIllumination,
  computeShadowVectorMm,
  computeWindowLightPolygon,
  getSolarPosition,
  resolveWindowSegment,
} from "../sunlight";

describe("sunlight simulation helpers", () => {
  it("calculates longest noon shadow in winter solstice pointing north", () => {
    const winterNoon = getSolarPosition("winter_solstice", "noon", 0);
    const summerNoon = getSolarPosition("summer_solstice", "noon", 0);

    expect(winterNoon.azimuthDeg).toBe(180);
    expect(winterNoon.shadowLengthFactor).toBeGreaterThan(summerNoon.shadowLengthFactor);

    const vector = computeShadowVectorMm(7000, winterNoon);
    expect(vector.dxMm).toBe(0);
    expect(vector.dyMm).toBeLessThan(0); // north is up (-Y)
  });

  it("rotates solar azimuth when lot northAngleDeg changes", () => {
    const rotated = getSolarPosition("equinox", "noon", 90);
    expect(rotated.azimuthDeg).toBe(270);
  });

  it("calculates 4m road centerline setback when autoSetback is enabled", () => {
    expect(calculateRoadSetbackMm(3000, true)).toBe(500);
    expect(calculateRoadSetbackMm(4000, true)).toBe(0);
    expect(calculateRoadSetbackMm(3000, false)).toBe(0);
  });

  it("resolves window segments on L-shape outer walls", () => {
    const plan = createDefaultFloorPlan();
    const lFloor = {
      ...plan.building.floors[1],
      shapeType: "l_shape" as const,
      shapeParams: { notchCorner: "NE" as const, notchWidthMm: 2730, notchDepthMm: 2730 },
      blocks: generateBuildingBlocks("l_shape", 8190, 6370, {
        notchCorner: "NE",
        notchWidthMm: 2730,
        notchDepthMm: 2730,
      }),
    };
    const northRightSeg = resolveWindowSegment(
      {
        id: "w-n",
        floor: 1,
        wallSide: "N",
        offsetAlongWallMm: 6000,
        widthMm: 1365,
        windowType: "waist",
      },
      lFloor,
    );
    expect(northRightSeg.y1Mm).toBe(2730);
    expect(northRightSeg.y2Mm).toBe(2730);
  });

  it("computes light polygons only for sunlit windows and illuminates rooms", () => {
    const plan = createDefaultFloorPlan();
    const f1 = plan.building.floors[1];
    const winterNoon = getSolarPosition("winter_solstice", "noon", 0);

    const southPoly = computeWindowLightPolygon(
      {
        id: "w-s",
        floor: 1,
        wallSide: "S",
        offsetAlongWallMm: 910,
        widthMm: 2730,
        windowType: "full",
      },
      f1,
      winterNoon,
    );
    expect(southPoly).not.toBeNull();
    expect(southPoly!.reachMm).toBeGreaterThan(2000);

    const northPoly = computeWindowLightPolygon(
      {
        id: "w-n",
        floor: 1,
        wallSide: "N",
        offsetAlongWallMm: 910,
        widthMm: 1820,
        windowType: "waist",
      },
      f1,
      winterNoon,
    );
    expect(northPoly).toBeNull();

    const eastMorning = getSolarPosition("equinox", "morning", 0);
    const eastPoly = computeWindowLightPolygon(
      {
        id: "w-e",
        floor: 1,
        wallSide: "E",
        offsetAlongWallMm: 1820,
        widthMm: 1365,
        windowType: "waist",
      },
      f1,
      eastMorning,
    );
    expect(eastPoly).not.toBeNull();

    const illum = computeRoomIllumination(plan.elements, f1, plan.windows ?? [], winterNoon);
    expect(illum["el-ldk-1"]?.isSunlit).toBe(true);
    expect(illum["el-toilet-1"]?.isSunlit).toBe(false);
  });
});
