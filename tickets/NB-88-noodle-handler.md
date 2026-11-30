---
id: NB-88
title: Noodle handler
status: Done
priority: 3
labels: [Feature, UX]
parent: NB-E6
blockedBy: []
estimate: 3
linear_id: ERI-104
linear_url: https://linear.app/ericar/issue/ERI-104/noodle-handler
---

## Context

A selected noodle used the same port painting as an element, or a plain dot on the line. [`src/components/NoodlePort.tsx`](../src/components/NoodlePort.tsx) is the element port: `zone`, `target`, `zone-hover`, and `hover`, with a chevron on the two hover states.

The body of a noodle is reshaped in [`src/canvas/NoodleEdge.tsx`](../src/canvas/NoodleEdge.tsx). A handle on the line only moved across that segment. A curve handle only moved up and down, through `curveOffset` in [`src/lib/noodleRoute.ts`](../src/lib/noodleRoute.ts).

Arrowheads were a fixed 14px marker. The stroke ran to the tip, so the line showed past the arrow, the circle, and the diamond. Pulling the open arrow back left a gap. Changing thin, medium, or thick did not change the head. Thickness is 1.25, 2, and 3.5 in [`src/lib/noodleData.ts`](../src/lib/noodleData.ts).

## Problem

The handles on a noodle are not the ports on an element. Dragging one should line up with the others, and a curve should slide sideways. The arrowhead should sit on the line, meet an open chevron, and grow with the line weight.

## Repro

1. Select a noodle. The handles on the line are the same chevron port as an element.
2. Drag a handle on the line toward another handle. It does not catch.
3. On a curve, drag the handle sideways. It only moves up and down.
4. Look at an arrow, circle, or diamond. A bit of the line shows past the tip. The open arrow either runs through the point or floats off the line.
5. Set the noodle to thick. The head stays the same size as medium.

## Acceptance criteria

- [x] A selected noodle uses `NoodleHandler`, not the element port. The two ends are `md`. Handles on the line are `sm`
- [x] Resting is the `target` ring. Hover and press are the filled `default`. The handler draws no chevron
- [x] Dragging a handle on the line snaps it into line with the other handles, about 8 screen pixels away
- [x] Dragging a curve handle sideways slides the bulge along the noodle. Up and down still changes how deep the bow is
- [x] The stroke stops inside the arrowhead, so it does not show past the tip of an arrow, triangle, circle, or diamond
- [x] The open arrow meets the line and does not show past the point
- [x] The arrowhead grows and shrinks with thin, medium, and thick. Medium stays the previous 14px head
- [x] Element ports stay `NoodlePort`. A chevron points out from the side it sits on. Selecting an element does not move noodles that are already connected

## Technical notes

`src/components/NoodleHandler.tsx` is the handle. Ends and free endpoints use `md`. Segment handles use `sm`.

`snapSegmentDelta` in [`src/lib/noodleRoute.ts`](../src/lib/noodleRoute.ts) pulls a segment drag onto the other handles. A sideways drag lines up on x. An up-and-down drag lines up on y. The grab is 8 screen pixels.

A curve stores `curveSlide` beside `curveOffset`. Sideways drag writes `curveSlide`. The bulge stays between the ends.

`markerFit` sizes the head from the stroke. Medium (2px) is 14px. The drawn path is shortened by `trimPathEnds` so the tip stays on the route end and the stroke stops inside the head. The open arrow joins farther forward than the filled heads, so the chevron meets the line.

`mapped.surface.marker` points at `alias.primary.300`. `alias.swatch.neutral.500` points at `alias.cool-neutral.700`. `mapped.surface.marker-light` is white. The element port uses a Lucide chevron at stroke 2.

This is not a toolbar or popover, so it adds no FloatingPanel and no layer.

## Out of scope

Rewriting NB-87. A guide line while a handle snaps. Snapping a curve handle. Merging this ticket into `main`.
