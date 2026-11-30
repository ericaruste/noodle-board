import { useStore, type ConnectionLineComponentProps, type Node } from "@xyflow/react";
import { landingGeometry } from "./PortMagnet";
import { portRadius } from "./NoodleResizer";
import { DEFAULT_NOODLE_COLOR } from "../lib/noodleData";
import { pointBeyond } from "../lib/noodleEnds";
import { layoutNoodle, markerFit, trimPathEnds } from "../lib/noodleRoute";
import { getHoverTarget, useHoverTarget } from "../lib/portHot";

/** Preview follows the landing point. The raw pointer is never the end while a landing is active. */
export default function NoodleConnectionLine({
  fromX,
  fromY,
  fromPosition,
  toX,
  toY,
  toPosition,
}: ConnectionLineComponentProps<Node>) {
  const hover = useHoverTarget();
  const zoom = useStore((state) => state.transform[2] || 1);
  const landing = useStore((state) => {
    const current = getHoverTarget();
    if (!current) return "";
    const point = landingGeometry(state, current);
    if (!point) return "";
    return `${point.x}:${point.y}:${point.position}`;
  });
  let targetX = toX;
  let targetY = toY;
  let targetPosition = toPosition;
  if (hover && landing) {
    const [x, y, position] = landing.split(":");
    targetX = Number(x);
    targetY = Number(y);
    targetPosition = position as typeof toPosition;
  }
  const source = pointBeyond(fromX, fromY, fromPosition, portRadius(zoom, "lg"));
  const path = layoutNoodle({
    shape: "elbow",
    source,
    target: { x: targetX, y: targetY },
    sourcePosition: fromPosition,
    targetPosition,
    bends: [],
    curveOffset: 0,
  }).path;
  return (
    <>
      <defs>
        <marker
          id="noodle-drag-arrow"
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
      <path
        d={trimPathEnds(path, 0, markerFit("arrow").inset)}
        fill="none"
        stroke={DEFAULT_NOODLE_COLOR}
        strokeWidth={2}
        style={{ stroke: DEFAULT_NOODLE_COLOR }}
        className="react-flow__connection-path"
        markerEnd="url(#noodle-drag-arrow)"
      />
    </>
  );
}
