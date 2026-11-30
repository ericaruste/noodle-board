import { Handle, Position, useStore } from "@xyflow/react";
import { NoodlePort, type NoodlePortState } from "../components/NoodlePort";
import type { SideId } from "../lib/attachment";
import { useConnectionOrigin, useHandlePlacement, useHoverTarget, usePortCue, usePortsElement } from "../lib/portHot";

const SIDES = ["Top", "Right", "Bottom", "Left"] as const;

function offsetStyle(side: SideId, fraction: number) {
  const percent = `${fraction * 100}%`;
  if (side === "left" || side === "right") return { top: percent };
  return { left: percent };
}

function ObjectPort({ nodeId, side }: { nodeId: string; side: (typeof SIDES)[number] }) {
  const handleId = side.toLowerCase() as SideId;
  const hover = useHoverTarget();
  const portsElementId = usePortsElement();
  const cue = usePortCue();
  const origin = useConnectionOrigin();
  const placement = useHandlePlacement(nodeId, handleId);
  const connecting = useStore((state) => state.connection.inProgress || state.connectionClickStartHandle != null);
  const landing = hover?.elementId === nodeId;
  const filled = landing && hover.mode === "port" && hover.side === handleId;
  const originHere = origin?.nodeId === nodeId && origin.handleId === handleId;
  const originPort = connecting && placement != null && !placement.hot;
  const showPorts = portsElementId === nodeId || originPort || (connecting && originHere);
  const sliding = placement?.hot && !originHere;
  const className = sliding
    ? "noodle-port-hot"
    : landing || showPorts
      ? "noodle-ports-show"
      : undefined;
  const state: NoodlePortState =
    connecting && originHere
      ? "hover"
      : landing
        ? filled
          ? "zone"
          : "target"
        : cue?.nodeId === nodeId && cue.side === handleId
          ? cue.level === "arrow"
            ? "hover"
            : "zone-hover"
          : "zone";
  return (
    <Handle
      id={handleId}
      type="source"
      position={Position[side]}
      className={className}
      style={landing || !placement ? undefined : offsetStyle(handleId, placement.fraction)}
    >
      <NoodlePort state={state} side={handleId} size={state === "zone" || state === "target" ? "md" : "lg"} />
    </Handle>
  );
}

export default function ObjectPorts({ nodeId }: { nodeId: string }) {
  return (
    <>
      {SIDES.map((side) => (
        <ObjectPort key={side} nodeId={nodeId} side={side} />
      ))}
    </>
  );
}
