import { useEffect, useRef } from "react";
import { Position, ViewportPortal, useStore, useStoreApi, type ReactFlowState, type XYPosition } from "@xyflow/react";
import {
  containsPoint,
  isSide,
  nodeBox,
  outlineRadius,
  pointOnOutline,
  pointOnSide,
  projectOntoOutline,
  routeEnd,
  sidePosition,
  SIDES,
  type SideId,
} from "../lib/attachment";
import { layers } from "../lib/layers";
import { ENDPOINT_TYPE, PORT_SCREEN_RADIUS, forwardEndDrag, type HotPort } from "../lib/noodleEnds";
import { ROUTE_GAP } from "../lib/noodleRoute";
import { portTipGap } from "./NoodleResizer";
import { selectedObjectCount } from "../lib/selectionScope";
import {
  consumePortGesture,
  beginPortGesture,
  captureReleaseLanding,
  getConnectionOrigin,
  getHotPort,
  getHoverTarget,
  holdSelection,
  notePortRelease,
  portGestureOwnsClick,
  readReleaseLanding,
  setConnectSession,
  setConnectionOrigin,
  setDragFeedback,
  setHotPort,
  setPortCue,
  setPortsElement,
  swallowsClick,
  useHotPort,
  useConnectionOrigin,
  useHoverTarget,
  type HoverTarget,
  type PortCue,
} from "../lib/portHot";
import { PORT_PRESS_SLOP } from "../lib/portSpawn";
import PortSpawnGhost from "./PortSpawnGhost";

/** Screen pixels. A noodle that is already moving can land this far from a side. It does not start a noodle. */
const LANDING_BAND_SCREEN_PX = 28;
/** Screen pixels outside a selected edge. Hover here outlines the arrow. It does not copy or connect. */
const PORT_BAND_SCREEN_PX = 24;

export function pointerToFlow(state: ReactFlowState, pointer?: XYPosition | null): XYPosition | null {
  const flow = flowPoint(state, pointer);
  if (!flow) return null;
  return { x: flow.x, y: flow.y };
}

function flowPoint(state: ReactFlowState, pointer?: XYPosition | null) {
  const point = pointer === undefined ? (state.connection.inProgress ? state.connection.pointer : null) : pointer;
  const [tx, ty, zoom] = state.transform;
  if (!point || zoom === 0) return null;
  return { x: (point.x - tx) / zoom, y: (point.y - ty) / zoom, zoom };
}

export function clientToFlow(state: ReactFlowState, clientX: number, clientY: number): XYPosition | null {
  const bounds = state.domNode?.getBoundingClientRect();
  const zoom = state.transform[2];
  if (!bounds || !zoom) return null;
  const [tx, ty] = state.transform;
  return {
    x: (clientX - bounds.left - tx) / zoom,
    y: (clientY - bounds.top - ty) / zoom,
  };
}

function portFromHit(nodeId: string, hit: { side: SideId; fraction: number }): HotPort {
  return { nodeId, handleId: hit.side, fraction: hit.fraction };
}

/** A port connect must not leave the noodle selected. Pass `nodes: []` so other elements stay selected. */
export function clearEdgeSelection(state: ReactFlowState) {
  const selected = state.edges.filter((edge) => edge.selected);
  if (selected.length === 0) return;
  state.unselectNodesAndEdges({ nodes: [], edges: selected });
}

/** Screen pixels past the port snap before a filled port returns to an outline. */
const PORT_SNAP_EXIT_PX = PORT_SCREEN_RADIUS + 10;
/** How far outside the outline still counts as over the element. */
const EDGE_BAND_PX = 14;

/** A source-end drag lands on midpoints. A target-end drag follows the edge. */
export type AttachmentMode = "midpoint" | "edge";
export type DragKind = "origin" | "target";

export function dragKind(state: ReactFlowState): DragKind {
  if (state.connection.inProgress && state.connection.fromHandle?.type === "target") return "origin";
  return "target";
}

export function portFromHover(target: HoverTarget, kind: DragKind): HotPort {
  return {
    nodeId: target.elementId,
    handleId: target.side,
    fraction: kind === "origin" || target.mode === "port" ? 0.5 : target.fraction,
  };
}

export function connectionAttachmentMode(state: ReactFlowState): AttachmentMode {
  if (!state.connection.inProgress) return "midpoint";
  // The stationary handle is the source while the target end moves. Until that
  // handle is known, stay on midpoints so the origin side does not flash a free point.
  return state.connection.fromHandle?.type === "source" ? "edge" : "midpoint";
}

function projectForMode(
  node: { type?: string; data?: unknown },
  box: NonNullable<ReturnType<typeof nodeBox>>,
  point: { x: number; y: number },
  mode: AttachmentMode,
) {
  const radius = outlineRadius(node.type, node.data, box);
  if (mode === "midpoint") {
    let best: { side: SideId; x: number; y: number; distance: number } | null = null;
    for (const side of SIDES) {
      const mid = pointOnOutline(box, side, 0.5, radius);
      const distance = Math.hypot(mid.x - point.x, mid.y - point.y);
      if (!best || distance < best.distance) best = { side, x: mid.x, y: mid.y, distance };
    }
    return { side: best?.side ?? "top", fraction: 0.5, x: best?.x ?? point.x, y: best?.y ?? point.y, distance: best?.distance ?? Infinity };
  }
  return projectOntoOutline(box, point, radius);
}

function skipOrigin(nodeId: string, side: SideId, fraction: number) {
  const from = getConnectionOrigin();
  if (!from || from.nodeId !== nodeId || from.handleId !== side) return false;
  return Math.abs(from.fraction - fraction) < 0.02;
}

/** Closest port on any object, within `radius` flow units. */
function closestPerimeter(
  state: ReactFlowState,
  point: XYPosition,
  radius: number,
  mode: AttachmentMode,
): HotPort | null {
  // A press inside an element stays on that element. The one underneath is not a candidate.
  const owner = nodeAtFlowPoint(state, point);
  let best: { port: HotPort; distance: number; z: number } | null = null;
  for (const node of state.nodeLookup.values()) {
    if (node.type === ENDPOINT_TYPE) continue;
    if (owner && node.id !== owner) continue;
    const box = nodeBox(node);
    if (!box) continue;
    const hit = projectForMode(node, box, point, mode);
    if (hit.distance > radius || skipOrigin(node.id, hit.side, hit.fraction)) continue;
    const z = node.internals.z ?? 0;
    if (!best || hit.distance < best.distance - 0.5 || (Math.abs(hit.distance - best.distance) <= 0.5 && z >= best.z)) {
      best = { port: portFromHit(node.id, hit), distance: hit.distance, z };
    }
  }
  return best?.port ?? null;
}

export function nearestPort(
  state: ReactFlowState,
  pointer?: XYPosition | null,
  mode: AttachmentMode = connectionAttachmentMode(state),
): HotPort | null {
  const flow = flowPoint(state, pointer);
  if (!flow) return null;
  return closestPerimeter(state, flow, PORT_SCREEN_RADIUS / flow.zoom, mode);
}

export function nearestHandleOnNode(
  state: ReactFlowState,
  nodeId: string,
  point: XYPosition,
  mode: AttachmentMode = "midpoint",
): HotPort | null {
  const node = state.nodeLookup.get(nodeId);
  if (!node || node.type === ENDPOINT_TYPE) return null;
  const box = nodeBox(node);
  if (!box) return null;
  return portFromHit(nodeId, projectForMode(node, box, point, mode));
}

function nodeAtFlowPoint(state: ReactFlowState, point: XYPosition) {
  let best: { id: string; z: number } | null = null;
  for (const node of state.nodeLookup.values()) {
    if (node.type === ENDPOINT_TYPE) continue;
    const box = nodeBox(node);
    if (!box || !containsPoint(box, point)) continue;
    const z = node.internals.z ?? 0;
    if (!best || z >= best.z) best = { id: node.id, z };
  }
  return best?.id ?? null;
}

/** The one selected element, when nothing else is selected. Its four ports are the only visible ones. */
function soleSelectedElement(state: ReactFlowState) {
  if (selectedObjectCount(state.nodes, state.edges) !== 1) return null;
  for (const node of state.nodes) {
    if (node.selected && node.type !== ENDPOINT_TYPE) return node.id;
  }
  return null;
}

function bandSide(box: NonNullable<ReturnType<typeof nodeBox>>, point: { x: number; y: number }, band: number): SideId | null {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const candidates: { side: SideId; distance: number }[] = [];
  if (point.y >= box.y && point.y <= bottom && point.x >= right && point.x - right <= band) {
    candidates.push({ side: "right", distance: point.x - right });
  }
  if (point.y >= box.y && point.y <= bottom && point.x <= box.x && box.x - point.x <= band) {
    candidates.push({ side: "left", distance: box.x - point.x });
  }
  if (point.x >= box.x && point.x <= right && point.y >= bottom && point.y - bottom <= band) {
    candidates.push({ side: "bottom", distance: point.y - bottom });
  }
  if (point.x >= box.x && point.x <= right && point.y <= box.y && box.y - point.y <= band) {
    candidates.push({ side: "top", distance: box.y - point.y });
  }
  let best: { side: SideId; distance: number } | null = null;
  for (const candidate of candidates) {
    if (!best || candidate.distance < best.distance) best = candidate;
  }
  return best?.side ?? null;
}

/** Outlined arrow in the 24px band, filled arrow on the port. A resize edge stays a resize edge. */
function cueAt(state: ReactFlowState, clientX: number, clientY: number): PortCue | null {
  const nodeId = soleSelectedElement(state);
  if (!nodeId) return null;
  for (const side of SIDES) {
    const el = handleElement(nodeId, side);
    if (!(el instanceof HTMLElement) || !portIsVisible(el)) continue;
    const rect = el.getBoundingClientRect();
    const radius = Math.max(rect.width, rect.height) / 2;
    if (radius < 1) continue;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    if (Math.hypot(dx, dy) <= radius) return { nodeId, side, level: "arrow" };
  }
  if (pointerOverChrome(clientX, clientY)) return null;
  const hit = document.elementFromPoint(clientX, clientY);
  if (hit instanceof Element && hit.closest(".react-flow__resize-control")) return null;
  const flow = clientToFlow(state, clientX, clientY);
  const zoom = state.transform[2] || 1;
  const node = state.nodeLookup.get(nodeId);
  const box = node ? nodeBox(node) : null;
  if (!flow || !box) return null;
  const side = bandSide(box, flow, PORT_BAND_SCREEN_PX / zoom);
  if (!side) return null;
  return { nodeId, side, level: "band" };
}

function portIsVisible(el: HTMLElement) {
  const style = getComputedStyle(el);
  return style.pointerEvents !== "none" && Number(style.opacity) !== 0;
}

/**
 * The visible port under the pointer. A stroke may paint over an occupied port;
 * the painted circle is still the press. The element body and a different element on top are not.
 */
function selectedPortPress(state: ReactFlowState, clientX: number, clientY: number): HotPort | null {
  const nodeId = soleSelectedElement(state);
  if (!nodeId) return null;
  const top = document.elementFromPoint(clientX, clientY);
  if (top instanceof Element) {
    const owner = top.closest(".react-flow__node")?.getAttribute("data-id");
    const onHandle = Boolean(top.closest(".react-flow__handle"));
    if (owner && owner !== nodeId && !onHandle) return null;
    if (owner === nodeId && !onHandle) return null;
  }
  let best: { side: SideId; distance: number } | null = null;
  for (const side of SIDES) {
    const el = handleElement(nodeId, side);
    if (!(el instanceof HTMLElement) || !portIsVisible(el)) continue;
    const rect = el.getBoundingClientRect();
    const radius = Math.max(rect.width, rect.height) / 2;
    if (radius < 1) continue;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy);
    if (distance > radius) continue;
    if (!best || distance < best.distance) best = { side, distance };
  }
  if (!best) return null;
  return { nodeId, handleId: best.side, fraction: 0.5 };
}

/**
 * Where a noodle that is already moving can land.
 * On an element, that element's port. In a gap, the nearest side inside the landing band.
 */
export function portAtClient(
  state: ReactFlowState,
  clientX: number,
  clientY: number,
  mode: AttachmentMode = "midpoint",
): HotPort | null {
  const flow = clientToFlow(state, clientX, clientY);
  if (!flow || state.transform[2] === 0) return null;
  const nodeId = nodeAtFlowPoint(state, flow);
  if (nodeId) return nearestHandleOnNode(state, nodeId, flow, mode);
  return closestPerimeter(state, flow, LANDING_BAND_SCREEN_PX / state.transform[2], mode);
}

/** Same gate as a port press. A gap, an unselected element, and the element underneath are not a start. */
export function portOnBand(state: ReactFlowState, clientX: number, clientY: number): HotPort | null {
  return selectedPortPress(state, clientX, clientY);
}

export function portGeometry(
  state: ReactFlowState,
  nodeId: string,
  handleId: string | null,
  fraction?: number,
) {
  const node = state.nodeLookup.get(nodeId);
  if (!node) return null;
  if (isSide(handleId)) {
    const box = nodeBox(node);
    if (box) {
      const point = routeEnd(box, handleId, fraction ?? 0.5, outlineRadius(node.type, node.data, box), portTipGap(state.transform[2] || 1, "lg"));
      return { ...point, position: sidePosition(handleId) };
    }
  }
  const handles = node.internals.handleBounds?.source ?? [];
  const handle = handles.find((item) => (item.id ?? null) === handleId) ?? handles[0];
  if (!handle) return null;
  return {
    x: node.internals.positionAbsolute.x + handle.x + handle.width / 2,
    y: node.internals.positionAbsolute.y + handle.y + handle.height / 2,
    position: handle.position ?? Position.Right,
  };
}

function readOutset(nodeId: string) {
  const el = document.querySelector(`.react-flow__node[data-id="${CSS.escape(nodeId)}"] .noodle-node`);
  if (!(el instanceof HTMLElement)) return 14;
  const parsed = parseFloat(getComputedStyle(el).getPropertyValue("--noodle-handle-outset"));
  return Number.isFinite(parsed) ? parsed : 14;
}

const placed = new Set<string>();

function handleElement(nodeId: string, side: string) {
  return document.querySelector(
    `.react-flow__handle[data-nodeid="${CSS.escape(nodeId)}"][data-handleid="${CSS.escape(side)}"]`,
  );
}

/** Move the side's handle (and its measured bounds) to `fraction` so a drag starts there. */
export function placeHandle(state: ReactFlowState, nodeId: string, side: SideId, fraction: number) {
  const node = state.nodeLookup.get(nodeId);
  const box = node ? nodeBox(node) : null;
  const bounds = node?.internals.handleBounds?.source;
  const handle = bounds?.find((item) => item.id === side);
  if (node && box && handle) {
    const center = pointOnSide(box, side, fraction);
    let cx = center.x - box.x;
    let cy = center.y - box.y;
    const outset = readOutset(nodeId);
    if (side === "right") cx += outset;
    if (side === "left") cx -= outset;
    if (side === "top") cy -= outset;
    if (side === "bottom") cy += outset;
    handle.x = cx - handle.width / 2;
    handle.y = cy - handle.height / 2;
  }
  const el = handleElement(nodeId, side);
  if (el instanceof HTMLElement) {
    const percent = `${Math.min(1, Math.max(0, fraction)) * 100}%`;
    if (side === "top" || side === "bottom") el.style.left = percent;
    else el.style.top = percent;
  }
  return el instanceof Element ? el : null;
}

function resetHandle(state: ReactFlowState, nodeId: string, side: SideId) {
  placeHandle(state, nodeId, side, 0.5);
  const el = handleElement(nodeId, side);
  if (el instanceof HTMLElement) {
    el.style.left = "";
    el.style.top = "";
  }
}

/** True when the point is inside the outline, including a rounded rectangle's curve. */
function insideOutline(box: NonNullable<ReturnType<typeof nodeBox>>, point: XYPosition, radius: number) {
  if (!containsPoint(box, point)) return false;
  if (radius < 0.5) return true;
  const left = point.x < box.x + radius ? box.x + radius - point.x : 0;
  const right = point.x > box.x + box.width - radius ? point.x - (box.x + box.width - radius) : 0;
  const top = point.y < box.y + radius ? box.y + radius - point.y : 0;
  const bottom = point.y > box.y + box.height - radius ? point.y - (box.y + box.height - radius) : 0;
  const dx = left || right;
  const dy = top || bottom;
  if (!dx || !dy) return true;
  return dx * dx + dy * dy <= radius * radius;
}

/**
 * The element under the pointer, or the midpoint dot the pointer is close to.
 * Midpoint hits win over a free edge point. An origin drag never uses a free edge.
 */
export function resolveHover(state: ReactFlowState, point: XYPosition, kind: DragKind): HoverTarget | null {
  const zoom = state.transform[2] || 1;
  const prev = getHoverTarget();
  let contained: { id: string; box: NonNullable<ReturnType<typeof nodeBox>>; radius: number; z: number } | null = null;
  let outside: { id: string; side: SideId; distance: number; z: number } | null = null;

  for (const node of state.nodeLookup.values()) {
    if (node.type === ENDPOINT_TYPE) continue;
    const box = nodeBox(node);
    if (!box) continue;
    const radius = outlineRadius(node.type, node.data, box);
    const z = node.internals?.z ?? 0;
    const projected = projectOntoOutline(box, point, radius);
    const over = insideOutline(box, point, radius) || projected.distance * zoom <= EDGE_BAND_PX;
    if (over) {
      if (!contained || z >= contained.z) contained = { id: node.id, box, radius, z };
      continue;
    }
    const port = nearestMidpoint(node.id, box, radius, point, prev, zoom);
    if (!port) continue;
    if (!outside || port.distance < outside.distance - 0.5 || (Math.abs(port.distance - outside.distance) <= 0.5 && z >= outside.z)) {
      outside = { id: node.id, side: port.side, distance: port.distance, z };
    }
  }

  if (contained) {
    const port = nearestMidpoint(contained.id, contained.box, contained.radius, point, prev, zoom);
    if (port) return { elementId: contained.id, mode: "port", side: port.side, fraction: 0.5 };
    const edge = projectOntoOutline(contained.box, point, contained.radius);
    if (kind === "origin") {
      const side = originSide(contained.id, contained.box, contained.radius, point, edge.side);
      return { elementId: contained.id, mode: "port", side, fraction: 0.5 };
    }
    return { elementId: contained.id, mode: "edge", side: edge.side, fraction: edge.fraction };
  }
  if (!outside) return null;
  return { elementId: outside.id, mode: "port", side: outside.side, fraction: 0.5 };
}

function nearestMidpoint(
  nodeId: string,
  box: NonNullable<ReturnType<typeof nodeBox>>,
  radius: number,
  point: XYPosition,
  prev: HoverTarget | null,
  zoom: number,
) {
  let best: { side: SideId; distance: number } | null = null;
  for (const side of SIDES) {
    const mid = pointOnOutline(box, side, 0.5, radius);
    const distance = Math.hypot(mid.x - point.x, mid.y - point.y);
    if (!best || distance < best.distance) best = { side, distance };
  }
  if (!best || !zoom) return null;
  const pixels = prev?.elementId === nodeId && prev.mode === "port" && prev.side === best.side ? PORT_SNAP_EXIT_PX : PORT_SCREEN_RADIUS;
  if (best.distance > pixels / zoom) return null;
  return best;
}

function originSide(
  nodeId: string,
  box: NonNullable<ReturnType<typeof nodeBox>>,
  radius: number,
  point: XYPosition,
  projected: SideId,
) {
  if (!skipOrigin(nodeId, projected, 0.5)) return projected;
  let best: { side: SideId; distance: number } | null = null;
  for (const side of SIDES) {
    if (skipOrigin(nodeId, side, 0.5)) continue;
    const mid = pointOnOutline(box, side, 0.5, radius);
    const distance = Math.hypot(mid.x - point.x, mid.y - point.y);
    if (!best || distance < best.distance) best = { side, distance };
  }
  return best?.side ?? projected;
}

/** The element under a pointerup, including its center. Prefers the value captured before hover is cleared. */
export function hoverForRelease(
  state: ReactFlowState,
  clientX: number,
  clientY: number,
  kind: DragKind,
): HoverTarget | null {
  const captured = readReleaseLanding();
  if (captured !== undefined) return captured;
  const flow = clientToFlow(state, clientX, clientY);
  return flow ? resolveHover(state, flow, kind) : null;
}

/** Where the preview line ends: outside the side, on the midpoint or the free edge. */
export function landingGeometry(state: ReactFlowState, target: HoverTarget) {
  const node = state.nodeLookup.get(target.elementId);
  const box = node ? nodeBox(node) : null;
  if (!node || !box) return null;
  const radius = outlineRadius(node.type, node.data, box);
  const fraction = dragKind(state) === "origin" || target.mode === "port" ? 0.5 : target.fraction;
  const zoom = state.transform[2] || 1;
  const gap = target.mode === "port" ? portTipGap(zoom, "md") : ROUTE_GAP;
  const point = routeEnd(box, target.side, fraction, radius, gap);
  return { ...point, side: target.side, position: sidePosition(target.side) };
}

/** Keep the origin handle on its midpoint. Slide a free landing only when no drag outline is showing. */
export function syncPlacedHandles(state: ReactFlowState) {
  const wanted = new Map<string, { nodeId: string; side: SideId; fraction: number }>();
  const from = getConnectionOrigin();
  const hot = getHotPort();
  if (from && isSide(from.handleId)) {
    wanted.set(`${from.nodeId}:${from.handleId}`, { nodeId: from.nodeId, side: from.handleId, fraction: 0.5 });
  }
  if (!getHoverTarget() && hot && isSide(hot.handleId) && hot.fraction != null) {
    const key = `${hot.nodeId}:${hot.handleId}`;
    if (!wanted.has(key)) {
      wanted.set(key, {
        nodeId: hot.nodeId,
        side: hot.handleId,
        fraction: hot.fraction,
      });
    }
  }
  for (const key of placed) {
    if (wanted.has(key)) continue;
    const split = key.indexOf(":");
    const nodeId = key.slice(0, split);
    const side = key.slice(split + 1);
    if (isSide(side)) resetHandle(state, nodeId, side);
    placed.delete(key);
  }
  for (const [key, item] of wanted) {
    placeHandle(state, item.nodeId, item.side, item.fraction);
    placed.add(key);
  }
}

function HotMarker() {
  const landing = useHoverTarget();
  const port = useHotPort();
  const origin = useConnectionOrigin();
  const nodeId = port && isSide(port.handleId) ? port.nodeId : "";
  const side = port && isSide(port.handleId) ? port.handleId : null;
  const fraction = port?.fraction ?? 0.5;
  const boxKey = useStore((state) => {
    if (!side) return "";
    const node = state.nodeLookup.get(nodeId);
    const box = nodeBox(node);
    if (!node || !box) return "";
    return `${box.x}:${box.y}:${box.width}:${box.height}:${outlineRadius(node.type, node.data, box)}`;
  });
  const originDot =
    origin != null && port != null && origin.nodeId === port.nodeId && origin.handleId === port.handleId;
  if (landing || !side || !boxKey || originDot) return null;
  const [x, y, width, height, radius] = boxKey.split(":").map(Number);
  const point = pointOnOutline({ x, y, width, height }, side, fraction, radius);
  const outset = readOutset(nodeId);
  const marker =
    side === "right"
      ? { x: point.x + outset, y: point.y }
      : side === "left"
        ? { x: point.x - outset, y: point.y }
        : side === "top"
          ? { x: point.x, y: point.y - outset }
          : { x: point.x, y: point.y + outset };
  return (
    <ViewportPortal>
      <div
        className="noodle-port-marker"
        style={{
          zIndex: layers.selection,
          transform: `translate(${marker.x}px, ${marker.y}px) translate(-50%, -50%)`,
        }}
        aria-hidden
      />
    </ViewportPortal>
  );
}

function DragLanding() {
  const hover = useHoverTarget();
  const zoom = useStore((state) => state.transform[2] || 1);
  const kind = useStore((state) => dragKind(state));
  const boxKey = useStore((state) => {
    const id = getHoverTarget()?.elementId;
    if (!id) return "";
    const node = state.nodeLookup.get(id);
    const box = nodeBox(node);
    if (!node || !box) return "";
    return `${box.x}:${box.y}:${box.width}:${box.height}:${outlineRadius(node.type, node.data, box)}`;
  });
  if (!hover || !boxKey) return null;
  const [x, y, width, height, radius] = boxKey.split(":").map(Number);
  const box = { x, y, width, height };
  const showMarker = kind === "target" && hover.mode === "edge" && !skipOrigin(hover.elementId, hover.side, hover.fraction);
  const marker = showMarker ? pointOnOutline(box, hover.side, hover.fraction, radius) : null;
  const markerSize = 8 / zoom;
  return (
    <ViewportPortal>
      <svg className="noodle-landing" style={{ zIndex: layers.selection }} aria-hidden>
        <rect
          x={box.x}
          y={box.y}
          width={box.width}
          height={box.height}
          rx={radius}
          ry={radius}
          fill="none"
          stroke="#334155"
          strokeWidth={2}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      {marker ? (
        <div
          className="noodle-edge-marker"
          style={{
            zIndex: layers.selection,
            width: markerSize,
            height: markerSize,
            transform: `translate(${marker.x}px, ${marker.y}px) translate(-50%, -50%)`,
          }}
          aria-hidden
        />
      ) : null}
    </ViewportPortal>
  );
}

const CHROME_SELECTOR = ".react-flow__minimap, .board-toolbar, [data-floating-panel], [data-canvas-chrome]";

/** Toolbar, minimap, and other chrome sit above the element underneath. */
function pointerOverChrome(clientX: number, clientY: number) {
  const hit = document.elementFromPoint(clientX, clientY);
  return hit instanceof Element && Boolean(hit.closest(CHROME_SELECTOR));
}

export default function PortMagnet({
  connectMode,
  canStart = true,
  onPortDuplicate,
}: {
  connectMode: boolean;
  canStart?: boolean;
  onPortDuplicate: (port: { nodeId: string; handleId: SideId }) => void;
}) {
  const store = useStoreApi();
  const pointerRef = useRef<{ x: number; y: number } | null>(null);
  const onPortDuplicateRef = useRef(onPortDuplicate);
  onPortDuplicateRef.current = onPortDuplicate;

  useEffect(() => {
    const apply = () => syncPlacedHandles(store.getState());
    apply();
    return store.subscribe(apply);
  }, [store]);

  useEffect(() => {
    const sync = () => {
      const state = store.getState();
      setConnectSession(Boolean(state.connection.inProgress || state.connectionClickStartHandle));
    };
    sync();
    return store.subscribe(sync);
  }, [store]);

  useEffect(() => {
    if (!connectMode) setPortsElement(null);
    const placeAt = (clientX: number, clientY: number) => {
      const state = store.getState();
      const armed = connectMode && state.connectionClickStartHandle;
      const flow = clientToFlow(state, clientX, clientY);
      const kind = dragKind(state);
      const hover = flow && !pointerOverChrome(clientX, clientY) ? resolveHover(state, flow, kind) : null;
      if (state.connection.inProgress || armed) {
        setDragFeedback(hover, hover ? portFromHover(hover, kind) : null);
        setPortsElement(null);
        setPortCue(null);
        syncPlacedHandles(state);
        return;
      }
      // Ports stay on the selected element. The band only changes the arrow. It does not start a noodle.
      setPortsElement(null);
      setDragFeedback(null, null);
      setPortCue(canStart ? cueAt(state, clientX, clientY) : null);
      syncPlacedHandles(state);
    };
    const onPointerMove = (event: PointerEvent) => {
      pointerRef.current = { x: event.clientX, y: event.clientY };
      placeAt(event.clientX, event.clientY);
    };
    const onMouseMove = (event: MouseEvent) => {
      if (!store.getState().connection.inProgress) return;
      placeAt(event.clientX, event.clientY);
    };
    // Capture the landing before React Flow ends the drag. A later mouseup must not clear it.
    const onRelease = (event: Event) => {
      if (!(event instanceof MouseEvent) || event.button !== 0) return;
      const state = store.getState();
      const live = state.connection.inProgress;
      const armed = state.connectionClickStartHandle != null;
      if (!live && !armed) return;
      holdSelection();
      if (!live) return;
      const kind = dragKind(state);
      const flow = clientToFlow(state, event.clientX, event.clientY);
      captureReleaseLanding(flow ? resolveHover(state, flow, kind) : null);
    };
    const onPress = (event: PointerEvent) => {
      if (!connectMode || !canStart || event.button !== 0) return;
      const state = store.getState();
      if (state.connection.inProgress) {
        holdSelection();
        return;
      }
      // Arm the guard before React Flow can select the element under this press.
      if (portOnBand(state, event.clientX, event.clientY)) holdSelection();
    };
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("pointermove", onPointerMove);
    document.addEventListener("mousemove", onMouseMove, true);
    window.addEventListener("pointerup", onRelease, true);
    window.addEventListener("mouseup", onRelease, true);
    return () => {
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("pointermove", onPointerMove);
      document.removeEventListener("mousemove", onMouseMove, true);
      window.removeEventListener("pointerup", onRelease, true);
      window.removeEventListener("mouseup", onRelease, true);
      setPortCue(null);
    };
  }, [canStart, connectMode, store]);

  useEffect(() => {
    const stop = (event: Event) => {
      const target = event.target;
      const onNoodle = target instanceof Element && Boolean(target.closest(".react-flow__edge"));
      const owns = portGestureOwnsClick() && onNoodle;
      if (!swallowsClick() && !owns) return;
      if (owns) consumePortGesture();
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener("click", stop, true);
    window.addEventListener("dblclick", stop, true);
    return () => {
      window.removeEventListener("click", stop, true);
      window.removeEventListener("dblclick", stop, true);
    };
  }, []);

  useEffect(() => {
    if (connectMode || !canStart) return;
    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const state = store.getState();
      if (state.connection.inProgress) return;
      const onObjectPort = Boolean(target.closest(".noodle-node .react-flow__handle"));
      // The filled arrow can sit on the contextual toolbar. The toolbar is a higher layer, so the
      // press target is the toolbar even when the pointer is on the circle. The circle still wins.
      // A resize edge and text being edited keep the press.
      if (!onObjectPort && target.closest(".react-flow__resize-control")) return;
      if (!onObjectPort && target instanceof HTMLElement && target.isContentEditable) return;
      const port = portOnBand(state, event.clientX, event.clientY);
      if (!port?.handleId || !isSide(port.handleId) || port.fraction == null) return;
      const pin = { nodeId: port.nodeId, handleId: port.handleId, fraction: port.fraction };
      clearEdgeSelection(state);
      holdSelection();
      beginPortGesture();
      event.preventDefault();
      event.stopPropagation();
      const gesture = {
        ...pin,
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId,
        dragged: false,
      };
      const endWatch = () => {
        window.removeEventListener("pointermove", onMove, true);
        window.removeEventListener("pointerup", onUp, true);
        window.removeEventListener("pointercancel", onUp, true);
      };
      const onMove = (move: PointerEvent) => {
        if (move.pointerId !== gesture.pointerId || gesture.dragged) return;
        if (Math.hypot(move.clientX - gesture.x, move.clientY - gesture.y) < PORT_PRESS_SLOP) return;
        if (!isSide(gesture.handleId)) return;
        gesture.dragged = true;
        endWatch();
        const live = store.getState();
        setConnectionOrigin(pin);
        setHotPort(pin);
        syncPlacedHandles(live);
        const handle = placeHandle(live, pin.nodeId, pin.handleId, pin.fraction);
        if (!handle) {
          notePortRelease();
          return;
        }
        const onRelease = () => {
          notePortRelease();
          window.removeEventListener("pointerup", onRelease, true);
          window.removeEventListener("pointercancel", onRelease, true);
        };
        window.addEventListener("pointerup", onRelease, true);
        window.addEventListener("pointercancel", onRelease, true);
        forwardEndDrag(handle, move);
      };
      const onUp = (up: PointerEvent) => {
        if (up.pointerId !== gesture.pointerId) return;
        const dragged = gesture.dragged;
        endWatch();
        notePortRelease();
        if (dragged || up.type === "pointercancel" || up.button !== 0) return;
        onPortDuplicateRef.current({ nodeId: pin.nodeId, handleId: pin.handleId });
      };
      window.addEventListener("pointermove", onMove, true);
      window.addEventListener("pointerup", onUp, true);
      window.addEventListener("pointercancel", onUp, true);
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [canStart, connectMode, store]);

  return (
    <>
      <DragLanding />
      <HotMarker />
      <PortSpawnGhost />
    </>
  );
}
