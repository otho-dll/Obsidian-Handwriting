import { defineMixin } from './mixin';
import { Notice } from 'obsidian';
import { LIGHT_FILL_ALPHA } from '../constants';
import { floodFill, dilate, traceOuter, polygonArea } from '../fillRegion';
import { Point, Stroke, AttrChange, Bounds } from '../types';

/** Gap tolerance of the bucket (page units): small / medium / large. Gaps up to about twice as wide get closed. */
export const FILL_GAPS = [1, 3, 6];
/** Pixel budget of the fill raster (one window). */
const MAX_PIXELS = 4_000_000;
/** Resolution of the fill raster (pixels per page unit) when the window is small enough. */
const MAX_SCALE = 3;

/** Pure fill made by the bucket: a filled closed polygon without an outline. */
const isBucketFill = (s: Stroke) => !!s.poly && !!s.closed && !!s.fill && !!s.noLine;

export const bucketFillMixin = defineMixin({
    /**
     * Bucket tool: fills the closed area around `pos`. When the area is exactly a closed shape (rectangle, ellipse,
     * triangle, closed polygon, earlier fill), that shape gets the fill; otherwise a new filled polygon without an outline
     * goes under the ink (above earlier fills).
     */
    bucketFillAt(pageIndex: number, pos: Point) {
        const page = this.noteData.pages[pageIndex];
        if (!page) return;
        const pw = this.pageW(pageIndex), ph = this.pageH(pageIndex);
        if (pos.x < 0 || pos.y < 0 || pos.x >= pw || pos.y >= ph) return;
        const gap = FILL_GAPS[this.fillGap] ?? FILL_GAPS[1];
        const color = this.fillColor;
        const alpha = this.fillLight ? LIGHT_FILL_ALPHA : undefined;

        // Lines that bound the area: ink and shape outlines (not the highlighter, not fills without an outline).
        const walls = page.strokes.filter(s => !s.isEraser && !s.isHighlighter && !(this.isFilledArea(s) && s.noLine));

        // The area is searched in a window around the tap; when it reaches the window's edge, the window grows.
        let half = 300;
        for (;;) {
            const win: Bounds = { x: Math.max(0, pos.x - half), y: Math.max(0, pos.y - half), w: 0, h: 0 };
            win.w = Math.min(pw, pos.x + half) - win.x;
            win.h = Math.min(ph, pos.y + half) - win.y;
            const full = win.x <= 0 && win.y <= 0 && win.x + win.w >= pw && win.y + win.h >= ph;
            const res = this.fillRaster(walls, win, gap, pos);
            if (!res) { new Notice('Tap inside an area, not on a line.'); return; }
            const { flood, k, w, h } = res;
            // Touching the page's edge = the area is open (the whole page around the drawing).
            const e = flood.edges;
            const atPage = (e.left && win.x <= 0) || (e.top && win.y <= 0) || (e.right && win.x + win.w >= pw) || (e.bottom && win.y + win.h >= ph);
            if (atPage) { new Notice('This area is not closed: the fill would spill over the page.'); return; }
            if ((e.left || e.top || e.right || e.bottom) && !full) { half *= 2.5; continue; }

            // The area grows back under the lines around it (they were thickened by the gap tolerance).
            const grown = dilate(flood.region, w, h, (gap + 1) * k);
            const corners = traceOuter(grown, w, h);
            if (corners.length < 3) return;
            let poly: Point[] = corners.map(c => this.mkPoint(win.x + c.x / k, win.y + c.y / k));
            poly = this.simplifyPoints([...poly, poly[0]], 0.6 / k).slice(0, -1);
            if (poly.length < 3 || polygonArea(poly) < 1) return;
            this.applyBucketFill(pageIndex, poly, pos, gap, color, alpha);
            return;
        }
    },

    /**
     * Draws the walls into a mask of the window and flood-fills it from `pos`. The lines are thickened by the gap
     * tolerance on each side, so small gaps in hand-drawn outlines are closed. null: the tap is on a line.
     */
    fillRaster(walls: Stroke[], win: Bounds, gap: number, pos: Point) {
        const k = Math.min(MAX_SCALE, Math.sqrt(MAX_PIXELS / Math.max(1, win.w * win.h)));
        const w = Math.max(1, Math.ceil(win.w * k)), h = Math.max(1, Math.ceil(win.h * k));
        const canvas = createEl('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.setTransform(k, 0, 0, k, -win.x * k, -win.y * k);
        const pad = gap + 2;
        for (const s of walls) {
            const bb = this.getStrokeBBox(s);
            if (bb.x1 + pad < win.x || bb.x0 - pad > win.x + win.w || bb.y1 + pad < win.y || bb.y0 - pad > win.y + win.h) continue;
            // A solid black copy, thickened by the gap on each side (dashes count as a solid line).
            const wall: Stroke = { ...s, color: '#000000', width: Math.max(0.5, s.width) + 2 * gap, alpha: undefined, dash: undefined, fill: false, noLine: false, arrow: false };
            this.drawSmoothStroke(ctx, wall);
        }
        const data = ctx.getImageData(0, 0, w, h).data;
        const mask = new Uint8Array(w * h);
        for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 64 ? 1 : 0;
        canvas.width = canvas.height = 1;   // free the bitmap
        const sx = Math.floor((pos.x - win.x) * k), sy = Math.floor((pos.y - win.y) * k);
        const flood = floodFill(mask, w, h, Math.min(w - 1, sx), Math.min(h - 1, sy));
        return flood ? { flood, k, w, h } : null;
    },

    /** Fills an existing closed shape matching the area, or adds the polygon as a new fill under the ink. */
    applyBucketFill(pageIndex: number, poly: Point[], pos: Point, gap: number, color: string, alpha: number | undefined) {
        const page = this.noteData.pages[pageIndex];
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const p of poly) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }

        // A closed shape around the tap with (almost) the same box as the area: the area is that shape.
        let best: Stroke | null = null, bestArea = Infinity;
        for (const s of page.strokes) {
            if (s.isHighlighter || s.isEraser || s.lock) continue;
            const closedShape = !!s.shape && s.shape !== 'line';
            if (!closedShape && !(s.poly && s.closed)) continue;
            const outline = closedShape ? this.shapeOutline(s) : s.points;
            if (outline.length < 3 || !this.pointInPolygon(pos.x, pos.y, outline)) continue;
            let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
            for (const p of outline) { a0 = Math.min(a0, p.x); b0 = Math.min(b0, p.y); a1 = Math.max(a1, p.x); b1 = Math.max(b1, p.y); }
            const tol = gap + s.width + 2;
            if (Math.abs(a0 - x0) > tol || Math.abs(b0 - y0) > tol || Math.abs(a1 - x1) > tol || Math.abs(b1 - y1) > tol) continue;
            const area = polygonArea(outline);
            if (area < bestArea) { best = s; bestArea = area; }
        }
        if (best) {
            const before = { fill: best.fill, fillColor: best.fillColor, fillAlpha: best.fillAlpha };
            const after = { fill: true, fillColor: color, fillAlpha: alpha };
            const change: AttrChange = { item: best, before, after };
            this.applyAttrChanges([change], 'after');
            this.pushHistoryAction({ type: 'attrs', page: pageIndex, changes: [change] });
        } else {
            const fill: Stroke = { points: poly, color, width: 1, isHighlighter: false, poly: true, closed: true, fill: true, fillColor: color, noLine: true };
            if (alpha !== undefined) fill.fillAlpha = alpha;
            // Under all ink, above the earlier fills at the bottom of the page.
            let at = 0;
            while (at < page.strokes.length && isBucketFill(page.strokes[at])) at++;
            const before = { strokes: [...page.strokes], images: [...(page.images ?? [])] };
            page.strokes.splice(at, 0, fill);
            this.pushHistoryAction({ type: 'order', page: pageIndex, before, after: { strokes: [...page.strokes], images: [...(page.images ?? [])] } });
        }
        this.redrawPage(pageIndex);
        this.markThumbDirty(pageIndex);
        this.requestSave();
    },
});
export type BucketFillMethods = typeof bucketFillMixin;
