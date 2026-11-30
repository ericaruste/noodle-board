import { ViewportPortal, useStore, useStoreApi } from "@xyflow/react";
import { nodeBox, outlineRadius, routeEnd, sidePosition, type SideId } from "../lib/attachment";
import { layers } from "../lib/layers";
import { ENDPOINT_TYPE } from "../lib/noodleEnds";
import { DEFAULT_NOODLE_COLOR } from "../lib/noodleData";
import { layoutNoodle, markerFit, ROUTE_GAP, trimPathEnds } from "../lib/noodleRoute";
import { portTipGap } from "./NoodleResizer";
import { usePortCue } from "../lib/portHot";
import { placePortCopy, sideFacing } from "../lib/portSpawn";
import { stickyFill, type StickyData } from "./StickyNode";

function ghostPaint(type: string | undefined, data: unknown) {
  if (type === "sticky" && data && typeof data === "object") {
    return { background: stickyFill(data as StickyData), radius: 4 };
  }
  if (type === "shape" && data && typeof data === "object") {
    const shape = data as { fill?: unknown; kind?: unknown };
    const kind = shape.kind;
    const radius = kind === "ellipse" ? 999 : kind === "round-rect" ? 16 : 8;
    return {
      background: typeof shape.fill === "string" ? shape.fill : "#ffffff",
      radius,
    };
  }
  return { background: "#ffffff", radius: 8 };
}

/** Filled-arrow preview: the copy, and the noodle that will branch back to the original. */
export default function PortSpawnGhost() {
  const cue = usePortCue();
  const store = useStoreApi();
  const stamp = useStore((state) => {
    const id = cue?.level === "arrow" ? cue.nodeId : "";
    const node = id ? state.nodeLookup.get(id) : undefined;
    const box = nodeBox(node);
    if (!box) return "";
    return `${state.nodes.length}:${box.x}:${box.y}:${box.width}:${box.height}`;
  });
  if (!cue || cue.level !== "arrow" || !stamp) return null;
  const state = store.getState();
  const node = state.nodeLookup.get(cue.nodeId);
  const box = nodeBox(node);
  if (!node || !box) return null;
  const obstacles = [];
  for (const other of state.nodeLookup.values()) {
    if (other.id === node.id || other.type === ENDPOINT_TYPE) continue;
    const otherBox = nodeBox(other);
    if (otherBox) obstacles.push(otherBox);
  }
  const spot = placePortCopy(box, { width: box.width, height: box.height }, cue.side, obstacles);
  const copy = { x: spot.x, y: spot.y, width: box.width, height: box.height };
  const facing: SideId = sideFacing(box, copy);
  const radius = outlineRadius(node.type, node.data, box);
  const source = routeEnd(box, cue.side, 0.5, radius, portTipGap(state.transform[2] || 1, "lg"));
  const target = routeEnd(copy, facing, 0.5, radius, ROUTE_GAP);
  const path = layoutNoodle({
    shape: "elbow",
    source,
    target,
    sourcePosition: sidePosition(cue.side),
    targetPosition: sidePosition(facing),
    bends: [],
    curveOffset: 0,
  }).path;
  const paint = ghostPaint(node.type, node.data);
  return (
    <ViewportPortal>
      <svg className="noodle-connect-preview" style={{ zIndex: layers.canvas }} aria-hidden>
        <defs>
          <marker
            id="noodle-port-spawn-arrow"
            viewBox="0 0 16 16"
            markerWidth="14"
            markerHeight="14"
            refX={markerFit("arrow").refX}
            refY="8"
            orient="auto"
            markerUnits="userSpaceOnUse"
          >
            <path d="M2 2.5 14 8 2 13.5 5.2 8Z" fill={DEFAULT_NOODLE_COLOR} />
          </marker>
        </defs>
        <path d={trimPathEnds(path, 0, markerFit("arrow").inset)} fill="none" stroke={DEFAULT_NOODLE_COLOR} strokeWidth={2} markerEnd="url(#noodle-port-spawn-arrow)" />
      </svg>
      <div
        className="noodle-port-ghost"
        style={{
          zIndex: layers.selection,
          width: copy.width,
          height: copy.height,
          transform: `translate(${copy.x}px, ${copy.y}px)`,
          background: paint.background,
          borderRadius: paint.radius,
        }}
        aria-hidden
      />
    </ViewportPortal>
  );
}
