import { Notice } from 'obsidian';
import { defineMixin } from './mixin';
import { Stroke, StrokeSource } from '../types';
import { deepClone, newId } from '../utils';
import { dropDegenerate, resample } from '../circuit/resample';
import { renderSolid, solidBox, type SolidLines } from '../solid/render';
import { SolidModal, edgeColors, newSolidSession } from '../solid/solidModal';
import { normalizeSolidSpec, solidLook, solidPaint, type SolidSpec } from '../solid/types';
import type { Polyline } from '../circuit/font';
import { editableDrawing, markDrawing, placeLike, strokesBox, type DrawingPlace } from './drawingSource';

/** Distance between points of an inserted stroke (page units) – the eraser cuts strokes point by point. */
const RESAMPLE_STEP = 3;
/** Largest dimension of an inserted solid (page units; an A4 page is 800 wide) – resized in the note afterwards. */
const STANDARD = 240;

/** "Insert solid…": a 3D solid drawn as ordinary pen strokes – edges, dashed hidden edges, dash-dot center lines. */
export const solidInsertMixin = defineMixin({
    insertSolid() {
        if (!this.canEdit()) return;
        const plugin = this.plugin;
        if (!plugin.solidSession) plugin.solidSession = newSolidSession();
        normalizeSolidSpec(plugin.solidSession.spec);
        new SolidModal(this.app, plugin.solidSession, (lines, spec) => this.placeSolid(lines, spec), this.solidColorOptions()).open();
    },

    /** The Insert solid dialog's own colors ("+" adds one there, kept in the settings; the pen palette is separate). */
    solidColorOptions(): { colors: string[]; addColor: (c: string) => void } {
        const st = this.plugin.settings;
        return {
            colors: [...st.solidColors],
            addColor: (c: string) => {
                const col = c.toLowerCase();
                st.solidColors = [...st.solidColors.filter(x => x !== col), col].slice(-8);
                void this.plugin.saveSettings();
            },
        };
    },

    /**
     * The strokes of a solid drawing, from the back: hidden edges of a shaded solid (the fill covers them), fills,
     * center lines, hidden edges of an unshaded solid, visible edges. Lines in the solid's line color or their own.
     */
    solidStrokes(lines: SolidLines, spec: SolidSpec, at: DrawingPlace, penW: number, g: string): Stroke[] {
        const { shaded, line: ink } = solidLook(spec), edges = solidPaint(spec).edges;
        const map = ([x, y]: [number, number]) => this.mkPoint(at.ax + (x - at.ox) * at.k, at.ay + (y - at.oy) * at.k);
        const strokes: Stroke[] = [];
        const add = (pls: Polyline[], width: number, colors: string[] | string, dash?: Stroke['dash']) => {
            pls.forEach((pl, i) => {
                if (dropDegenerate([pl]).length === 0) return;
                const pts = resample(pl.map(([x, y]) => [at.ax + (x - at.ox) * at.k, at.ay + (y - at.oy) * at.k] as [number, number]), RESAMPLE_STEP);
                if (pts.length < 2) return;
                const s: Stroke = { points: pts.map(([x, y]) => this.mkPoint(x, y)), color: typeof colors === 'string' ? colors : colors[i] ?? ink, width, isHighlighter: false, g };
                if (dash) s.dash = dash;
                strokes.push(s);
            });
        };
        const hidden = () => add(lines.hidden, Math.max(0.8, penW * 0.8), edgeColors(lines.hiddenIds, edges, ink), spec.hidden === 'dashed' ? 'dashed' : undefined);
        if (shaded) hidden();
        for (const f of lines.fills) {
            if (f.ring.length < 3) continue;
            strokes.push({ points: f.ring.map(map), color: f.color, width: 1, isHighlighter: false, poly: true, closed: true, fill: true, fillColor: f.color, noLine: true, g });
        }
        add(lines.axes, Math.max(0.8, penW * 0.6), ink, 'dashdot');
        if (!shaded) hidden();
        add(lines.visible, penW, edgeColors(lines.visibleIds, edges, ink));
        return strokes;
    },

    /** Puts the drawing in the middle of the view at the standard size, as one group (one undo step), and selects it. */
    placeSolid(lines: SolidLines, spec: SolidSpec) {
        const pageIndex = this.pageIndexAtViewCenter();
        const page = this.noteData.pages[pageIndex];
        if (!page) return;
        const b = solidBox(lines);
        if (!isFinite(b.x0)) return;
        const pw = this.pageW(pageIndex), ph = this.pageH(pageIndex), margin = 20;
        const w0 = Math.max(1, b.x1 - b.x0), h0 = Math.max(1, b.y1 - b.y0);
        const k = Math.min(STANDARD / Math.max(w0, h0), (pw - 2 * margin) / w0, (ph - 2 * margin) / h0);
        const center = this.getVisibleCenter(pageIndex);
        const w = w0 * k, h = h0 * k;
        const left = Math.max(margin, Math.min(pw - margin - w, center.x - w / 2));
        const top = Math.max(margin, Math.min(ph - margin - h, center.y - h / 2));

        const penW = this.penSizes[this.sizeMem.pen] ?? 2;
        const ink = solidLook(spec).line;
        const strokes = this.solidStrokes(lines, spec, { ox: b.x0, oy: b.y0, k, ax: left, ay: top }, penW, newId());
        if (!strokes.length) return;
        markDrawing(strokes, { type: 'solid', spec, ink, width: penW, id: newId(), n: 0, pts: 0 });

        page.strokes.push(...strokes);
        this.pushHistoryAction({ type: 'paste', page: pageIndex, strokes, images: [] });
        this.requestSave();
        this.activateLassoForInsert();
        this.selection = { page: pageIndex, strokes: [...strokes], images: [] };
        this.updateSelectionUI();
        this.redrawPage(pageIndex);
    },

    /** The drawing (an inserted solid / circuit) the selection can edit: one drawing, nothing of it erased. */
    selectionSource(): { src: StrokeSource; strokes: Stroke[] } | null {
        const sel = this.selection;
        if (!sel || this.readOnly) return null;
        const page = this.noteData.pages[sel.page];
        return page ? editableDrawing(sel.strokes, page.strokes) : null;
    },

    /** Pen color and width of a drawing source (from a note they may be missing or damaged: the current pen then). */
    sourceLook(src: StrokeSource): { ink: string; width: number } {
        const ink = typeof src.ink === 'string' && /^#[0-9a-f]{3,8}$/i.test(src.ink) ? src.ink : this.penColor;
        const width = typeof src.width === 'number' && isFinite(src.width) && src.width > 0 ? Math.min(src.width, 40) : (this.penSizes[this.sizeMem.pen] ?? 2);
        return { ink, width };
    },

    /**
     * Swaps a drawing's strokes for new ones (one undo step): the new strokes take the place of the first old one in the
     * page's order and are selected. Other strokes (e.g. writing selected with it) stay as they are.
     */
    replaceDrawing(pageIndex: number, old: Stroke[], fresh: Stroke[]) {
        const page = this.noteData.pages[pageIndex];
        if (!page || !fresh.length) return;
        const before = [...page.strokes];
        const gone = new Set(old);
        const at = page.strokes.findIndex(s => gone.has(s));
        const rest = page.strokes.filter(s => !gone.has(s));
        const pos = at < 0 ? rest.length : page.strokes.slice(0, at).filter(s => !gone.has(s)).length;
        rest.splice(pos, 0, ...fresh);
        page.strokes = rest;
        this.pushHistoryAction({ type: 'replace', page: pageIndex, before, after: [...page.strokes] });
        this.requestSave();
        this.selection = { page: pageIndex, strokes: [...fresh], images: [] };
        this.updateSelectionUI();
        this.redrawPage(pageIndex);
    },

    /** "Edit solid…": the dialog with the solid as it was; the new drawing keeps the place and size on the page. */
    editSelectedSolid() {
        const sel = this.selection, found = this.selectionSource();
        if (!sel || !found || found.src.type !== 'solid' || !this.canEdit()) return;
        const { ink, width } = this.sourceLook(found.src);
        const pageIndex = sel.page, old = found.strokes;
        // a solid inserted before lines had their own color keeps the pen color it was drawn in
        const oldSpec = normalizeSolidSpec(deepClone(found.src.spec), ink);
        const session = { spec: normalizeSolidSpec(deepClone(oldSpec)) };
        try { renderSolid(session.spec, 64); } catch { new Notice('This solid cannot be edited (its data is damaged).'); return; }
        const g = old.find(s => s.g)?.g ?? newId();
        new SolidModal(this.app, session, (lines, spec) => {
            const place = placeLike(solidBox(renderSolid(oldSpec, 512)), strokesBox(old.filter(s => !s.fill)));
            const fresh = this.solidStrokes(lines, spec, place, width, g);
            if (!fresh.length) return;
            markDrawing(fresh, { type: 'solid', spec, ink: solidLook(spec).line, width, id: newId(), n: 0, pts: 0 });
            this.replaceDrawing(pageIndex, old, fresh);
        }, { ...this.solidColorOptions(), editing: true }).open();
    },
});
export type SolidInsertMethods = typeof solidInsertMixin;
