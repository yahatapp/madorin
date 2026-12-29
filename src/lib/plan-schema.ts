import { z } from "zod";
import { createDefaultFloorPlan } from "@/config/presets";
import type { FloorPlanDocument } from "@/types/floor-plan";

const cardinalDirectionSchema = z.enum(["N", "E", "S", "W"]);
const floorLevelSchema = z.union([z.literal(1), z.literal(2)]);
const placementFloorSchema = z.union([z.literal(1), z.literal(2), z.literal("lot")]);

const sharedAreaRectSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().min(1).max(60),
  xMm: z.number().finite(),
  yMm: z.number().finite(),
  widthMm: z.number().finite().positive(),
  depthMm: z.number().finite().positive(),
});

const buildingBlockRectSchema = z.object({
  id: z.string().min(1).max(80),
  xMm: z.number().finite(),
  yMm: z.number().finite(),
  widthMm: z.number().finite().positive(),
  depthMm: z.number().finite().positive(),
});

const buildingShapeParamsSchema = z
  .object({
    notchCorner: z.enum(["NE", "NW", "SE", "SW"]).optional(),
    notchWidthMm: z.number().finite().nonnegative().optional(),
    notchDepthMm: z.number().finite().nonnegative().optional(),
    uOpeningSide: z.enum(["N", "E", "S", "W"]).optional(),
    uOpeningWidthMm: z.number().finite().nonnegative().optional(),
    uOpeningDepthMm: z.number().finite().nonnegative().optional(),
  })
  .optional();

const buildingFloorConfigSchema = z.object({
  floor: floorLevelSchema,
  shapeType: z.enum(["rect", "l_shape", "u_shape", "custom_blocks"]),
  offsetXMm: z.number().finite(),
  offsetYMm: z.number().finite(),
  boundingWidthMm: z.number().finite().positive(),
  boundingDepthMm: z.number().finite().positive(),
  shapeParams: buildingShapeParamsSchema,
  blocks: z.array(buildingBlockRectSchema).min(1),
  floorHeightMm: z.number().finite().positive(),
});

const placedElementSchema = z.object({
  id: z.string().min(1).max(80),
  presetId: z.string().min(1).max(80),
  label: z.string().min(1).max(60),
  category: z.enum(["room", "wet_area", "stairs", "entrance", "storage", "vehicle", "zone"]),
  floor: placementFloorSchema,
  xMm: z.number().finite(),
  yMm: z.number().finite(),
  widthMm: z.number().finite().positive(),
  depthMm: z.number().finite().positive(),
  rotationDeg: z.union([z.literal(0), z.literal(90), z.literal(180), z.literal(270)]),
  params: z.record(z.string(), z.union([z.number(), z.string(), z.boolean()])),
});

const placedWindowSchema = z.object({
  id: z.string().min(1).max(80),
  floor: floorLevelSchema,
  wallSide: cardinalDirectionSchema,
  offsetAlongWallMm: z.number().finite().nonnegative(),
  widthMm: z.number().finite().positive(),
  windowType: z.enum(["full", "waist", "high"]),
  label: z.string().max(60).optional(),
});

export const floorPlanDocumentSchema = z.object({
  schemaVersion: z.literal(1),
  gridModuleMm: z.union([z.literal(455), z.literal(500)]),
  land: z.object({
    widthMm: z.number().finite().positive(),
    depthMm: z.number().finite().positive(),
    frontRoad: z.object({
      direction: cardinalDirectionSchema,
      widthMm: z.number().finite().nonnegative(),
      setbackMm: z.number().finite().nonnegative(),
      autoSetback: z.boolean(),
      sharedAreas: z.array(sharedAreaRectSchema),
    }),
    orientation: z.object({
      northAngleDeg: z.number().finite(),
    }),
  }),
  building: z.object({
    floors: z.object({
      1: buildingFloorConfigSchema,
      2: buildingFloorConfigSchema,
    }),
    totalHeightMm: z.number().finite().positive(),
  }),
  elements: z.array(placedElementSchema),
  windows: z.array(placedWindowSchema).optional(),
  sunlight: z.object({
    enabled: z.boolean(),
    season: z.enum(["winter_solstice", "equinox", "summer_solstice"]),
    timeSlot: z.enum(["morning", "noon", "afternoon"]),
  }),
});

export function normalizeFloorPlanDocument(raw: unknown): FloorPlanDocument {
  const parsed = floorPlanDocumentSchema.safeParse(raw);
  if (!parsed.success) {
    return createDefaultFloorPlan();
  }
  const data = parsed.data;
  const normalizedNorth = ((Math.round(data.land.orientation.northAngleDeg) % 360) + 360) % 360;
  return {
    ...data,
    land: {
      ...data.land,
      widthMm: Math.round(data.land.widthMm),
      depthMm: Math.round(data.land.depthMm),
      orientation: { northAngleDeg: normalizedNorth },
      frontRoad: {
        ...data.land.frontRoad,
        widthMm: Math.round(data.land.frontRoad.widthMm),
        setbackMm: Math.round(data.land.frontRoad.setbackMm),
        sharedAreas: data.land.frontRoad.sharedAreas.map((s) => ({
          ...s,
          xMm: Math.round(s.xMm),
          yMm: Math.round(s.yMm),
          widthMm: Math.round(s.widthMm),
          depthMm: Math.round(s.depthMm),
        })),
      },
    },
    building: {
      totalHeightMm: Math.round(data.building.totalHeightMm),
      floors: {
        1: {
          ...data.building.floors[1],
          floor: 1,
          offsetXMm: Math.round(data.building.floors[1].offsetXMm),
          offsetYMm: Math.round(data.building.floors[1].offsetYMm),
          boundingWidthMm: Math.round(data.building.floors[1].boundingWidthMm),
          boundingDepthMm: Math.round(data.building.floors[1].boundingDepthMm),
          floorHeightMm: Math.round(data.building.floors[1].floorHeightMm),
          blocks: data.building.floors[1].blocks.map((b) => ({
            ...b,
            xMm: Math.round(b.xMm),
            yMm: Math.round(b.yMm),
            widthMm: Math.round(b.widthMm),
            depthMm: Math.round(b.depthMm),
          })),
        },
        2: {
          ...data.building.floors[2],
          floor: 2,
          offsetXMm: Math.round(data.building.floors[2].offsetXMm),
          offsetYMm: Math.round(data.building.floors[2].offsetYMm),
          boundingWidthMm: Math.round(data.building.floors[2].boundingWidthMm),
          boundingDepthMm: Math.round(data.building.floors[2].boundingDepthMm),
          floorHeightMm: Math.round(data.building.floors[2].floorHeightMm),
          blocks: data.building.floors[2].blocks.map((b) => ({
            ...b,
            xMm: Math.round(b.xMm),
            yMm: Math.round(b.yMm),
            widthMm: Math.round(b.widthMm),
            depthMm: Math.round(b.depthMm),
          })),
        },
      },
    },
    elements: data.elements.map((el) => ({
      ...el,
      xMm: Math.round(el.xMm),
      yMm: Math.round(el.yMm),
      widthMm: Math.round(el.widthMm),
      depthMm: Math.round(el.depthMm),
    })),
    windows: (data.windows ?? []).map((win) => ({
      ...win,
      offsetAlongWallMm: Math.round(win.offsetAlongWallMm),
      widthMm: Math.round(win.widthMm),
    })),
  };
}
