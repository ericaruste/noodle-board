import { useEffect, useRef, useState } from "react";
import {
  Position,
  ViewportPortal,
  useStore,
  useStoreApi,
  type Connection,
  type ReactFlowState,
} from "@xyflow/react";
import { layers } from "../lib/layers";
import { DEFAULT_NOODLE_COLOR } from "../lib/noodleData";
import { layoutNoodle, markerFit, trimPathEnds } from "../lib/noodleRoute";
import { forwardEndDrag } from "../lib/noodleEnds";
import { clearEdgeSelection, clientToFlow, landingGeometry, nearestHandleOnNode, placeHandle, portAtClient, portGeometry, portOnBand, syncPlacedHandles } from "./PortMagnet";
import { isSide, sameAttachmentPoint } from "../lib/attachment";
import { armClickSwallow, beginPortGesture, clearConnectionOrigin, consumePortGesture, getConnectionOrigin, getHoverTarget, holdSelection, notePortRelease, setConnectionOrigin, setHotPort } from "../lib/portHot";
import type { SideId } from "../lib/attachment";

type ConnectModeProps = {
  active: boolean;
  onConnect: (connection: Connection) => void;
  onPortDuplicate: (port: { nodeId: string; handleId: SideId }) => void;
  isValidConnection: (connection: Connection) => boolean;
};

const DRAG_START = 5;

function facing(fromX: number, fromY: number, toX: number, toY: number): Position {
  const dx = toX - fromX;
  const dy = toY - fromY;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? Position.Left : Position.Right;
  return dy >= 0 ? Position.Top : Position.Bottom;
}

function blockedTarget(target: Element) {
  return Boolean(
    target.closest(
      ".react-flow__minimap, .react-flow__edge-toolbar, .react-flow__panel, .board-toolbar, [data-floating-panel], [data-canvas-chrome], [data-noodle-toolbar], [data-noodle-anchor], [data-text-toolbar], [data-selection-chrome], [data-sticky-colors], [data-shape-colors], [data-shapes-menu], .react-flow__resize-control, .react-flow__node-endpoint, .noodle-end",
    ),
  );
}

export default function ConnectMode({ active, onConnect, onPortDuplicate, isValidConnection }: ConnectModeProps) {
  const store = useStoreApi();
  const start = useStore((state) => state.connectionClickStartHandle);
  const dragging = useStore((state) => state.connection.inProgress);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const onConnectRef = useRef(onConnect);
  const onPortDuplicateRef = useRef(onPortDuplicate);
  const isValidRef = useRef(isValidConnection);
  onConnectRef.current = onConnect;
  onPortDuplicateRef.current = onPortDuplicate;
  isValidRef.current = isValidConnection;

  useEffect(() => {
    if (!active) {
      store.setState({ connectionClickStartHandle: null });
      clearConnectionOrigin();
      return;
    }
    const root = store.getState().domNode;
    if (!root) return;

    let gesture: { nodeId: string; handleId: string; fraction: number; x: number; y: number; pointerId: number; dragged: boolean } | null = null;

    const finishGesture = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };

    const onMove = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.pointerId || gesture.dragged) return;
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < DRAG_START) return;
      if (!isSide(gesture.handleId)) return;
      const state = store.getState();
      const port = { nodeId: gesture.nodeId, handleId: gesture.handleId, fraction: gesture.fraction };
      setConnectionOrigin(port);
      setHotPort(port);
      syncPlacedHandles(state);
      const handle = placeHandle(state, gesture.nodeId, gesture.handleId, gesture.fraction);
      if (!handle) return;
      gesture.dragged = true;
      store.setState({ connectionClickStartHandle: null });
      forwardEndDrag(handle, event);
    };

    const onUp = (event: PointerEvent) => {
      if (!gesture || event.pointerId !== gesture.pointerId) return;
      const current = gesture;
      gesture = null;
      finishGesture();
      if (current) notePortRelease();
      if (!current || current.dragged || event.button !== 0) return;
      holdSelection();
      const state = store.getState();
      const flow = clientToFlow(state, event.clientX, event.clientY);
      const armed = state.connectionClickStartHandle;
      const completing = Boolean(armed && armed.nodeId !== current.nodeId);
      const port = flow ? nearestHandleOnNode(state, current.nodeId, flow, completing ? "edge" : "midpoint") : null;
      const nodeId = current.nodeId;
      const handleId = port?.handleId ?? current.handleId;
      const fraction = port?.fraction ?? current.fraction;
      if (!handleId || !isSide(handleId)) return;
      const pin = { nodeId, handleId, fraction: completing ? fraction : 0.5 };
      if (!armed || armed.nodeId === nodeId) {
        store.setState({ connectionClickStartHandle: null });
        clearConnectionOrigin();
        setHotPort(null);
        setPointer(null);
        if (isSide(current.handleId)) onPortDuplicateRef.current({ nodeId, handleId: current.handleId });
        return;
      }
      setHotPort(pin);
      syncPlacedHandles(state);
      const connection: Connection = {
        source: armed.nodeId,
        sourceHandle: armed.id ?? null,
        target: nodeId,
        targetHandle: handleId,
      };
      store.setState({ connectionClickStartHandle: null });
      if (
        !sameAttachmentPoint(
          connection.source,
          connection.sourceHandle,
          0.5,
          connection.target,
          connection.targetHandle,
          fraction,
        ) &&
        isValidRef.current(connection)
      ) {
        armClickSwallow();
        onConnectRef.current(connection);
      }
      clearConnectionOrigin();
      setHotPort(null);
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Element)) return;
      const state = store.getState();
      const armed = state.connectionClickStartHandle;
      if (blockedTarget(target)) {
        // An end knob reconnects that end. Drop an armed click so the preview does not stay up.
        if (armed && target.closest(".noodle-end")) {
          store.setState({ connectionClickStartHandle: null });
          clearConnectionOrigin();
          setHotPort(null);
        }
        return;
      }
      // A new noodle starts only on the selected port. A click that is already armed lands on the element under the pointer.
      const port =
        portOnBand(state, event.clientX, event.clientY) ??
        (armed ? portAtClient(state, event.clientX, event.clientY) : null);
      if (!port?.handleId || !isSide(port.handleId)) {
        if (armed) {
          store.setState({ connectionClickStartHandle: null });
          clearConnectionOrigin();
          setHotPort(null);
        }
        return;
      }
      if (gesture) {
        finishGesture();
        gesture = null;
        notePortRelease();
      }
      clearEdgeSelection(state);
      holdSelection();
      beginPortGesture();
      event.stopPropagation();
      event.preventDefault();
      gesture = {
        nodeId: port.nodeId,
        handleId: port.handleId,
        fraction: port.fraction ?? 0.5,
        x: event.clientX,
        y: event.clientY,
        pointerId: event.pointerId,
        dragged: false,
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

    const onClick = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Element) || blockedTarget(target)) return;
      const state = store.getState();
      if (portOnBand(state, event.clientX, event.clientY)) {
        event.stopPropagation();
        event.preventDefault();
        return;
      }
      if (state.connectionClickStartHandle && portAtClient(state, event.clientX, event.clientY)) {
        event.stopPropagation();
        event.preventDefault();
      }
    };

    root.addEventListener("pointerdown", onDown, true);
    root.addEventListener("click", onClick, true);
    return () => {
      gesture = null;
      finishGesture();
      consumePortGesture();
      root.removeEventListener("pointerdown", onDown, true);
      root.removeEventListener("click", onClick, true);
      store.setState({ connectionClickStartHandle: null });
      clearConnectionOrigin();
      setHotPort(null);
    };
  }, [active, store]);

  useEffect(() => {
    if (!active || !start) return;
    const onMove = (event: PointerEvent) => setPointer({ x: event.clientX, y: event.clientY });
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  }, [active, start]);

  if (!active || !start || !pointer || dragging) return null;
  return <ConnectPreview start={start} pointer={pointer} />;
}

function ConnectPreview({
  start,
  pointer,
}: {
  start: NonNullable<ReactFlowState["connectionClickStartHandle"]>;
  pointer: { x: number; y: number };
}) {
  const store = useStoreApi();
  const state = store.getState();
  const origin = getConnectionOrigin();
  const fraction =
    origin && origin.nodeId === start.nodeId && origin.handleId === (start.id ?? "") ? origin.fraction : undefined;
  const from = portGeometry(state, start.nodeId, start.id ?? null, fraction);
  if (!from) return null;
  const bounds = state.domNode?.getBoundingClientRect();
  if (!bounds || state.transform[2] === 0) return null;
  const [tx, ty, zoom] = state.transform;
  const raw = {
    x: (pointer.x - bounds.left - tx) / zoom,
    y: (pointer.y - bounds.top - ty) / zoom,
  };
  const hover = getHoverTarget();
  const landing = hover ? landingGeometry(state, hover) : null;
  const to = landing ?? raw;
  const path = layoutNoodle({
    shape: "elbow",
    source: { x: from.x, y: from.y },
    target: { x: to.x, y: to.y },
    sourcePosition: from.position,
    targetPosition: landing ? landing.position : facing(from.x, from.y, to.x, to.y),
    bends: [],
    curveOffset: 0,
  }).path;

  return (
    <ViewportPortal>
      <svg className="noodle-connect-preview" style={{ zIndex: layers.canvas }} aria-hidden>
        <defs>
          <marker id="noodle-connect-preview-arrow" viewBox="0 0 16 16" markerWidth="14" markerHeight="14" refX={markerFit("arrow").refX} refY="8" orient="auto" markerUnits="userSpaceOnUse">
            <path d="M2 2.5 14 8 2 13.5 5.2 8Z" fill={DEFAULT_NOODLE_COLOR} />
          </marker>
        </defs>
        <path d={trimPathEnds(path, 0, markerFit("arrow").inset)} fill="none" stroke={DEFAULT_NOODLE_COLOR} strokeWidth={2} markerEnd="url(#noodle-connect-preview-arrow)" />
      </svg>
    </ViewportPortal>
  );
}
