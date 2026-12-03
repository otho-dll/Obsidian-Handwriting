import type { Stroke, StrokeSource } from '../types';

/**
 * Inserted drawings (3D solids, circuits, function plots as ink) that can be edited later. Every stroke of such a drawing carries the
 * drawing's id (`sid`); its first stroke also carries what it was drawn from (`src`) with the number of strokes and
 * points it had. Edit is offered only while the drawing is whole: the eraser cuts strokes (pieces keep `sid`), which
 * changes these numbers. Moving, scaling, rotating, recoloring, grouping or writing over it does not.
 * No DOM / Obsidian here – testable in Node.
 */

export type Box = { x0: number; y0: number; x1: number; y1: number };

/** Bounding box of stroke points. */
export function strokesBox(strokes: Stroke[]): Box {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of strokes) for (const p of s.points) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    return { x0, y0, x1, y1 };
}

/** Where a drawing goes on the page: page = (model - origin) · k + at. */
export interface DrawingPlace { ox: number; oy: number; k: number; ax: number; ay: number }

/**
 * Where an edited drawing goes: the old one (drawn again from what it was made from) is matched to its strokes now on
 * the page – they may have been moved or scaled – and the new one gets the same scale and the same model origin.
 */
export function placeLike(oldBox: Box, onPage: Box): DrawingPlace {
    const ow = oldBox.x1 - oldBox.x0, oh = oldBox.y1 - oldBox.y0, pw = onPage.x1 - onPage.x0, ph = onPage.y1 - onPage.y0;
    const k = ow >= oh ? pw / Math.max(1e-6, ow) : ph / Math.max(1e-6, oh);
    return { ox: (oldBox.x0 + oldBox.x1) / 2, oy: (oldBox.y0 + oldBox.y1) / 2, k: isFinite(k) && k > 0 ? k : 1, ax: (onPage.x0 + onPage.x1) / 2, ay: (onPage.y0 + onPage.y1) / 2 };
}

/** Marks new strokes as one drawing made from `src` (its id and counts go on the first stroke). */
export function markDrawing(strokes: Stroke[], src: StrokeSource): void {
    if (!strokes.length) return;
    for (const s of strokes) s.sid = src.id;
    src.n = strokes.length;
    src.pts = strokes.reduce((t, s) => t + s.points.length, 0);
    strokes[0].src = src;
}

/** A source that can be edited: the right type and data, with the id and counts of this version. */
function usableSource(s: Stroke): StrokeSource | null {
    const src = s.src;
    if (!src || typeof src !== 'object' || typeof src.id !== 'string' || typeof src.n !== 'number' || typeof src.pts !== 'number') return null;
    const ok = src.type === 'solid' ? !!src.spec && typeof src.spec === 'object'
        : src.type === 'circuit' ? !!src.circuit && typeof src.circuit === 'object'
        : src.type === 'plot' ? !!src.spec && typeof src.spec === 'object' && src.spec.kind === '2d' && Array.isArray(src.spec.curves)
        : false;
    if (!ok) return null;
    return src;
}

/**
 * The drawing to edit for a selection: exactly one drawing among the selected strokes, still whole (nothing erased).
 * Returns its source and all of its strokes on the page (also ones not selected).
 */
export function editableDrawing(selected: Stroke[], pageStrokes: Stroke[]): { src: StrokeSource; strokes: Stroke[] } | null {
    const ids = new Set(selected.map(s => s.sid).filter((v): v is string => typeof v === 'string'));
    if (ids.size !== 1) return null;
    const id = [...ids][0];
    const strokes = pageStrokes.filter(s => s.sid === id);
    // the stroke with the source (pieces cut by the eraser keep a copy of it – then the counts differ anyway)
    const head = strokes.find(s => usableSource(s)?.id === id);
    const src = head ? usableSource(head) : null;
    if (!src) return null;
    const pts = strokes.reduce((t, s) => t + s.points.length, 0);
    return strokes.length === src.n && pts === src.pts ? { src, strokes } : null;
}
