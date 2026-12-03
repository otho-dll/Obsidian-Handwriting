import { Notice } from 'obsidian';
import { defineMixin } from './mixin';
import { Stroke } from '../types';
import { newId } from '../utils';
import { PlotModal, type PlotInsertOptions } from '../math/plotModal';
import type { Plot2D } from '../math/plot';
import { plotInk, type InkItem } from '../math/plotInk';
import { resample } from '../circuit/resample';
import { markDrawing, placeLike, strokesBox, type DrawingPlace } from './drawingSource';

/** Distance between points of an inserted stroke (page units) – the eraser cuts strokes point by point. */
const RESAMPLE_STEP = 3;
/** Thinnest line of an ink plot (page units). */
const MIN_WIDTH = 0.4;

const itemsBox = (items: InkItem[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of items) for (const [x, y] of it.pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1 };
};

/**
 * Function plots: "Insert function plot" puts a 2D plot in as ink (pen strokes, one group – erase, recolor, "Edit
 * plot…" like a circuit) or as an image; 3D plots are always images. The choice and the ink colors are remembered.
 */
export const plotInsertMixin = defineMixin({
    /** Dialog options for a new plot: the last choice, colors that suit this note. */
    plotOptions(): PlotInsertOptions {
        const plugin = this.plugin, dark = this.isDarkNote();
        const last = plugin.plotLook;
        return {
            asInk: plugin.settings.plotAsInk,
            canChoose: true,
            axisColor: this.noteInk(last?.axisColor ?? '#222222'),
            gridColor: last?.gridColor && last.dark === dark ? last.gridColor : (dark ? '#4b5563' : '#d4d4d4'),
            paper: this.effectiveStyle(this.pageIndexAtViewCenter()).paper,
        };
    },

    /** Remembers the dialog's choice for the next plot. */
    rememberPlotLook(o: PlotInsertOptions) {
        const plugin = this.plugin;
        plugin.plotLook = { axisColor: o.axisColor, gridColor: o.gridColor, dark: this.isDarkNote() };
        if (plugin.settings.plotAsInk !== o.asInk) { plugin.settings.plotAsInk = o.asInk; void plugin.saveSettings(); }
    },

    insertPlot() {
        if (!this.canEdit()) return;
        const pageIndex = this.pageIndexAtViewCenter();
        const modal: PlotModal = new PlotModal(this.app, null, async (spec, png, asInk) => {
            this.rememberPlotLook(modal.look);
            if (asInk && spec.kind === '2d') { this.placePlot(spec, pageIndex); return; }
            if (!png) return;
            const img = await this.addImageBlob(png, pageIndex, 0);
            if (!img) return;
            img.plot = spec;
            this.requestSave();
            this.activateLassoForInsert();
            this.selection = { page: pageIndex, strokes: [], images: [img] };
            this.updateSelectionUI();
            this.redrawPage(pageIndex);
        }, this.plotOptions());
        modal.open();
    },

    /** Pen strokes of a plot, placed by `at` (plot pixels → page units), in group `g`. */
    plotStrokes(spec: Plot2D, at: DrawingPlace, g: string): Stroke[] {
        const map = ([x, y]: [number, number]): [number, number] => [at.ax + (x - at.ox) * at.k, at.ay + (y - at.oy) * at.k];
        const strokes: Stroke[] = [];
        for (const it of plotInk(spec).items) {
            if (it.fill) {
                // data points and arrow heads: small filled shapes
                strokes.push({ points: it.pts.map(p => { const [x, y] = map(p); return this.mkPoint(x, y); }), color: it.color, width: MIN_WIDTH, isHighlighter: false, poly: true, closed: true, fill: true, fillColor: it.color, noLine: true, g });
                continue;
            }
            const pts = resample(it.pts.map(map), RESAMPLE_STEP);
            if (pts.length < 2) continue;
            const width = Math.max(MIN_WIDTH, Math.round(it.width * at.k * 100) / 100);
            strokes.push({ points: pts.map(([x, y]) => this.mkPoint(x, y)), color: it.color, width, isHighlighter: false, g });
        }
        return strokes;
    },

    /** Puts an ink plot in the middle of the view (like an image: at most 60% of the page), selects it – one undo step. */
    placePlot(spec: Plot2D, pageIndex: number) {
        const page = this.noteData.pages[pageIndex];
        if (!page) return;
        const { w, h } = plotInk(spec);
        const PW = this.pageW(pageIndex), PH = Math.min(this.pageH(pageIndex), 1131);
        const k = Math.min(1, (PW * 0.6) / w, (PH * 0.6) / h);
        const c = this.getVisibleCenter(pageIndex);
        const left = Math.max(0, Math.min(PW - w * k, c.x - w * k / 2));
        const top = Math.max(0, Math.min(this.pageH(pageIndex) - h * k, c.y - h * k / 2));
        const strokes = this.plotStrokes(spec, { ox: 0, oy: 0, k, ax: left, ay: top }, newId());
        if (!strokes.length) { new Notice('The plot has nothing to draw.'); return; }
        markDrawing(strokes, { type: 'plot', spec, ink: spec.axisColor ?? '#222222', width: spec.lineWidth ?? 2.2, id: newId(), n: 0, pts: 0 });
        page.strokes.push(...strokes);
        this.pushHistoryAction({ type: 'paste', page: pageIndex, strokes, images: [] });
        this.requestSave();
        this.activateLassoForInsert();
        this.selection = { page: pageIndex, strokes: [...strokes], images: [] };
        this.updateSelectionUI();
        this.redrawPage(pageIndex);
    },

    /** "Edit plot…" of an ink plot: the dialog with the plot as it was; the new one keeps its place and size. */
    editSelectedPlot() {
        const sel = this.selection, found = this.selectionSource();
        if (!sel || !found || found.src.type !== 'plot' || !this.canEdit()) return;
        const oldSpec = found.src.spec, pageIndex = sel.page, old = found.strokes;
        let oldBox: ReturnType<typeof itemsBox>;
        try { oldBox = itemsBox(plotInk(oldSpec).items); } catch { new Notice('This plot cannot be edited (its data is damaged).'); return; }
        const g = old.find(s => s.g)?.g ?? newId();
        const opts: PlotInsertOptions = {
            asInk: true, canChoose: false,
            axisColor: oldSpec.axisColor ?? this.noteInk('#222222'), gridColor: oldSpec.gridColor ?? '#d4d4d4',
            paper: this.effectiveStyle(pageIndex).paper,
        };
        new PlotModal(this.app, oldSpec, (spec) => {
            if (spec.kind !== '2d') return;
            const place = placeLike(oldBox, strokesBox(old));
            const fresh = this.plotStrokes(spec, place, g);
            if (!fresh.length) return;
            markDrawing(fresh, { type: 'plot', spec, ink: spec.axisColor ?? '#222222', width: spec.lineWidth ?? 2.2, id: newId(), n: 0, pts: 0 });
            this.replaceDrawing(pageIndex, old, fresh);
        }, opts).open();
    },
});
export type PlotInsertMethods = typeof plotInsertMixin;
