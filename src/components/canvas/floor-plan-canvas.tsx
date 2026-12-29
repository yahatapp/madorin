"use client";

import React, { useId, useMemo, useRef, useState } from "react";
import {
  formatJo,
  getFloorBlocks,
  getSetbackRectMm,
  snapToGrid,
} from "@/lib/floor-plan-geometry";
import type { ValidationIssue } from "@/lib/plan-validation";
import {
  computeRoomIllumination,
  computeShadowVectorMm,
  computeWindowLightPolygon,
  getSolarPosition,
  resolveWindowSegment,
} from "@/lib/sunlight";
import type {
  ElementCategory,
  FloorLevel,
  FloorPlanDocument,
  PlacedElement,
  PlacedWindow,
  PlacementFloor,
} from "@/types/floor-plan";

export interface FloorPlanCanvasProps {
  plan: FloorPlanDocument;
  activeTab: "1" | "2" | "lot";
  issues: ReadonlyArray<ValidationIssue>;
  selectedElementId?: string | null;
  selectedWindowId?: string | null;
  readOnly?: boolean;
  onSelectElement?: (element: PlacedElement) => void;
  onMoveElement?: (elementId: string, nextXMm: number, nextYMm: number) => void;
  onSelectWindow?: (windowItem: PlacedWindow) => void;
  onMoveWindow?: (windowId: string, nextOffsetAlongWallMm: number) => void;
}

const CATEGORY_FILL: Record<ElementCategory, string> = {
  room: "#d8f3e5",
  wet_area: "#cfe8f7",
  stairs: "#f3e5c7",
  entrance: "#e6dff5",
  storage: "#e4e7e2",
  vehicle: "#cfe0ec",
  zone: "#e8f0d8",
};

const CATEGORY_STROKE: Record<ElementCategory, string> = {
  room: "#1b6b52",
  wet_area: "#2b6782",
  stairs: "#8a6219",
  entrance: "#5c4a8a",
  storage: "#5c6660",
  vehicle: "#2c546e",
  zone: "#4d7024",
};

type DragState =
  | {
      kind: "element";
      id: string;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origXMm: number;
      origYMm: number;
      moved: boolean;
      element: PlacedElement;
    }
  | {
      kind: "window";
      id: string;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      origOffsetMm: number;
      moved: boolean;
      windowItem: PlacedWindow;
      floorConfig: FloorPlanDocument["building"]["floors"][FloorLevel];
    };

export function FloorPlanCanvas({
  plan,
  activeTab,
  issues,
  selectedElementId,
  selectedWindowId,
  readOnly = false,
  onSelectElement,
  onMoveElement,
  onSelectWindow,
  onMoveWindow,
}: FloorPlanCanvasProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const uid = useId().replaceAll(":", "");

  const viewPadding = 1250;
  const vbX = -viewPadding;
  const vbY = -viewPadding;
  const vbW = plan.land.widthMm + viewPadding * 2;
  const vbH = plan.land.depthMm + viewPadding * 2;

  const floorFilter: PlacementFloor =
    activeTab === "1" ? 1 : activeTab === "2" ? 2 : "lot";
  const activeFloorLevel: FloorLevel = activeTab === "2" ? 2 : 1;
  const activeBuildingFloor = plan.building.floors[activeFloorLevel];
  const f1BuildingFloor = plan.building.floors[1];

  const activeBlocks = useMemo(
    () => getFloorBlocks(activeBuildingFloor),
    [activeBuildingFloor],
  );
  const f1Blocks = useMemo(() => getFloorBlocks(f1BuildingFloor), [f1BuildingFloor]);

  const solar = useMemo(
    () =>
      getSolarPosition(
        plan.sunlight.season,
        plan.sunlight.timeSlot,
        plan.land.orientation.northAngleDeg,
      ),
    [
      plan.sunlight.season,
      plan.sunlight.timeSlot,
      plan.land.orientation.northAngleDeg,
    ],
  );

  const shadow = useMemo(
    () => computeShadowVectorMm(plan.building.totalHeightMm, solar),
    [plan.building.totalHeightMm, solar],
  );

  const activeWindows = useMemo(
    () =>
      (plan.windows ?? []).filter(
        (w) => activeTab !== "lot" && w.floor === activeFloorLevel,
      ),
    [plan.windows, activeTab, activeFloorLevel],
  );

  const lightPolygons = useMemo(() => {
    if (!plan.sunlight.enabled || activeTab === "lot") return [];
    return activeWindows
      .map((w) => computeWindowLightPolygon(w, activeBuildingFloor, solar))
      .filter((p): p is NonNullable<typeof p> => p !== null);
  }, [plan.sunlight.enabled, activeTab, activeWindows, activeBuildingFloor, solar]);

  const roomIllumination = useMemo(() => {
    if (!plan.sunlight.enabled || activeTab === "lot") return {};
    return computeRoomIllumination(
      plan.elements,
      activeBuildingFloor,
      activeWindows,
      solar,
    );
  }, [plan.sunlight.enabled, activeTab, plan.elements, activeBuildingFloor, activeWindows, solar]);

  const activeElements = useMemo(
    () => plan.elements.filter((el) => el.floor === floorFilter),
    [plan.elements, floorFilter],
  );

  const setbackRect = useMemo(() => getSetbackRectMm(plan.land), [plan.land]);

  const flaggedElementIds = useMemo(() => {
    const set = new Set<string>();
    for (const issue of issues) {
      for (const id of issue.elementIds) {
        set.add(id);
      }
    }
    return set;
  }, [issues]);

  const buildingHasIssue = useMemo(
    () =>
      issues.some(
        (issue) =>
          issue.elementIds.length === 0 &&
          (activeTab === "lot" ? issue.floor === 1 : issue.floor === activeFloorLevel),
      ),
    [issues, activeTab, activeFloorLevel],
  );

  // Road visual bar (all 4 directions)
  const roadBar = useMemo(() => {
    const thickness = Math.max(700, Math.min(1000, Math.round(plan.land.frontRoad.widthMm * 0.22)));
    const { direction, widthMm } = plan.land.frontRoad;
    const widthLabel = `前面道路 (${direction === "N" ? "北" : direction === "S" ? "南" : direction === "E" ? "東" : "西"}・${(widthMm / 1000).toFixed(1)}m)`;
    switch (direction) {
      case "N":
        return {
          x: 0,
          y: -thickness,
          w: plan.land.widthMm,
          h: thickness,
          tx: plan.land.widthMm / 2,
          ty: -thickness / 2,
          rotate: 0,
          label: widthLabel,
        };
      case "S":
        return {
          x: 0,
          y: plan.land.depthMm,
          w: plan.land.widthMm,
          h: thickness,
          tx: plan.land.widthMm / 2,
          ty: plan.land.depthMm + thickness / 2,
          rotate: 0,
          label: widthLabel,
        };
      case "W":
        return {
          x: -thickness,
          y: 0,
          w: thickness,
          h: plan.land.depthMm,
          tx: -thickness / 2,
          ty: plan.land.depthMm / 2,
          rotate: -90,
          label: widthLabel,
        };
      case "E":
        return {
          x: plan.land.widthMm,
          y: 0,
          w: thickness,
          h: plan.land.depthMm,
          tx: plan.land.widthMm + thickness / 2,
          ty: plan.land.depthMm / 2,
          rotate: 90,
          label: widthLabel,
        };
    }
  }, [plan.land.frontRoad, plan.land.widthMm, plan.land.depthMm]);

  const convertClientDeltaToMm = (dxPx: number, dyPx: number) => {
    const svg = svgRef.current;
    if (!svg) return { dxMm: 0, dyMm: 0 };
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { dxMm: 0, dyMm: 0 };
    const scale = Math.max(vbW / rect.width, vbH / rect.height);
    return {
      dxMm: dxPx * scale,
      dyMm: dyPx * scale,
    };
  };

  const handleElementPointerDown = (
    e: React.PointerEvent<SVGGElement>,
    el: PlacedElement,
  ) => {
    if (readOnly) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "element",
      id: el.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origXMm: el.xMm,
      origYMm: el.yMm,
      moved: false,
      element: el,
    };
    setDraggingId(el.id);
  };

  const handleWindowPointerDown = (
    e: React.PointerEvent<SVGGElement>,
    win: PlacedWindow,
  ) => {
    if (readOnly) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "window",
      id: win.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origOffsetMm: win.offsetAlongWallMm,
      moved: false,
      windowItem: win,
      floorConfig: activeBuildingFloor,
    };
    setDraggingId(win.id);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) < 6) return;
    drag.moved = true;

    const { dxMm, dyMm } = convertClientDeltaToMm(dxPx, dyPx);
    if (drag.kind === "element" && onMoveElement) {
      const step = drag.element.floor === "lot" ? 100 : plan.gridModuleMm;
      const nextX = snapToGrid(drag.origXMm + dxMm, step);
      const nextY = snapToGrid(drag.origYMm + dyMm, step);
      onMoveElement(drag.id, nextX, nextY);
    } else if (drag.kind === "window" && onMoveWindow) {
      const isHorizontal =
        drag.windowItem.wallSide === "N" || drag.windowItem.wallSide === "S";
      const deltaAlong = isHorizontal ? dxMm : dyMm;
      const spanMax = isHorizontal
        ? drag.floorConfig.boundingWidthMm
        : drag.floorConfig.boundingDepthMm;
      const raw = snapToGrid(drag.origOffsetMm + deltaAlong, 100);
      const clamped = Math.max(0, Math.min(Math.max(0, spanMax - drag.windowItem.widthMm), raw));
      onMoveWindow(drag.id, clamped);
    }
  };

  const handlePointerUp = (e: React.PointerEvent<SVGGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore if already released
    }
    dragRef.current = null;
    setDraggingId(null);

    if (!drag.moved) {
      if (drag.kind === "element") {
        onSelectElement?.(drag.element);
      } else {
        onSelectWindow?.(drag.windowItem);
      }
    }
  };

  const renderElementDoorSymbol = (
    el: PlacedElement,
    absX: number,
    absY: number,
  ) => {
    const doorType = el.params.doorType;
    if (doorType === "swing") {
      const r = Math.min(600, Math.round(el.widthMm * 0.65));
      const px = absX + el.widthMm - r - 60;
      const py = absY + el.depthMm;
      return (
        <g pointerEvents="none">
          <line x1={px} y1={py} x2={px} y2={py - r} stroke="#2b6782" strokeWidth={42} />
          <path
            d={`M ${px} ${py - r} A ${r} ${r} 0 0 1 ${px + r} ${py}`}
            fill="none"
            stroke="#2b6782"
            strokeWidth={30}
            strokeDasharray="70 50"
          />
        </g>
      );
    }
    if (doorType === "sliding") {
      const sx = absX + 80;
      const sy = absY + el.depthMm - 50;
      const sw = Math.min(800, el.widthMm - 160);
      return (
        <g pointerEvents="none">
          <line x1={sx} y1={sy} x2={sx + sw * 0.65} y2={sy} stroke="#2b6782" strokeWidth={44} />
          <line
            x1={sx + sw * 0.35}
            y1={sy + 45}
            x2={sx + sw}
            y2={sy + 45}
            stroke="#2b6782"
            strokeWidth={44}
          />
        </g>
      );
    }
    return null;
  };

  const renderStairLines = (el: PlacedElement, absX: number, absY: number) => {
    if (el.category !== "stairs") return null;
    const isU = el.presetId === "stairs-u";
    const stepCount = Number(el.params.stepCount ?? 14);
    const lines: React.ReactNode[] = [];

    if (isU) {
      const halfCount = Math.max(4, Math.floor(stepCount / 2));
      const midX = absX + el.widthMm / 2;
      const landingD = Math.min(el.depthMm * 0.38, el.widthMm / 2);
      const runD = el.depthMm - landingD;
      for (let i = 1; i < halfCount; i++) {
        const y = absY + landingD + (runD * i) / halfCount;
        lines.push(
          <line
            key={`l-${i}`}
            x1={absX + 40}
            y1={y}
            x2={midX - 20}
            y2={y}
            stroke="#8a6219"
            strokeWidth={24}
            strokeOpacity={0.75}
          />,
          <line
            key={`r-${i}`}
            x1={midX + 20}
            y1={y}
            x2={absX + el.widthMm - 40}
            y2={y}
            stroke="#8a6219"
            strokeWidth={24}
            strokeOpacity={0.75}
          />,
        );
      }
      lines.push(
        <line
          key="divider"
          x1={midX}
          y1={absY + landingD}
          x2={midX}
          y2={absY + el.depthMm - 20}
          stroke="#8a6219"
          strokeWidth={40}
        />,
        <line
          key="landing"
          x1={absX + 20}
          y1={absY + landingD}
          x2={absX + el.widthMm - 20}
          y2={absY + landingD}
          stroke="#8a6219"
          strokeWidth={32}
        />,
        <path
          key="arrow"
          d={`M ${absX + el.widthMm * 0.25} ${absY + el.depthMm - 140} L ${absX + el.widthMm * 0.25} ${absY + landingD * 0.5} L ${absX + el.widthMm * 0.75} ${absY + landingD * 0.5} L ${absX + el.widthMm * 0.75} ${absY + el.depthMm - 200}`}
          fill="none"
          stroke="#8a6219"
          strokeWidth={45}
          markerEnd={`url(#arrow-${uid})`}
        />,
      );
    } else {
      const count = Math.max(5, Math.min(18, stepCount));
      for (let i = 1; i < count; i++) {
        const y = absY + (el.depthMm * i) / count;
        lines.push(
          <line
            key={`s-${i}`}
            x1={absX + 40}
            y1={y}
            x2={absX + el.widthMm - 40}
            y2={y}
            stroke="#8a6219"
            strokeWidth={24}
            strokeOpacity={0.75}
          />,
        );
      }
      lines.push(
        <line
          key="s-arrow"
          x1={absX + el.widthMm / 2}
          y1={absY + el.depthMm - 180}
          x2={absX + el.widthMm / 2}
          y2={absY + 220}
          stroke="#8a6219"
          strokeWidth={48}
          markerEnd={`url(#arrow-${uid})`}
        />,
      );
    }

    return <g pointerEvents="none">{lines}</g>;
  };

  // Compass & sun indicator coordinates
  const compassX = plan.land.widthMm + 480;
  const compassY = -480;
  const sunAzRad = (solar.azimuthDeg * Math.PI) / 180;
  const sunMarkerR = 540;
  const sunX = compassX + Math.sin(sunAzRad) * sunMarkerR;
  const sunY = compassY - Math.cos(sunAzRad) * sunMarkerR;

  const gridLines = useMemo(() => {
    const lines: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
    const step = plan.gridModuleMm;
    for (let x = step; x < activeBuildingFloor.boundingWidthMm; x += step) {
      lines.push({
        x1: activeBuildingFloor.offsetXMm + x,
        y1: activeBuildingFloor.offsetYMm,
        x2: activeBuildingFloor.offsetXMm + x,
        y2: activeBuildingFloor.offsetYMm + activeBuildingFloor.boundingDepthMm,
      });
    }
    for (let y = step; y < activeBuildingFloor.boundingDepthMm; y += step) {
      lines.push({
        x1: activeBuildingFloor.offsetXMm,
        y1: activeBuildingFloor.offsetYMm + y,
        x2: activeBuildingFloor.offsetXMm + activeBuildingFloor.boundingWidthMm,
        y2: activeBuildingFloor.offsetYMm + y,
      });
    }
    return lines;
  }, [activeBuildingFloor, plan.gridModuleMm]);

  const sunlitCount = useMemo(
    () => Object.values(roomIllumination).filter((v) => v.isSunlit).length,
    [roomIllumination],
  );

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5">
      <svg
        ref={svgRef}
        viewBox={`${vbX} ${vbY} ${vbW} ${vbH}`}
        className="h-auto w-full max-h-[380px] select-none touch-none"
        role="img"
        aria-label={
          activeTab === "1"
            ? "1階間取り図面キャンバス"
            : activeTab === "2"
              ? "2階間取り図面キャンバス"
              : "敷地・前面道路・車両配置キャンバス"
        }
      >
        <defs>
          <pattern
            id={`hatch-setback-${uid}`}
            width="420"
            height="420"
            patternTransform="rotate(45)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="420" stroke="#ba1a1a" strokeWidth="55" strokeOpacity="0.32" />
          </pattern>
          <pattern
            id={`hatch-shared-${uid}`}
            width="420"
            height="420"
            patternTransform="rotate(-45)"
            patternUnits="userSpaceOnUse"
          >
            <line x1="0" y1="0" x2="0" y2="420" stroke="#6b5d3f" strokeWidth="65" strokeOpacity="0.3" />
          </pattern>
          <marker
            id={`arrow-${uid}`}
            viewBox="0 0 10 10"
            refX="7"
            refY="5"
            markerWidth="5"
            markerHeight="5"
            orient="auto-start-reverse"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#8a6219" />
          </marker>
          <marker
            id={`sun-arrow-${uid}`}
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="4.5"
            markerHeight="4.5"
            orient="auto"
          >
            <path d="M 0 0 L 10 5 L 0 10 z" fill="#d97706" />
          </marker>
          <clipPath id={`bldg-clip-${uid}`}>
            {activeBlocks.map((b) => (
              <rect
                key={`clip-${b.id}`}
                x={activeBuildingFloor.offsetXMm + b.xMm}
                y={activeBuildingFloor.offsetYMm + b.yMm}
                width={b.widthMm}
                height={b.depthMm}
              />
            ))}
          </clipPath>
          <linearGradient id={`sunbeam-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.72" />
            <stop offset="100%" stopColor="#fef08a" stopOpacity="0.22" />
          </linearGradient>
        </defs>

        {/* Front Road */}
        <rect
          x={roadBar.x}
          y={roadBar.y}
          width={roadBar.w}
          height={roadBar.h}
          fill="#d6dbd6"
          stroke="#9aa39d"
          strokeWidth={45}
        />
        <text
          x={roadBar.tx}
          y={roadBar.ty}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={380}
          fontWeight={600}
          fill="#37403a"
          transform={
            roadBar.rotate !== 0
              ? `rotate(${roadBar.rotate} ${roadBar.tx} ${roadBar.ty})`
              : undefined
          }
        >
          {roadBar.label}
        </text>

        {/* Lot Boundary */}
        <rect
          x={0}
          y={0}
          width={plan.land.widthMm}
          height={plan.land.depthMm}
          fill="#f7faf5"
          stroke="#4d5750"
          strokeWidth={80}
          strokeDasharray="260 150"
        />

        {/* Setback Zone */}
        {setbackRect ? (
          <g>
            <rect
              x={setbackRect.xMm}
              y={setbackRect.yMm}
              width={setbackRect.widthMm}
              height={setbackRect.depthMm}
              fill={`url(#hatch-setback-${uid})`}
              stroke="#ba1a1a"
              strokeWidth={45}
              strokeDasharray="160 100"
            />
            <text
              x={setbackRect.xMm + setbackRect.widthMm / 2}
              y={setbackRect.yMm + setbackRect.depthMm / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={300}
              fontWeight={700}
              fill="#8c1515"
            >
              セットバック {plan.land.frontRoad.setbackMm}mm
            </text>
          </g>
        ) : null}

        {/* Shared Areas */}
        {plan.land.frontRoad.sharedAreas.map((shared) => (
          <g key={shared.id}>
            <rect
              x={shared.xMm}
              y={shared.yMm}
              width={shared.widthMm}
              height={shared.depthMm}
              fill={`url(#hatch-shared-${uid})`}
              stroke="#6b5d3f"
              strokeWidth={45}
              strokeDasharray="140 100"
            />
            <text
              x={shared.xMm + shared.widthMm / 2}
              y={shared.yMm + shared.depthMm / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={300}
              fontWeight={600}
              fill="#4a3f28"
            >
              {shared.label}
            </text>
          </g>
        ))}

        {/* Building Shadow on Lot tab */}
        {plan.sunlight.enabled && activeTab === "lot" ? (
          <g opacity={0.22}>
            {f1Blocks.map((b) => (
              <rect
                key={`shadow-${b.id}`}
                x={f1BuildingFloor.offsetXMm + b.xMm + shadow.dxMm * 0.4}
                y={f1BuildingFloor.offsetYMm + b.yMm + shadow.dyMm * 0.4}
                width={b.widthMm}
                height={b.depthMm}
                fill="#1e3a4c"
                rx={90}
              />
            ))}
          </g>
        ) : null}

        {/* 1F Footprint Guide when viewing 2F */}
        {activeTab === "2" ? (
          <g opacity={0.45}>
            {f1Blocks.map((b) => (
              <rect
                key={`f1-guide-${b.id}`}
                x={f1BuildingFloor.offsetXMm + b.xMm}
                y={f1BuildingFloor.offsetYMm + b.yMm}
                width={b.widthMm}
                height={b.depthMm}
                fill="none"
                stroke="#64746b"
                strokeWidth={55}
                strokeDasharray="180 120"
              />
            ))}
          </g>
        ) : null}

        {/* Building Footprint Fill */}
        <g>
          {activeBlocks.map((b) => (
            <rect
              key={`bldg-fill-${b.id}`}
              x={activeBuildingFloor.offsetXMm + b.xMm}
              y={activeBuildingFloor.offsetYMm + b.yMm}
              width={b.widthMm}
              height={b.depthMm}
              fill={
                activeTab === "lot"
                  ? "#e5ece7"
                  : plan.sunlight.enabled
                    ? "#e5e8e3"
                    : "#f8faf8"
              }
              stroke={buildingHasIssue ? "#ba1a1a" : "#1b6b52"}
              strokeWidth={buildingHasIssue ? 130 : 100}
            />
          ))}
        </g>

        {/* Grid Lines inside Building */}
        {activeTab !== "lot" ? (
          <g clipPath={`url(#bldg-clip-${uid})`} pointerEvents="none" opacity={0.35}>
            {gridLines.map((ln, idx) => (
              <line
                key={`g-${idx}`}
                x1={ln.x1}
                y1={ln.y1}
                x2={ln.x2}
                y2={ln.y2}
                stroke="#6b7a71"
                strokeWidth={18}
              />
            ))}
          </g>
        ) : null}

        {/* Placed Elements */}
        {activeElements.map((el) => {
          const originX = el.floor === "lot" ? 0 : activeBuildingFloor.offsetXMm;
          const originY = el.floor === "lot" ? 0 : activeBuildingFloor.offsetYMm;
          const absX = originX + el.xMm;
          const absY = originY + el.yMm;
          const isSelected = el.id === selectedElementId || el.id === draggingId;
          const isFlagged = flaggedElementIds.has(el.id);
          const illum = roomIllumination[el.id];
          const isSunlit = Boolean(illum?.isSunlit && activeTab !== "lot" && plan.sunlight.enabled);
          const isVehicle = el.category === "vehicle";
          const doorMarginMm = isVehicle ? Number(el.params.doorMarginMm ?? 600) : 0;
          const rearHatchMarginMm = isVehicle ? Number(el.params.rearHatchMarginMm ?? 0) : 0;
          const jo = formatJo(el.widthMm, el.depthMm);

          return (
            <g
              key={el.id}
              onPointerDown={(e) => handleElementPointerDown(e, el)}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={{ cursor: readOnly ? "default" : "grab" }}
            >
              {/* Vehicle Door / Rear Hatch Clearance Dashed Box */}
              {isVehicle ? (
                <rect
                  x={absX - doorMarginMm}
                  y={absY - Math.round(rearHatchMarginMm * 0.5)}
                  width={el.widthMm + doorMarginMm * 2}
                  height={el.depthMm + rearHatchMarginMm}
                  fill="#2c546e"
                  fillOpacity={0.08}
                  stroke="#2c546e"
                  strokeWidth={45}
                  strokeDasharray="160 110"
                  rx={140}
                  pointerEvents="none"
                />
              ) : null}

              {/* Element Body */}
              <rect
                x={absX}
                y={absY}
                width={el.widthMm}
                height={el.depthMm}
                fill={
                  isSunlit
                    ? "#fff6cc"
                    : CATEGORY_FILL[el.category]
                }
                fillOpacity={isSunlit ? 0.96 : plan.sunlight.enabled && activeTab !== "lot" ? 0.8 : 0.92}
                stroke={
                  isFlagged
                    ? "#ba1a1a"
                    : isSelected
                      ? "#0f4c3a"
                      : isSunlit
                        ? "#d97706"
                        : CATEGORY_STROKE[el.category]
                }
                strokeWidth={isSelected ? 110 : isFlagged ? 105 : 65}
                strokeDasharray={isFlagged ? "180 90" : undefined}
                rx={isVehicle ? 160 : 50}
              />

              {/* Stair steps / arrow */}
              {renderStairLines(el, absX, absY)}

              {/* Door symbols */}
              {renderElementDoorSymbol(el, absX, absY)}

              {/* Labels */}
              <text
                x={absX + el.widthMm / 2}
                y={absY + el.depthMm / 2 - (el.depthMm >= 1600 ? 150 : 0)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(240, Math.min(400, Math.round(Math.min(el.widthMm, el.depthMm) * 0.24)))}
                fontWeight={700}
                fill="#18201b"
                pointerEvents="none"
              >
                {el.label}
              </text>
              {el.depthMm >= 1400 ? (
                <text
                  x={absX + el.widthMm / 2}
                  y={absY + el.depthMm / 2 + 200}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize={240}
                  fontWeight={500}
                  fill="#37433c"
                  pointerEvents="none"
                >
                  {isVehicle
                    ? `${(el.widthMm / 1000).toFixed(2)}×${(el.depthMm / 1000).toFixed(2)}m`
                    : el.category === "stairs"
                      ? `幅${el.params.stairWidthMm ?? 780}mm`
                      : `${jo}帖`}
                </text>
              ) : null}

              {/* Warning badge */}
              {isFlagged ? (
                <g pointerEvents="none">
                  <circle cx={absX + el.widthMm - 180} cy={absY + 180} r={220} fill="#ba1a1a" />
                  <text
                    x={absX + el.widthMm - 180}
                    y={absY + 180}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={260}
                    fontWeight={800}
                    fill="#ffffff"
                  >
                    !
                  </text>
                </g>
              ) : null}

              {/* Sync indicator for stairs */}
              {typeof el.params.syncGroupId === "string" ? (
                <text
                  x={absX + 120}
                  y={absY + 210}
                  fontSize={190}
                  fontWeight={700}
                  fill="#8a6219"
                  pointerEvents="none"
                >
                  連動
                </text>
              ) : null}
            </g>
          );
        })}

        {/* Sunbeam Light Polygons (clipped inside building blocks) */}
        {plan.sunlight.enabled && activeTab !== "lot" && lightPolygons.length > 0 ? (
          <g clipPath={`url(#bldg-clip-${uid})`} pointerEvents="none">
            {lightPolygons.map((poly) => {
              const ox = activeBuildingFloor.offsetXMm;
              const oy = activeBuildingFloor.offsetYMm;
              const pts = poly.polygon
                .map((p) => `${ox + p.xMm},${oy + p.yMm}`)
                .join(" ");
              return (
                <polygon
                  key={`beam-${poly.windowId}`}
                  points={pts}
                  fill={`url(#sunbeam-${uid})`}
                  fillOpacity={Math.max(0.35, poly.intensity)}
                  stroke="#f59e0b"
                  strokeOpacity={0.5}
                  strokeWidth={28}
                />
              );
            })}
          </g>
        ) : null}

        {/* Building Label on Lot Tab */}
        {activeTab === "lot" ? (
          <text
            x={f1BuildingFloor.offsetXMm + f1BuildingFloor.boundingWidthMm / 2}
            y={f1BuildingFloor.offsetYMm + f1BuildingFloor.boundingDepthMm / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize={440}
            fontWeight={700}
            fill="#1b6b52"
            opacity={0.8}
            pointerEvents="none"
          >
            建物 1F
          </text>
        ) : null}

        {/* Windows on Exterior Walls */}
        {activeTab !== "lot"
          ? activeWindows.map((win) => {
              const seg = resolveWindowSegment(win, activeBuildingFloor);
              const ox = activeBuildingFloor.offsetXMm;
              const oy = activeBuildingFloor.offsetYMm;
              const x1 = ox + seg.x1Mm;
              const y1 = oy + seg.y1Mm;
              const x2 = ox + seg.x2Mm;
              const y2 = oy + seg.y2Mm;
              const isSelected = win.id === selectedWindowId || win.id === draggingId;
              const strokeColor =
                win.windowType === "full"
                  ? "#0284c7"
                  : win.windowType === "waist"
                    ? "#0d9488"
                    : "#d97706";
              return (
                <g
                  key={win.id}
                  onPointerDown={(e) => handleWindowPointerDown(e, win)}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  style={{ cursor: readOnly ? "default" : "grab" }}
                >
                  {/* Wide hit target for mobile touch */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="transparent"
                    strokeWidth={620}
                  />
                  {/* White cutout behind glass */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#ffffff"
                    strokeWidth={isSelected ? 220 : 170}
                  />
                  {/* Window glass frame */}
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={isSelected ? "#1d4ed8" : strokeColor}
                    strokeWidth={isSelected ? 120 : 85}
                    strokeDasharray={win.windowType === "high" ? "160 80" : undefined}
                  />
                </g>
              );
            })
          : null}

        {/* Compass + Solar Direction Indicator */}
        <g pointerEvents="none">
          <circle
            cx={compassX}
            cy={compassY}
            r={440}
            fill="#ffffff"
            fillOpacity={0.9}
            stroke="#707973"
            strokeWidth={35}
          />
          <g transform={`rotate(${plan.land.orientation.northAngleDeg} ${compassX} ${compassY})`}>
            <polygon
              points={`${compassX},${compassY - 340} ${compassX - 110},${compassY + 120} ${compassX + 110},${compassY + 120}`}
              fill="#ba1a1a"
            />
            <text
              x={compassX}
              y={compassY - 400}
              textAnchor="middle"
              fontSize={290}
              fontWeight={800}
              fill="#ba1a1a"
            >
              N
            </text>
          </g>
          {plan.sunlight.enabled ? (
            <>
              <line
                x1={sunX}
                y1={sunY}
                x2={compassX + Math.sin(sunAzRad) * 180}
                y2={compassY - Math.cos(sunAzRad) * 180}
                stroke="#d97706"
                strokeWidth={55}
                markerEnd={`url(#sun-arrow-${uid})`}
              />
              <circle cx={sunX} cy={sunY} r={140} fill="#f59e0b" stroke="#ffffff" strokeWidth={30} />
            </>
          ) : null}
        </g>

        {/* Lot Dimension Annotations */}
        <text
          x={plan.land.widthMm / 2}
          y={plan.land.frontRoad.direction === "N" ? plan.land.depthMm + 480 : -340}
          textAnchor="middle"
          fontSize={340}
          fontWeight={600}
          fill="#404943"
          pointerEvents="none"
        >
          間口 {(plan.land.widthMm / 1000).toFixed(1)}m × 奥行 {(plan.land.depthMm / 1000).toFixed(1)}m
        </text>
      </svg>

      {/* Subtle Canvas Status Caption */}
      <div className="mt-1 flex flex-wrap items-center justify-between gap-1 px-1 text-[10px] text-foreground/65">
        <span>
          {readOnly
            ? "閲覧専用モード"
            : "ドラッグで移動 / タップで詳細編集"}
        </span>
        {plan.sunlight.enabled && activeTab !== "lot" ? (
          <span className="font-medium text-amber-700 dark:text-amber-300">
            窓 {activeWindows.length}枚 / 日照室 {sunlitCount}
          </span>
        ) : (
          <span>グリッド {plan.gridModuleMm}mm</span>
        )}
      </div>
    </div>
  );
}
