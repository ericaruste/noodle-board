---
id: NB-87
title: Noodle port
status: Done
priority: 3
labels: [Feature, UX]
parent: NB-E6
blockedBy: []
estimate: 2
linear_id: ERI-103
linear_url: https://linear.app/ericar/issue/ERI-103/noodle-port
---

## Context

Building block for the dot on a canvas element. Figma component `port`, on the spec frame titled `noodle/port`, node `588:3363`.

The property is `state`: `zone`, `target`, `zone-hover`, and `hover`. The sheet labels `default` and `selected` are not property values. `default` is `zone`. `selected` is `hover`.

`zone` and `target` are 8px circles, `brand.scale.8`. `zone-hover` and `hover` are 12px circles, `brand.scale.12`. The circle is fully round.

The paints use the marker tokens added on 29 Nov 2026:

| Token | Points at | Value |
| --- | --- | --- |
| `mapped.surface.marker` | `alias.primary.600` | `#3B76AF` |
| `mapped.surface.marker-hover` | `alias.primary.500` | `#4A94DB` |
| `mapped.border.marker` | `alias.primary.600` | `#3B76AF` |
| `mapped.border.marker-light` | `brand.foundation.white` | `#FFFFFF` |
| `mapped.icon.marker` | `alias.primary.600` | `#3B76AF` |
| `mapped.icon.marker-hover` | `brand.foundation.white` | `#FFFFFF` |

The board already draws ports in [`src/canvas/ObjectPorts.tsx`](../src/canvas/ObjectPorts.tsx). Each side is a React Flow `Handle`. [`src/index.css`](../src/index.css) paints the idle dot `#64748b` with no border. At zoom 1 the size is 8px (`PORT_PX` in [`src/canvas/NoodleResizer.tsx`](../src/canvas/NoodleResizer.tsx)). Drag feedback uses `noodle-port-outline`, `noodle-port-fill`, and `noodle-port-marker` with slate colors. There is no shared component and no marker-token paint. [`docs/noodle-ports.md`](../docs/noodle-ports.md) describes that behavior.

## Problem

The library has no port block, and the token set has no marker colors for it. The sheet’s four states and the down arrow are not a component the board can reuse later.

## Repro

1. Select a sticky, image, text, or shape on the board.
2. The four ports are slate dots. They do not use the marker tokens, and they do not draw an arrow.
3. Open the Figma frame `noodle/port` (node `588:3363`). `zone`, `target`, `zone-hover`, and `hover` are not in the component library.

## Acceptance criteria

- [x] `state` is `zone`, `target`, `zone-hover`, and `hover`
- [x] `zone` and `target` are 8px circles. `zone-hover` and `hover` are 12px circles
- [x] `zone` fills with `mapped.surface.marker` and strokes with `mapped.border.marker-light`
- [x] `target` and `zone-hover` have no fill. Their ring is `mapped.border.marker`
- [x] `zone-hover` draws a down arrow in `mapped.icon.marker`
- [x] `hover` fills with `mapped.surface.marker-hover` and draws the down arrow in `mapped.icon.marker-hover`
- [x] `zone` and `target` draw no arrow
- [x] The circle stays 8px or 12px with the stroke inside that box
- [x] `?trial=noodle-port` and `#noodle-port` show `zone`, `target`, `zone-hover`, and `hover`
- [x] The live board is unchanged when the trial page is absent
- [x] The six marker tokens are in `tokens/tokens.json`, and the CSS variables, Tailwind theme, and token lookup include them

## Technical notes

Add `src/components/NoodlePort.tsx`. Register the trial in `src/main.tsx` the same way as `slider-thumb`, for both the query and the hash. The preview paints the four states and does not mount the board.

`zone` is the sheet’s “Default (dot)”: fill `mapped.surface.marker`, stroke `mapped.border.marker-light` at `alias.border-width.xsm` (1px), drawn inside the 8px circle.

`target` is the empty ring on the same 8px line. The spec bullets do not name it. The drawn ring is `mapped.border.marker` at the same 1px inside stroke, with no fill and no arrow.

`zone-hover` is “Zone hover (outlined arrow)”: no fill, ring `mapped.border.marker` at 1px inside the 12px circle, down arrow in `mapped.icon.marker`.

`hover` is “Arrow hover (filled arrow)”, which the sheet labels `selected`: fill `mapped.surface.marker-hover`, down arrow in `mapped.icon.marker-hover`. No separate ring on top of that fill.

The arrow is centered in the 12px circle. Match the down-arrow glyph in the Figma `port` component. The 12px variants use an auto-layout gap of 8. The 8px variants use a gap of 0. That gap does not change the 8px or 12px box.

The property is `state`. There is no `size` prop. The size follows the state. There is no text and no divider.

The spec sheet around the component (the title, the state labels, the red 8px and 12px notes, the dashed lines, the four-glyph legend, the behavior paragraph, and the diamond sketch) is documentation. It is not part of the component.

This ticket adds the six marker tokens to `tokens/tokens.json`. `mapped.surface.marker`, `mapped.border.marker`, and `mapped.icon.marker` point at `alias.primary.600`. `mapped.surface.marker-hover` points at `alias.primary.500`. `mapped.border.marker-light` and `mapped.icon.marker-hover` point at `brand.foundation.white`, because white has no alias. `npm run tokens` writes those names into `src/styles/tokens.css`, `src/styles/tailwind-theme.js`, and `docs/token-lookup.md`. The port component uses those names.

This port is not the noodle gesture. `ObjectPorts`, `PortMagnet`, and the port CSS stay as they are. It is not a toolbar or popover, so it adds no FloatingPanel and no layer.

Add a Noodle port section to `docs/design-system-notes.md` with its own token table, the `state` property, and the painted states. Shadow, blur, and the dot grid are `not a token`. The frame shows no shadow on the circle.

## Out of scope

Replacing the ports on the board. Starting a noodle, a press state, or a drag. The note about a Miro-style port with one hover and no selection area. A disabled state. A size prop. The diamond sketch. Shadows as a token.
