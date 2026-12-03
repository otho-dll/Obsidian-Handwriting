/**
 * A 2D function plot as ink: the plot is drawn by the same code as the image (render2D), but into a recording
 * "canvas" that keeps every line, filled shape and text as polylines. Text is written with the single-stroke font of
 * the circuits. No DOM here – testable in Node.
 */
import { Plot2D, plotSize, render2D } from './plot';
import { layoutText, type Polyline, type Pt } from '../circuit/font';

/** One drawn item, in plot pixels (the plot is W × H, see plotSize). */
export interface InkItem {
    pts: Polyline;
    color: string;
    width: number;
    /** A filled closed shape (data points, arrow heads); the points do not repeat the first one. */
    fill?: boolean;
}

interface Box { x0: number; y0: number; x1: number; y1: number }
interface State { strokeStyle: string; fillStyle: string; lineWidth: number; font: string; textAlign: string; textBaseline: string; clip: Box | null }

/** Font size in px from a canvas font string ("italic 13px sans-serif" → 13). */
const fontPx = (font: string) => { const m = /(\d+(?:\.\d+)?)px/.exec(font); return m ? parseFloat(m[1]) : 10; };
/** Cap height of the single-stroke font for a canvas font size. */
const capOf = (px: number) => px * 0.72;

/** Cuts a polyline to a box (pieces inside it). */
function clipPolyline(pl: Polyline, b: Box): Polyline[] {
    const out: Polyline[] = [];
    let cur: Polyline = [];
    const inside = ([x, y]: Pt) => x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1;
    // Liang–Barsky: the part of segment p → q inside the box, as fractions t0..t1
    const seg = (p: Pt, q: Pt): [number, number] | null => {
        let t0 = 0, t1 = 1;
        const dx = q[0] - p[0], dy = q[1] - p[1];
        const edges: [number, number][] = [[-dx, p[0] - b.x0], [dx, b.x1 - p[0]], [-dy, p[1] - b.y0], [dy, b.y1 - p[1]]];
        for (const [pp, qq] of edges) {
            if (pp === 0) { if (qq < 0) return null; continue; }
            const r = qq / pp;
            if (pp < 0) { if (r > t1) return null; if (r > t0) t0 = r; }
            else { if (r < t0) return null; if (r < t1) t1 = r; }
        }
        return [t0, t1];
    };
    const at = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    if (pl.length === 1) return inside(pl[0]) ? [pl] : [];
    for (let i = 0; i + 1 < pl.length; i++) {
        const p = pl[i], q = pl[i + 1];
        const r = seg(p, q);
        if (!r) { if (cur.length > 1) out.push(cur); cur = []; continue; }
        const a = at(p, q, r[0]), c = at(p, q, r[1]);
        if (cur.length === 0) cur.push(a);
        cur.push(c);
        if (r[1] < 1) { if (cur.length > 1) out.push(cur); cur = []; }
    }
    if (cur.length > 1) out.push(cur);
    return out;
}

/** The part of CanvasRenderingContext2D render2D uses, recording what is drawn. */
class InkRecorder {
    items: InkItem[] = [];
    strokeStyle = '#000000';
    fillStyle = '#000000';
    lineWidth = 1;
    font = '10px sans-serif';
    textAlign = 'start';
    textBaseline = 'alphabetic';
    lineJoin = 'miter';
    lineCap = 'butt';
    private path: Polyline[] = [];
    private cur: Polyline | null = null;
    private clipBox: Box | null = null;
    private stack: State[] = [];

    beginPath() { this.path = []; this.cur = null; }
    moveTo(x: number, y: number) { this.cur = [[x, y]]; this.path.push(this.cur); }
    lineTo(x: number, y: number) { if (!this.cur) this.moveTo(x, y); else this.cur.push([x, y]); }
    closePath() { if (this.cur && this.cur.length > 1) { const f = this.cur[0]; this.cur.push([f[0], f[1]]); this.cur = [[f[0], f[1]]]; this.path.push(this.cur); } }
    rect(x: number, y: number, w: number, h: number) { this.moveTo(x, y); this.lineTo(x + w, y); this.lineTo(x + w, y + h); this.lineTo(x, y + h); this.closePath(); }
    arc(cx: number, cy: number, r: number, a0: number, a1: number) {
        const n = Math.max(12, Math.ceil(Math.abs(a1 - a0) * r / 1.5));
        for (let i = 0; i <= n; i++) {
            const a = a0 + (a1 - a0) * i / n, x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
            if (i === 0 && !this.cur) this.moveTo(x, y); else this.lineTo(x, y);
        }
    }
    stroke() {
        for (const sub of this.path) {
            if (sub.length < 2) continue;
            const pieces = this.clipBox ? clipPolyline(sub, this.clipBox) : [sub];
            for (const pts of pieces) this.items.push({ pts, color: this.strokeStyle, width: this.lineWidth });
        }
    }
    fill() {
        for (const sub of this.path) {
            // a closed path repeats its first point at the end
            const pts = sub.length > 2 && sub[0][0] === sub[sub.length - 1][0] && sub[0][1] === sub[sub.length - 1][1] ? sub.slice(0, -1) : sub;
            if (pts.length < 3) continue;
            if (this.clipBox) {
                const cx = pts.reduce((t, p) => t + p[0], 0) / pts.length, cy = pts.reduce((t, p) => t + p[1], 0) / pts.length;
                const b = this.clipBox;
                if (cx < b.x0 || cx > b.x1 || cy < b.y0 || cy > b.y1) continue;
            }
            this.items.push({ pts, color: this.fillStyle, width: 0, fill: true });
        }
    }
    strokeRect(x: number, y: number, w: number, h: number) {
        const keep = this.path, keepCur = this.cur;
        this.beginPath(); this.rect(x, y, w, h); this.stroke();
        this.path = keep; this.cur = keepCur;
    }
    /** Backgrounds (the white plot, legend boxes) are not ink. */
    fillRect() { /* nothing */ }
    clearRect() { /* nothing */ }
    setTransform() { /* nothing */ }
    setLineDash() { /* nothing */ }
    clip() {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const sub of this.path) for (const [x, y] of sub) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
        if (isFinite(x0)) this.clipBox = { x0, y0, x1, y1 };
    }
    save() { this.stack.push({ strokeStyle: this.strokeStyle, fillStyle: this.fillStyle, lineWidth: this.lineWidth, font: this.font, textAlign: this.textAlign, textBaseline: this.textBaseline, clip: this.clipBox }); }
    restore() {
        const s = this.stack.pop();
        if (!s) return;
        this.strokeStyle = s.strokeStyle; this.fillStyle = s.fillStyle; this.lineWidth = s.lineWidth;
        this.font = s.font; this.textAlign = s.textAlign; this.textBaseline = s.textBaseline; this.clipBox = s.clip;
    }
    measureText(text: string) { return { width: layoutText(text, capOf(fontPx(this.font))).width }; }
    fillText(text: string, x: number, y: number) {
        const px = fontPx(this.font), cap = capOf(px);
        const { lines, width } = layoutText(text, cap);
        const left = this.textAlign === 'center' ? x - width / 2 : this.textAlign === 'right' || this.textAlign === 'end' ? x - width : x;
        // where the baseline goes for the canvas text baselines render2D uses
        const base = this.textBaseline === 'top' ? y + px * 0.85 : this.textBaseline === 'middle' ? y + cap / 2 : this.textBaseline === 'bottom' ? y - px * 0.2 : y;
        const w = Math.max(0.8, px / 11);
        for (const pl of lines) if (pl.length > 1) this.items.push({ pts: pl.map(([gx, gy]) => [left + gx, base + gy] as Pt), color: this.fillStyle, width: w });
    }
}

/** The plot as ink items (plot pixels; the plot is `plotSize(spec)` big). */
export function plotInk(spec: Plot2D): { items: InkItem[]; w: number; h: number } {
    const [W, H] = plotSize(spec);
    const rec = new InkRecorder();
    render2D(rec as unknown as CanvasRenderingContext2D, spec, W, H, true);
    return { items: rec.items, w: W, h: H };
}
