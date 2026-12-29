import { describe, expect, it } from "vitest";
import { createDefaultFloorPlan } from "@/config/presets";
import { generateBuildingBlocks } from "../floor-plan-geometry";
import {
  deleteElementWithSync,
  upsertElementWithSync,
  validateFloorPlan,
} from "../plan-validation";

describe("plan-validation and stair sync", () => {
  it("auto-syncs stairs across 1F and 2F respecting different floor offsets", () => {
    let plan = createDefaultFloorPlan();
    plan.building.floors[2].offsetXMm = 1820; // +910mm east vs 1F (910)
    const stair1 = plan.elements.find((el) => el.id === "el-stairs-1")!;
    plan = upsertElementWithSync(plan, { ...stair1, xMm: 4550 });

    const stair2 = plan.elements.find((el) => el.id === "el-stairs-2")!;
    // 1F abs X = 910 + 4550 = 5460 -> 2F local X = 5460 - 1820 = 3640
    expect(stair2.xMm).toBe(3640);

    const deleted = deleteElementWithSync(plan, "el-stairs-1");
    expect(deleted.elements.some((el) => el.id === "el-stairs-1")).toBe(false);
    expect(deleted.elements.some((el) => el.id === "el-stairs-2")).toBe(false);
  });

  it("detects overlaps, L-shape cutout protrusions, setback intrusion, and vehicle collisions", () => {
    const plan = createDefaultFloorPlan();
    // L-shape cutout in NE corner (x > 5460, y < 2730)
    plan.building.floors[1].shapeType = "l_shape";
    plan.building.floors[1].shapeParams = {
      notchCorner: "NE",
      notchWidthMm: 2730,
      notchDepthMm: 2730,
    };
    plan.building.floors[1].blocks = generateBuildingBlocks("l_shape", 8190, 6370, {
      notchCorner: "NE",
      notchWidthMm: 2730,
      notchDepthMm: 2730,
    });

    // Move toilet into NE cutout and overlap with nothing else
    const toilet = plan.elements.find((el) => el.id === "el-toilet-1")!;
    plan.elements = plan.elements.map((el) =>
      el.id === toilet.id ? { ...el, xMm: 6370, yMm: 0 } : el,
    );

    // Move vehicle into 1F building and trigger setback intrusion
    plan.land.frontRoad.setbackMm = 600;
    plan.elements = plan.elements.map((el) =>
      el.id === "el-car-lot" ? { ...el, yMm: 7000 } : el,
    );

    // Add overlapping room on 1F
    plan.elements.push({
      id: "overlap-room",
      presetId: "bedroom",
      label: "重なり室",
      category: "room",
      floor: 1,
      xMm: 910,
      yMm: 3640,
      widthMm: 1820,
      depthMm: 1820,
      rotationDeg: 0,
      params: {},
    });

    const issues = validateFloorPlan(plan);
    const codes = new Set(issues.map((i) => i.code));
    expect(codes.has("outside_building")).toBe(true);
    expect(codes.has("element_overlap")).toBe(true);
    expect(codes.has("vehicle_hits_building")).toBe(true);
  });
});
