import type { Polyline } from '../circuit/font';
import { buildSolid } from './shapes';
import { drawSolid, type SolidLines } from './hiddenLines';
import { projector } from './projection';
import { solidDims, solidLook, solidPaint, type SolidSpec } from './types';
import type { ShadeStyle } from './shading';

export type { SolidLines } from './hiddenLines';

/** Bounding box of polylines. */
export function linesBox(ls: Polyline[]): { x0: number; y0: number; x1: number; y1: number } {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const l of ls) for (const [x, y] of l) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1 };
}
const allLines = (s: SolidLines) => [...s.visible, ...s.hidden, ...s.axes];

/** Shading options of a spec (undefined = nothing to fill, the plain line drawing). */
function shadeStyle(spec: SolidSpec): ShadeStyle | undefined {
    const look = solidLook(spec), faces = solidPaint(spec).faces;
    if (!look.shaded && Object.keys(faces).length === 0) return undefined;
    return { fill: look.shaded ? look.color : null, shaded: look.shaded, faces };
}

/** The drawing of the solid described by `spec`, in model units (y down). */
export function renderSolid(spec: SolidSpec, res = 1024): SolidLines {
    const g = buildSolid(spec.kind, solidDims(spec));
    return drawSolid(g, projector(spec.projection, spec.yaw, spec.pitch), { hidden: spec.hidden, axes: spec.axes, res, shade: shadeStyle(spec) });
}

/** Everything drawn, for the size and placing. */
export function solidBox(s: SolidLines) { return linesBox(allLines(s)); }
