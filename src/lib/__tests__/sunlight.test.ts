import { describe, expect, it } from "vitest";
import {
  calculateRoadSetbackMm,
  computeShadowVectorMm,
  getSolarPosition,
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
});
