import type { PlotSpec, Plot2D } from './math/plot';
import type { SolidSpec } from './solid/types';
import type { Circuit } from './circuit/types';
import type { CircuitLook } from './circuit/circuitModal';
import { PageTemplate } from './templates';
import type { PageFormat } from './pageFormat';

export interface Point { x: number; y: number; pressure: number; }
export interface Stroke {
    points: Point[];
    color: string;
    width: number;
    isHighlighter: boolean;
    isEraser?: boolean;   // old notes only – converted to cut strokes on load
    // Shapes: points = [start, end]
    shape?: 'line' | 'rect' | 'ellipse' | 'triangle';
    right?: boolean;      // triangle: right triangle (missing = isosceles)
    dash?: 'solid' | 'dashed' | 'dotted' | 'dashdot';
    fillAlpha?: number;   // fill opacity 0–1 of a filled shape (missing = 1, solid)
    noLine?: boolean;     // filled shape drawn without its outline
    fill?: boolean;
    fillColor?: string;   // fill color of a filled shape (missing = the outline color)
    arrow?: boolean;
    poly?: boolean;       // freehand stroke drawn as a polyline (pieces of cut shapes)
    closed?: boolean;     // poly: closed polygon (a shape split in two or stretched after rotating) – may have fill,
                          // fillColor, fillAlpha, noLine like the shapes
    rot?: number;         // rotation of a rectangle / ellipse / triangle around its center (radians)
    g?: string;           // group: items with the same g are selected and moved together (format v3)
    lock?: boolean;       // locked: cannot be selected, moved or erased (format v3)
    alpha?: number;       // pen opacity 0.1–1 (missing = 1, fully opaque)
    round?: boolean;      // highlighter: round ends and corners like a marker (missing = flat ends)
    src?: StrokeSource;   // first stroke of an inserted 3D solid / circuit / function plot (as ink): what it was drawn from (allows editing it later)
    sid?: string;         // every stroke of such a drawing: the drawing's id (see view/drawingSource.ts)
}
/**
 * What an inserted drawing was made from (kept on its first stroke). `ink` / `width`: the pen color and line width
 * used for it, so an edited drawing looks the same. `id`: the drawing's id (`sid` of its strokes); `n` / `pts`: how many
 * strokes and points it had – when they differ, part of it was erased and it is no longer offered for editing.
 */
export type StrokeSource = { id: string; n: number; pts: number; ink: string; width: number } & (
    | { type: 'solid'; spec: SolidSpec }
    | { type: 'circuit'; circuit: Circuit; look: CircuitLook }
    | { type: 'plot'; spec: Plot2D });
export interface ImageItem {
    id: string;
    path?: string;   // file path in the vault (preferred)
    data?: string;   // data URL – only when the file could not be saved
    x: number; y: number; w: number; h: number;
    rot?: number;    // rotation around the center (radians)
    plot?: PlotSpec; // function plot – allows editing it later
    g?: string;      // group (format v3)
    lock?: boolean;  // locked (format v3)
}
export interface PageData {
    strokes: Stroke[];
    images?: ImageItem[];
    bgPath?: string;    // page background (imported PDF) as a file in the vault
    bgImage?: string;   // old format: base64
    tpl?: PageTemplate; // pattern of this page (when different from the note default)
    paper?: string;     // paper color of this page (#rrggbb)
    w?: number;         // page width (logical units; missing = A4 portrait, 800) – format v4
    h?: number;         // page height (missing = 1131)
    endless?: boolean;  // endless page: grows down by itself when you write near its bottom edge
    title?: string;     // page title – entry in the table of contents (bookmark)
    pair?: boolean;     // shown side by side with the next page (manual pair; display only)
}
export interface NoteData {
    pages: PageData[];
    defaults?: { tpl?: PageTemplate; paper?: string; format?: PageFormat };
    /** Permanent note id (format v3) – the version history is tied to it, so it survives renaming. */
    id?: string;
}
export interface Bounds { x: number; y: number; w: number; h: number; }
export interface BBox { x0: number; y0: number; x1: number; y1: number; }

export interface PageView {
    outer: HTMLElement;                  // .hw-single-page-container
    container: HTMLElement;              // .hw-page-a4
    bgEl: HTMLImageElement | null;
    imgLayer: HTMLElement;
    imgEls: Map<string, HTMLImageElement>;
    active: boolean;                     // whether the canvases are "live" (page near the view)
    redrawAt?: number;                   // when the canvas window was last fully redrawn during a zoom gesture
    scale: number;                       // current canvas resolution (pixels per logical unit)
    win: Bounds;                         // part of the page (logical coordinates) covered by the canvases
    highAllocated: boolean;              // whether the highlighter layer has its full size
    crisp: number;                       // requested resolution before the pixel budget limit
    fixed: { w: number; h: number } | null;   // fixed canvas window size (lets it move without redrawing)
}

export type HistoryEntry =
    | { type: 'add'; page: number; stroke: Stroke }
    | { type: 'move'; page: number; strokes: Stroke[]; images: ImageItem[]; dx: number; dy: number }
    | { type: 'scale'; page: number; strokes: Stroke[]; images: ImageItem[]; ax: number; ay: number; k: number }
    | { type: 'rotate'; page: number; strokes: Stroke[]; images: ImageItem[]; cx: number; cy: number; angle: number }
    | { type: 'delete'; page: number; items: { stroke: Stroke; index: number }[]; imgItems: { image: ImageItem; index: number }[] }
    | { type: 'replace'; page: number; before: Stroke[]; after: Stroke[]; imgAttrs?: AttrChange[] }
    | { type: 'addImage'; page: number; image: ImageItem; index: number }
    | { type: 'transfer'; page: number; to: number; strokes: Stroke[]; images: ImageItem[]; dy: number; dx?: number }
    | { type: 'paste'; page: number; strokes: Stroke[]; images: ImageItem[] }
    | { type: 'cropImage'; page: number; image: ImageItem; before: ImageSnap; after: ImageSnap }
    | { type: 'attrs'; page: number; changes: AttrChange[] }
    | { type: 'order'; page: number; before: ItemLists; after: ItemLists }
    | { type: 'multiMove'; page: number; moves: { strokes: Stroke[]; images: ImageItem[]; dx: number; dy: number }[] };

/** Change of item attributes (color, width, group, lock) – state before and after. */
export interface AttrChange { item: Stroke | ImageItem; before: Record<string, unknown>; after: Record<string, unknown>; }
/** Order of page items (for undoing "bring to front / send to back"). */
export interface ItemLists { strokes: Stroke[]; images: ImageItem[]; }

/** Image state before/after cropping (for undo). */
export interface ImageSnap { path?: string; data?: string; x: number; y: number; w: number; h: number; plot?: PlotSpec; }

export interface Selection { page: number; strokes: Stroke[]; images: ImageItem[]; }
