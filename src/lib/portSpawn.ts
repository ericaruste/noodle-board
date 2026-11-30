import type { SideId } from "./attachment";
import type { NodeBox } from "./attachment";

/** Air between the original and a port copy, in flow pixels. */
export const PORT_SPAWN_GAP = 48;

/** Pointer travel below this still counts as a click. */
export const PORT_PRESS_SLOP = 5;

export type SpawnSize = { width: number; height: number };

function rect(spot: { x: number; y: number }, size: SpawnSize): NodeBox {
  return { x: spot.x, y: spot.y, width: size.width, height: size.height };
}

function overlaps(a: NodeBox, b: NodeBox) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function blocked(spot: { x: number; y: number }, size: SpawnSize, obstacles: readonly NodeBox[]) {
  const box = rect(spot, size);
  return obstacles.some((obstacle) => overlaps(box, obstacle));
}

/** Top-left of a copy sitting on `side` of `anchor`, with {@link PORT_SPAWN_GAP} between the boxes. */
export function slotBeside(anchor: NodeBox, size: SpawnSize, side: SideId, gap = PORT_SPAWN_GAP) {
  if (side === "right") return { x: anchor.x + anchor.width + gap, y: anchor.y };
  if (side === "left") return { x: anchor.x - gap - size.width, y: anchor.y };
  if (side === "bottom") return { x: anchor.x, y: anchor.y + anchor.height + gap };
  return { x: anchor.x, y: anchor.y - gap - size.height };
}

/** Above, then below, then further along the port. Top and bottom ports use right, then left, then further out. */
function neighborSides(side: SideId): SideId[] {
  if (side === "left" || side === "right") return ["top", "bottom", side];
  return ["right", "left", side];
}

function covering(spot: { x: number; y: number }, size: SpawnSize, obstacles: readonly NodeBox[]) {
  const box = rect(spot, size);
  let best: NodeBox | null = null;
  let area = 0;
  for (const obstacle of obstacles) {
    if (!overlaps(box, obstacle)) continue;
    const overlap =
      Math.max(0, Math.min(box.x + box.width, obstacle.x + obstacle.width) - Math.max(box.x, obstacle.x)) *
      Math.max(0, Math.min(box.y + box.height, obstacle.y + obstacle.height) - Math.max(box.y, obstacle.y));
    if (overlap >= area) {
      area = overlap;
      best = obstacle;
    }
  }
  return best;
}

/**
 * Where a port click puts the copy.
 * The first spot is on that side of the original. If something is already there,
 * the copy sits above, below, or further along that element, whichever is free.
 */
export function placePortCopy(
  origin: NodeBox,
  size: SpawnSize,
  side: SideId,
  obstacles: readonly NodeBox[],
  gap = PORT_SPAWN_GAP,
): { x: number; y: number } {
  const blockedBy = [origin, ...obstacles];
  const direct = slotBeside(origin, size, side, gap);
  if (!blocked(direct, size, blockedBy)) return direct;

  let anchor = covering(direct, size, obstacles) ?? rect(direct, size);
  for (let step = 0; step < 8; step += 1) {
    for (const neighbor of neighborSides(side)) {
      const spot = slotBeside(anchor, size, neighbor, gap);
      if (!blocked(spot, size, blockedBy)) return spot;
    }
    const outward = slotBeside(anchor, size, side, gap);
    anchor = rect(outward, size);
  }
  return slotBeside(anchor, size, side, gap);
}

/** The side of `copy` that faces `origin`. */
export function sideFacing(origin: NodeBox, copy: NodeBox): SideId {
  const dx = origin.x + origin.width / 2 - (copy.x + copy.width / 2);
  const dy = origin.y + origin.height / 2 - (copy.y + copy.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? "right" : "left";
  return dy >= 0 ? "bottom" : "top";
}
