import type { Polyline } from '../circuit/font';
import type { SolidGeom } from './shapes';
import type { Projector } from './projection';
import type { V3 } from './types';

/**
 * Shading of a solid from its depth buffer (no DOM – testable in Node): filled areas – the whole solid in a few clear
 * tones of its color (lighter where the light falls), single faces in their own color. Everything comes out as closed
 * polygons, so the note stores them as ordinary filled strokes.
 */

/** What the depth buffer knows: for every pixel the nearest triangle, and the triangles on the screen. */
export interface PixelGrid {
    res: number;
    /** Screen point of the left / top edge of the grid and pixels per screen unit. */
    x0: number; y0: number; s: number;
    /** Triangle at each pixel (-1 = empty). */
    idx: Int32Array;
    /** The triangles on the screen (x, y), in the order of `SolidGeom.tris`. */
    scr: Float64Array;
}

export interface ShadeStyle {
    /** Color of the whole solid (null = only the faces with their own color are filled). */
    fill: string | null;
    /** Light and dark tones of the fill (otherwise one flat color per face). */
    shaded: boolean;
    /** Own colors of single faces (by face number). */
    faces: Record<number, string>;
}

export interface FillArea { color: string; ring: Polyline }
export interface Shading { fills: FillArea[] }

const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Number of tones of a shaded fill: clear sections, as in textbook drawings. */
const BANDS = 4;
/** Brightness of each tone (darkest … lightest), as a factor of the color; above 1 = towards white. */
const TONE = [0.6, 0.76, 0.9, 1.08];

/** Screen axes of the view as world directions: right, up (on the screen) and into the screen. */
function viewAxes(proj: Projector, c: V3, size: number): { right: V3; up: V3; fwd: V3 } {
    // Jacobian of (x, y, depth) at the center, by small steps along the world axes – also right for oblique views
    const e = size * 1e-3, p0 = proj.project(c);
    const J: number[][] = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    for (let k = 0; k < 3; k++) {
        const q: V3 = [c[0], c[1], c[2]];
        q[k] += e;
        const p = proj.project(q);
        J[0][k] = (p.x - p0.x) / e; J[1][k] = (p.y - p0.y) / e; J[2][k] = (p.depth - p0.depth) / e;
    }
    const det = J[0][0] * (J[1][1] * J[2][2] - J[1][2] * J[2][1]) - J[0][1] * (J[1][0] * J[2][2] - J[1][2] * J[2][0]) + J[0][2] * (J[1][0] * J[2][1] - J[1][1] * J[2][0]);
    const solve = (b: V3): V3 => {
        // Cramer's rule: the world step that moves the screen point by b
        const col = (k: number) => J.map((row, i) => row.map((v, j) => j === k ? b[i] : v));
        const d3 = (M: number[][]) => M[0][0] * (M[1][1] * M[2][2] - M[1][2] * M[2][1]) - M[0][1] * (M[1][0] * M[2][2] - M[1][2] * M[2][0]) + M[0][2] * (M[1][0] * M[2][1] - M[1][1] * M[2][0]);
        return norm([d3(col(0)) / det, d3(col(1)) / det, d3(col(2)) / det]);
    };
    return { right: solve([1, 0, 0]), up: solve([0, -1, 0]), fwd: norm(proj.viewDir(c)) };
}

/** Brightness 0 (dark) … 1 (lit) of every pixel of the grid; NaN where there is no solid. */
export function brightness(g: SolidGeom, proj: Projector, grid: PixelGrid, size: number): Float32Array {
    const { res, x0, y0, s, idx, scr } = grid;
    // the center of the solid, for the screen axes
    let cx = 0, cy = 0, cz = 0, n = 0;
    for (const t of g.tris) for (const p of t) { cx += p[0]; cy += p[1]; cz += p[2]; n++; }
    const ax = viewAxes(proj, [cx / n, cy / n, cz / n], size);
    // light from the upper left, a little from the front
    const L = norm([
        -0.5 * ax.right[0] + 0.62 * ax.up[0] - 0.6 * ax.fwd[0],
        -0.5 * ax.right[1] + 0.62 * ax.up[1] - 0.6 * ax.fwd[1],
        -0.5 * ax.right[2] + 0.62 * ax.up[2] - 0.6 * ax.fwd[2],
    ]);
    const out = new Float32Array(res * res).fill(NaN);
    for (let py = 0; py < res; py++) for (let px = 0; px < res; px++) {
        const i = py * res + px, k = idx[i];
        if (k < 0) continue;
        // barycentric coordinates of the pixel center in the triangle on the screen
        const X = x0 + (px + 0.5) / s, Y = y0 + (py + 0.5) / s, o = 6 * k;
        const ax_ = scr[o], ay = scr[o + 1], bx = scr[o + 2], by = scr[o + 3], qx = scr[o + 4], qy = scr[o + 5];
        const den = (by - qy) * (ax_ - qx) + (qx - bx) * (ay - qy);
        let w0 = 1 / 3, w1 = 1 / 3;
        if (Math.abs(den) > 1e-12) {
            w0 = ((by - qy) * (X - qx) + (qx - bx) * (Y - qy)) / den;
            w1 = ((qy - ay) * (X - qx) + (ax_ - qx) * (Y - qy)) / den;
        }
        w0 = Math.max(0, Math.min(1, w0)); w1 = Math.max(0, Math.min(1 - w0, w1));
        const w2 = 1 - w0 - w1, N = g.triN[k];
        let nv: V3 = norm([
            N[0][0] * w0 + N[1][0] * w1 + N[2][0] * w2,
            N[0][1] * w0 + N[1][1] * w1 + N[2][1] * w2,
            N[0][2] * w0 + N[1][2] * w1 + N[2][2] * w2,
        ]);
        // the side we look at (the inside of a tube, the bottom seen from below)
        const t = g.tris[k];
        const c: V3 = [(t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3];
        if (dot(nv, proj.viewDir(c)) > 0) nv = [-nv[0], -nv[1], -nv[2]];
        // "wrapped" light: the side turned away is not all one flat black
        out[i] = Math.max(0, Math.min(1, (dot(nv, L) + 0.35) / 1.35));
    }
    return out;
}

// ---------------------------------------------------------------- filled areas
/** `#rrggbb` → [r, g, b]. */
function rgb(c: string): [number, number, number] {
    const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
    const v = m ? parseInt(m[1], 16) : 0x888888;
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
const hex = (r: number, g: number, b: number) => '#' + [r, g, b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/** Tone `band` (0 = darkest … BANDS-1 = lightest) of a color: towards black in the shade, towards white in the light. */
export function tone(color: string, band: number): string {
    const [r, g, b] = rgb(color);
    const k = TONE[Math.max(0, Math.min(BANDS - 1, band))];
    if (k <= 1) return hex(r * k, g * k, b * k);
    const w = (k - 1) * 2.5;                     // the lightest tone: a little towards white
    return hex(r + (255 - r) * w, g + (255 - g) * w, b + (255 - b) * w);
}

/**
 * Outlines of the pixels with label `lab` (along the pixel edges, so neighboring areas meet without gaps).
 * Outer outlines run one way round and holes the other way.
 */
function traceLabel(lab: Int32Array, G: number, want: number): [number, number][][] {
    const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < G && y < G && lab[y * G + x] === want;
    // directed edges with the area on the right, keyed by their start corner
    const next = new Map<number, number[]>();
    const key = (x: number, y: number) => y * (G + 1) + x;
    const add = (ax: number, ay: number, bx: number, by: number) => {
        const k = key(ax, ay);
        (next.get(k) ?? next.set(k, []).get(k)!).push(key(bx, by));
    };
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        if (!inside(x, y)) continue;
        if (!inside(x, y - 1)) add(x, y, x + 1, y);           // top, left to right
        if (!inside(x + 1, y)) add(x + 1, y, x + 1, y + 1);   // right, downwards
        if (!inside(x, y + 1)) add(x + 1, y + 1, x, y + 1);   // bottom, right to left
        if (!inside(x - 1, y)) add(x, y + 1, x, y);           // left, upwards
    }
    const loops: [number, number][][] = [];
    const pt = (k: number): [number, number] => [k % (G + 1), Math.floor(k / (G + 1))];
    for (const [start, outs] of next) {
        while (outs.length) {
            const loop: [number, number][] = [pt(start)];
            let prev = start, cur = outs.pop()!;
            for (let guard = 0; cur !== start && guard < 4 * G * G; guard++) {
                loop.push(pt(cur));
                const cand = next.get(cur);
                if (!cand || cand.length === 0) break;
                let pick = 0;
                if (cand.length > 1) {
                    // two areas touching at a corner: keep turning the same way, so every loop stays simple
                    const [px, py] = pt(prev), [cx, cy] = pt(cur);
                    const dx = cx - px, dy = cy - py;
                    pick = cand.findIndex(n => { const [nx, ny] = pt(n); return (nx - cx) * dy - (ny - cy) * dx < 0; });
                    if (pick < 0) pick = 0;
                }
                prev = cur;
                cur = cand.splice(pick, 1)[0];
            }
            if (loop.length >= 4) loops.push(loop);
        }
    }
    return loops;
}

/** Douglas-Peucker on a closed loop (the staircase of pixel edges becomes straight and slanted lines). */
function simplifyLoop(loop: [number, number][], tol: number): [number, number][] {
    if (loop.length < 8) return loop;
    // split at the point farthest from the first one, simplify both halves
    let far = 0, best = -1;
    for (let i = 0; i < loop.length; i++) { const d = Math.hypot(loop[i][0] - loop[0][0], loop[i][1] - loop[0][1]); if (d > best) { best = d; far = i; } }
    const dp = (pts: [number, number][]): [number, number][] => {
        if (pts.length < 3) return pts;
        const [a, b] = [pts[0], pts[pts.length - 1]];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        let idx = 0, dmax = 0;
        for (let i = 1; i < pts.length - 1; i++) {
            const p = pts[i];
            const d = L < 1e-9 ? Math.hypot(p[0] - a[0], p[1] - a[1]) : Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / L;
            if (d > dmax) { dmax = d; idx = i; }
        }
        if (dmax <= tol) return [a, b];
        const l = dp(pts.slice(0, idx + 1)), r = dp(pts.slice(idx));
        return [...l.slice(0, -1), ...r];
    };
    const A = dp(loop.slice(0, far + 1)), B = dp([...loop.slice(far), loop[0]]);
    return [...A.slice(0, -1), ...B.slice(0, -1)];
}

const area = (l: [number, number][]) => { let a = 0; for (let i = 0; i < l.length; i++) { const p = l[i], q = l[(i + 1) % l.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
function inPoly(x: number, y: number, l: [number, number][]) {
    let c = false;
    for (let i = 0, j = l.length - 1; i < l.length; j = i++) {
        const [xi, yi] = l[i], [xj, yj] = l[j];
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
}

/**
 * One closed polygon per outer outline: its holes are joined to it by a cut there and back, so the polygon (filled
 * nonzero or even-odd) leaves the holes empty – a note stroke has a single outline.
 */
function withHoles(loops: [number, number][][]): [number, number][][] {
    // y grows downwards: an outline with the area on the right has a positive area here
    const outer = loops.filter(l => area(l) > 0), holes = loops.filter(l => area(l) < 0);
    const rings = outer.map(l => [...l]);
    for (const h of holes) {
        const host = outer.findIndex(o => inPoly(h[0][0] + 0.5, h[0][1] + 0.5, o) || inPoly(h[0][0], h[0][1], o));
        if (host < 0) continue;
        const r = rings[host];
        // the closest pair of points (hole, outline)
        let bi = 0, bj = 0, bd = Infinity;
        for (let i = 0; i < h.length; i++) for (let j = 0; j < r.length; j++) {
            const d = (h[i][0] - r[j][0]) ** 2 + (h[i][1] - r[j][1]) ** 2;
            if (d < bd) { bd = d; bi = i; bj = j; }
        }
        const hole = [...h.slice(bi), ...h.slice(0, bi), h[bi]];
        rings[host] = [...r.slice(0, bj + 1), ...hole, ...r.slice(bj)];
    }
    return rings;
}

/**
 * Chaikin corner cutting on a closed loop, only where both sides of a corner are short: the steps of the pixel grid
 * become smooth curves, while the real corners of flat faces (long straight sides) stay sharp.
 */
function smoothLoop(l: [number, number][], passes: number, maxSide = 6): [number, number][] {
    let cur = l;
    for (let p = 0; p < passes && cur.length >= 3; p++) {
        const n = cur.length, out: [number, number][] = [];
        for (let i = 0; i < n; i++) {
            const a = cur[(i - 1 + n) % n], b = cur[i], c = cur[(i + 1) % n];
            const ab = Math.hypot(b[0] - a[0], b[1] - a[1]), bc = Math.hypot(c[0] - b[0], c[1] - b[1]);
            if (ab > maxSide || bc > maxSide) { out.push(b); continue; }
            out.push([b[0] * 0.75 + a[0] * 0.25, b[1] * 0.75 + a[1] * 0.25], [b[0] * 0.75 + c[0] * 0.25, b[1] * 0.75 + c[1] * 0.25]);
        }
        cur = out;
    }
    return cur;
}

/**
 * Filled areas: every visible face with a color. Shaded: in layers – the whole area in its lightest tone, then the
 * darker parts on top of it, each layer inside the one before – so smoothed outlines never leave gaps between tones.
 */
function fillAreas(g: SolidGeom, grid: PixelGrid, light: Float32Array, style: ShadeStyle): FillArea[] {
    const { res, x0, y0, s, idx } = grid;
    // a coarser grid for the outlines (fewer points; the outlines are smoothed anyway)
    const G = Math.min(res, 400), k = res / G;
    const bases: string[] = [];
    const baseIdx = new Map<string, number>();
    const lab = new Int32Array(G * G).fill(-1);
    const band = new Int8Array(G * G);
    for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
        const px = Math.min(res - 1, Math.floor((x + 0.5) * k)), py = Math.min(res - 1, Math.floor((y + 0.5) * k));
        const t = idx[py * res + px];
        if (t < 0) continue;
        const base = style.faces[g.triFace[t]] ?? style.fill;
        if (!base) continue;
        let bi = baseIdx.get(base);
        if (bi === undefined) { bi = bases.length; bases.push(base); baseIdx.set(base, bi); }
        lab[y * G + x] = bi;
        band[y * G + x] = style.shaded ? Math.max(0, Math.min(BANDS - 1, Math.floor(light[py * res + px] * BANDS))) : BANDS - 1;
    }
    const out: FillArea[] = [];
    const toScreen = (p: [number, number]): [number, number] => [x0 + p[0] * k / s, y0 + p[1] * k / s];
    const layer = new Int32Array(G * G);
    for (let bi = 0; bi < bases.length; bi++) {
        for (let b = BANDS - 1; b >= 0; b--) {
            // pixels of this color at tone b or darker; no pixel exactly at tone b: the next, darker layer is the same
            let exact = false;
            for (let i = 0; i < G * G; i++) { const on = lab[i] === bi && band[i] <= b; layer[i] = on ? 1 : 0; exact ||= on && band[i] === b; }
            if (!exact) continue;
            const col = style.shaded ? tone(bases[bi], b) : bases[bi];
            const loops = traceLabel(layer, G, 1).map(l => smoothLoop(simplifyLoop(l, 0.9), 2)).filter(l => Math.abs(area(l)) >= 3);
            for (const ring of withHoles(loops)) out.push({ color: col, ring: ring.map(toScreen) });
            if (!style.shaded) break;
        }
    }
    return out;
}

/** Filled areas of a solid in one view. `size`: the solid's size. */
export function shadeSolid(g: SolidGeom, proj: Projector, grid: PixelGrid, style: ShadeStyle, size: number): Shading {
    if (!style.fill && Object.keys(style.faces).length === 0) return { fills: [] };
    return { fills: fillAreas(g, grid, brightness(g, proj, grid, size), style) };
}

/** Area of a polygon (for tests). */
export function polyArea(l: Polyline): number { return Math.abs(area(l)); }
