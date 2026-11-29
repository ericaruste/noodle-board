import type { CSSProperties } from "react";

export type ResizeHandlerState = "default" | "hover" | "selected" | "disabled";

type ResizeHandlerProps = {
  /** Painted variant. Leave unset for the resting square. */
  state?: ResizeHandlerState;
  className?: string;
  style?: CSSProperties;
};

const paint: Record<ResizeHandlerState, string> = {
  default: "[box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-control)]",
  hover: "[outline:var(--alias-border-width-sm)_solid_var(--mapped-border-action-ring)] [outline-offset:0]",
  selected:
    "[outline:var(--alias-border-width-sm)_solid_var(--mapped-border-action-ring-pressed)] [outline-offset:0]",
  disabled: "[box-shadow:inset_0_0_0_var(--alias-border-width-xsm)_var(--mapped-border-disabled)]",
};

/** Corner handle. 12px square, 2px corner. Hover and selected hide the stroke and draw the ring outside. */
export function ResizeHandler({ state = "default", className = "", style }: ResizeHandlerProps) {
  return (
    <span
      data-resize-handler=""
      data-state={state}
      style={style}
      className={`inline-block shrink-0 size-brand-scale-12 rounded-alias-border-radius-sm bg-mapped-surface-action-solid ${paint[state]} ${className}`}
    />
  );
}

const previewStates: ResizeHandlerState[] = ["default", "hover", "selected", "disabled"];

export function ResizeHandlerPreview() {
  return (
    <main className="flex min-h-screen flex-col gap-brand-scale-24 bg-mapped-surface-page p-brand-scale-24">
      <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
        Resize handler
      </p>
      <div className="flex items-end gap-brand-scale-32">
        {previewStates.map((state) => (
          <div key={state} className="flex flex-col items-center gap-brand-scale-8">
            <ResizeHandler state={state} />
            <p className="font-alias-font-family-body text-responsive-desktop-body-sm-size leading-responsive-desktop-body-sm-line-height-tight text-mapped-text-default">
              {state}
            </p>
          </div>
        ))}
      </div>
    </main>
  );
}
