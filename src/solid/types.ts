/** 3D solids drawn as line drawings (no DOM – testable in Node). Model units: millimeters, z up. */
export type V3 = [number, number, number];

export type SolidKind =
    | 'cube' | 'box' | 'cylinder' | 'tube' | 'cone' | 'frustum' | 'sphere' | 'hemisphere'
    | 'torus' | 'prism' | 'pyramid' | 'tetrahedron' | 'wedge';

/** iso: isometric view; free: any angle (drag the preview). */
export type ProjectionKind = 'iso' | 'free';
export type HiddenMode = 'hide' | 'dashed' | 'solid';

export interface SolidSpec {
    kind: SolidKind;
    /** Proportions of each solid, kept separately (switching solids keeps them; older notes: absolute mm, see solidParams). */
    params: Partial<Record<SolidKind, Record<string, number>>>;
    projection: ProjectionKind;
    /** Free view: turn around the vertical axis and tilt (degrees). */
    yaw: number;
    pitch: number;
    hidden: HiddenMode;
    /** Center lines / axes of symmetry (dash-dot). */
    axes: boolean;
    /** Colors and shading (missing in sessions from older versions – see solidLook). */
    look?: SolidLook;
    /** Own colors of single faces and edges of each solid (by their numbers, see SolidGeom). */
    paint?: Partial<Record<SolidKind, SolidPaint>>;
}

/**
 * Look of the solid: the color of its lines, and only lines or shaded – filled in a few tones of `color` (lighter
 * where the light falls).
 */
export interface SolidLook {
    line: string;
    shaded: boolean;
    color: string;
}
/** Color of a shaded solid unless another is chosen: tones of gray. */
export const SHADE_GREY = '#b8bcc2';
/** Color of the lines unless another is chosen. */
export const LINE_BLACK = '#000000';
export interface SolidPaint { faces: Record<number, string>; edges: Record<number, string> }

const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** The look of a spec, filled in with defaults (also reads sessions of older versions: fill → shaded color). */
export function solidLook(spec: SolidSpec): SolidLook {
    const l = spec.look as (Partial<SolidLook> & { fill?: unknown }) | undefined;
    const line = isHex(l?.line) ? l.line.toLowerCase() : LINE_BLACK;
    if (l && 'fill' in l && !('color' in l)) return { line, shaded: isHex(l.fill), color: isHex(l.fill) ? l.fill : SHADE_GREY };
    return { line, shaded: l?.shaded === true, color: isHex(l?.color) ? l.color : SHADE_GREY };
}

/**
 * A spec from a note or an older session made valid: only the views that still exist (others become isometric).
 * `ink`: the color its lines were drawn in when the spec had no line color yet (solids inserted in the pen color).
 */
export function normalizeSolidSpec(spec: SolidSpec, ink?: string): SolidSpec {
    const s = spec;
    if (ink && isHex(ink) && !isHex((s.look as Partial<SolidLook> | undefined)?.line)) s.look = { ...solidLook(s), line: ink.toLowerCase() };
    if (s.projection !== 'iso' && s.projection !== 'free') s.projection = 'iso';
    if (typeof s.yaw !== 'number' || !isFinite(s.yaw)) s.yaw = 30;
    if (typeof s.pitch !== 'number' || !isFinite(s.pitch)) s.pitch = 20;
    s.look = solidLook(s);
    if (!s.params || typeof s.params !== 'object') s.params = {};
    // absolute dimensions of older versions become proportions (the size is set in the note)
    for (const k of Object.keys(s.params) as SolidKind[]) {
        const saved = s.params[k];
        if (!saved || typeof saved !== 'object') { delete s.params[k]; continue; }
        const conv = oldToRatios(k, saved);
        if (conv) s.params[k] = conv;
    }
    return s;
}

/** The painted faces and edges of the current solid. */
export function solidPaint(spec: SolidSpec, kind: SolidKind = spec.kind): SolidPaint {
    const p = spec.paint?.[kind];
    return { faces: { ...(p?.faces ?? {}) }, edges: { ...(p?.edges ?? {}) } };
}

/**
 * A shape slider. Solids have no absolute size (that is set by resizing the drawing in the note), only proportions:
 * `ratio` – a multiple / share of the solid's base dimension, `count` – a whole number (sides).
 */
export interface ParamDef { key: string; label: string; min: number; max: number; step: number; def: number; unit: 'ratio' | 'count' }

const ratio = (key: string, label: string, min: number, max: number, def: number, step = 0.05): ParamDef => ({ key, label, min, max, step, def, unit: 'ratio' });
const sides = (def: number): ParamDef => ({ key: 'n', label: 'Number of sides', min: 3, max: 8, step: 1, def, unit: 'count' });

export const SOLIDS: { kind: SolidKind; name: string; params: ParamDef[] }[] = [
    { kind: 'cube', name: 'Cube', params: [] },
    { kind: 'box', name: 'Cuboid', params: [ratio('depth', 'Depth (× length)', 0.1, 3, 0.625), ratio('height', 'Height (× length)', 0.1, 3, 0.5)] },
    { kind: 'cylinder', name: 'Cylinder', params: [ratio('height', 'Height (× diameter)', 0.1, 5, 1.35)] },
    { kind: 'tube', name: 'Tube', params: [ratio('height', 'Height (× diameter)', 0.1, 5, 1), ratio('wall', 'Wall thickness (share of the radius)', 0.05, 0.9, 0.35, 0.01)] },
    { kind: 'cone', name: 'Cone', params: [ratio('height', 'Height (× diameter)', 0.1, 5, 1.15)] },
    { kind: 'frustum', name: 'Truncated cone', params: [ratio('top', 'Top radius (× bottom radius)', 0.05, 2, 0.5), ratio('height', 'Height (× bottom diameter)', 0.1, 5, 0.75)] },
    { kind: 'sphere', name: 'Sphere', params: [] },
    { kind: 'hemisphere', name: 'Hemisphere', params: [] },
    { kind: 'torus', name: 'Torus (ring)', params: [ratio('hole', 'Hole size (share of the width)', 0.05, 0.9, 0.48, 0.01)] },
    { kind: 'prism', name: 'Prism', params: [sides(6), ratio('height', 'Height (× side)', 0.2, 8, 2.35)] },
    { kind: 'pyramid', name: 'Pyramid', params: [sides(4), ratio('height', 'Height (× side)', 0.2, 5, 1.15)] },
    { kind: 'tetrahedron', name: 'Tetrahedron', params: [] },
    { kind: 'wedge', name: 'Wedge', params: [ratio('depth', 'Depth (× length)', 0.1, 3, 0.625), ratio('height', 'Height (× length)', 0.1, 3, 0.55)] },
];

export const solidDef = (k: SolidKind) => SOLIDS.find(s => s.kind === k) ?? SOLIDS[0];

/** Keys of the absolute dimensions (mm) used before solids had only proportions. */
const OLD_KEYS = ['a', 'b', 'c', 'r', 'h', 'R'];
/** Defaults of those old dimensions (a missing one in an old spec). */
const OLD_DEFAULTS: Partial<Record<SolidKind, Record<string, number>>> = {
    box: { a: 80, b: 50, c: 40 }, cylinder: { r: 30, h: 80 }, tube: { R: 35, r: 22, h: 70 }, cone: { r: 35, h: 80 },
    frustum: { R: 40, r: 20, h: 60 }, torus: { R: 40, r: 14 }, prism: { a: 30, h: 70 }, pyramid: { a: 60, h: 70 }, wedge: { a: 80, b: 50, h: 45 },
};
const isNum = (v: unknown): v is number => typeof v === 'number' && isFinite(v) && v > 0;

/** The proportions of old absolute dimensions (a spec from a note made before proportions); null when they are not old. */
export function oldToRatios(kind: SolidKind, saved: Record<string, number>): Record<string, number> | null {
    if (!OLD_KEYS.some(k => k in saved)) return null;
    const d = OLD_DEFAULTS[kind] ?? {};
    const v = (k: string) => isNum(saved[k]) ? saved[k] : (d[k] ?? 1);
    const out: Record<string, number> = {};
    if (isNum(saved.n)) out.n = saved.n;
    switch (kind) {
        case 'box': out.depth = v('b') / v('a'); out.height = v('c') / v('a'); break;
        case 'wedge': out.depth = v('b') / v('a'); out.height = v('h') / v('a'); break;
        case 'cylinder': case 'cone': out.height = v('h') / (2 * v('r')); break;
        case 'tube': out.height = v('h') / (2 * v('R')); out.wall = (v('R') - Math.min(v('r'), v('R') - 1)) / v('R'); break;
        case 'frustum': out.top = v('r') / v('R'); out.height = v('h') / (2 * v('R')); break;
        case 'torus': { const R = v('R'), r = Math.min(v('r'), R - 1); out.hole = (R - r) / (R + r); break; }
        case 'prism': case 'pyramid': out.height = v('h') / v('a'); break;
        default: break;
    }
    return out;
}

/** The proportions of a solid: saved values (old absolute dimensions converted) within limits, the defaults for the rest. */
export function solidParams(spec: SolidSpec, kind: SolidKind = spec.kind): Record<string, number> {
    const def = solidDef(kind), raw = spec.params?.[kind] ?? {};
    const saved = oldToRatios(kind, raw) ?? raw;
    const out: Record<string, number> = {};
    for (const p of def.params) {
        const v = saved[p.key];
        out[p.key] = typeof v === 'number' && isFinite(v) ? Math.max(p.min, Math.min(p.max, v)) : p.def;
        if (p.unit === 'count') out[p.key] = Math.round(out[p.key]);
    }
    return out;
}

/**
 * The dimensions (model mm) the shapes are built from: the proportions applied to a fixed base size of each solid
 * (the drawing is scaled to its size in the note anyway).
 */
export function solidDims(spec: SolidSpec, kind: SolidKind = spec.kind): Record<string, number> {
    const p = solidParams(spec, kind);
    switch (kind) {
        case 'cube': return { a: 60 };
        case 'box': return { a: 80, b: 80 * p.depth, c: 80 * p.height };
        case 'cylinder': return { r: 30, h: 60 * p.height };
        case 'tube': return { R: 35, r: 35 * (1 - p.wall), h: 70 * p.height };
        case 'cone': return { r: 35, h: 70 * p.height };
        case 'frustum': return { R: 40, r: 40 * p.top, h: 80 * p.height };
        case 'sphere': return { r: 40 };
        case 'hemisphere': return { r: 45 };
        case 'torus': return { R: 27 * (1 + p.hole), r: 27 * (1 - p.hole) };
        case 'prism': return { n: p.n, a: 30, h: 30 * p.height };
        case 'pyramid': return { n: p.n, a: 60, h: 60 * p.height };
        case 'tetrahedron': return { a: 70 };
        case 'wedge': return { a: 80, b: 80 * p.depth, h: 80 * p.height };
    }
}

export function newSolidSpec(): SolidSpec {
    return {
        kind: 'cylinder', params: {}, projection: 'iso', yaw: 30, pitch: 20, hidden: 'dashed', axes: true,
        look: { line: LINE_BLACK, shaded: false, color: SHADE_GREY }, paint: {},
    };
}
