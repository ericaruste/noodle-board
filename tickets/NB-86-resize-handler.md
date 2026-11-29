---
id: NB-86
title: Resize handler
status: Done
priority: 3
labels: [Feature, UX]
parent: NB-E6
blockedBy: []
estimate: 2
linear_id: ERI-102
linear_url: https://linear.app/ericar/issue/ERI-102/resize-handler
---

## Context

Building block for the corner of a selected canvas element. Figma component `handler/resize`, node `586:3357`.

The square is 12px, `brand.scale.12`. The corner is `alias.border-radius.sm` (2px). States are default, hover, selected, and disabled. The paints match `slider/thumb`: the same fill, the same inside stroke, and the same outside ring. Selected uses the ring that the thumb calls pressed.

The board already draws corner handles in [`src/canvas/NoodleResizer.tsx`](../src/canvas/NoodleResizer.tsx). `ResizeHandles` paints the four corners as `.react-flow__resize-control.handle`. [`src/index.css`](../src/index.css) sizes them with `--noodle-handle-size` (`HANDLE_PX` is 12), fills them `#fff`, and strokes them `1px solid #475569` with a 2px radius. Edge handles stay invisible strips. [`src/canvas/GroupSelection.tsx`](../src/canvas/GroupSelection.tsx) uses the same `ResizeHandles`. There is no shared component and no hover, selected, or disabled paint.

[`src/components/SliderThumb.tsx`](../src/components/SliderThumb.tsx) is the closest building block. `?trial=slider-thumb` shows its states. It is a circle. This handler is a rounded square.

## Problem

A selected element needs a corner handle that can be reused, with the four states from `handler/resize`. The board still paints that corner as a hardcoded square.

## Repro

1. Select a sticky, image, text, or shape on the board.
2. The four corners are 12px squares with a slate stroke and no hover or selected ring.
3. Open the Figma frame `handler/resize` (node `586:3357`). Default, hover, selected, and disabled are not on the board.

## Acceptance criteria

- [x] The square is 12px with a 2px corner
- [x] Fill, stroke, and ring use the same semantic tokens as the thumb
- [x] Default and disabled draw an inside stroke. Hover and selected hide that stroke
- [x] Hover and selected draw the ring outside the square, and the square stays 12px
- [x] `?trial=resize-handler` and `#resize-handler` show default, hover, selected, and disabled
- [x] A selected element and a group box paint this square on each corner
- [x] On the board, a corner rests on default, paints hover while the pointer is over it, and paints selected while that corner is dragged
- [x] Edge strips stay lines, and dragging a corner still resizes

## Technical notes

Add `src/components/ResizeHandler.tsx`, next to `SliderThumb`. Register the trial in `src/main.tsx` the same way as `slider-thumb`, for both the query and the hash. The preview paints the four states and does not mount the board.

The fill is `mapped.surface.action-solid` (`#FCFCFE`) in every state.

Default stroke is `mapped.border.control` (`#C0C4C9`) at `alias.border-width.xsm` (1px), drawn inside the square. Disabled stroke is `mapped.border.disabled` (`#D8DCE2`) at the same width. Hover and selected hide the stroke.

The ring is a stroke outside the square and does not change the 12px size. Hover uses `mapped.border.action-ring` (`#B7D4F1`). Selected uses `mapped.border.action-ring-pressed` (`#6EA9E2`). Both are 2px, `alias.border-width.sm`. `SliderThumb` already draws this pair with an inset box-shadow for the stroke and an outline for the ring. Use that, and use `rounded-alias-border-radius-sm` instead of a full circle.

The property is `state`: `default`, `hover`, `selected`, `disabled`. There is no `size`. The sheet draws one 12px square. There is no text and no divider.

The spec sheet around the component (state names, the red 12px notes, the dashed frame, and the title) is documentation. It is not part of the component.

`ResizeHandles` in [`src/canvas/NoodleResizer.tsx`](../src/canvas/NoodleResizer.tsx) paints `ResizeHandler` on each corner. [`src/canvas/GroupSelection.tsx`](../src/canvas/GroupSelection.tsx) uses the same handles. The hit target stays the corner control. [`src/index.css`](../src/index.css) no longer fills or strokes that control. The square fills `--noodle-handle-size`, which is 12px at zoom 1 and grows when zoomed out. Resting is `default`. The pointer over a corner is `hover`. Dragging that corner is `selected` until the pointer comes up. `disabled` stays on the trial. Edge strips stay lines. The drag math is unchanged. The corners sit on the selection layer with the rest of the selection chrome. This is not a toolbar or popover, so it adds no FloatingPanel and no layer.

Add a Resize handler section to `docs/design-system-notes.md` with its own token table, the `state` property, and the painted states. Shadow, blur, and the dot grid are `not a token`. The frame shows no shadow on the square.

The new `mapped.*.marker` colors are not this handle. The measured paints are the thumb tokens above.

## Out of scope

Edge resize strips. Changing the drag math. A second size. A focus or pressed variant. The marker tokens. Shadows as a token.
