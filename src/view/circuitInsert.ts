import { Menu, addIcon } from 'obsidian';
import { defineMixin } from './mixin';
import { Stroke } from '../types';
import { newId } from '../utils';
import { circuitLookFrom, CircuitModal, elementIconSvg, newCircuitSession, savedLook, type CircuitLook } from '../circuit/circuitModal';
import { circuitParts, circuitToPolylines, SYMBOL_WIDTH } from '../circuit/geometry';
import { cloneCircuit, singleElement } from '../circuit/ops';
import { ORDER, TYPES } from '../circuit/types';
import { dropDegenerate, resample } from '../circuit/resample';
import type { Circuit } from '../circuit/types';
import type { Polyline } from '../circuit/font';
import { markDrawing, placeLike, strokesBox, type DrawingPlace } from './drawingSource';

/** Circuits are always drawn in black (white in a dark note), whatever the pen color (inserting and Update). */
export const CIRCUIT_INK = '#000000';

/** Distance between points of an inserted stroke (page units) – the eraser cuts strokes point by point. */
const RESAMPLE_STEP = 3;

/** Icons of the elements in the "Circuit element…" menu (registered once). */
let elementIcons = false;
const elementIcon = (t: string) => 'hw-circuit-' + t;

const plBox = (pls: Polyline[]) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const pl of pls) for (const [x, y] of pl) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return { x0, y0, x1, y1 };
};

/** "Insert circuit": a schematic editor whose result lands in the note as ordinary pen strokes (one group). */
export const circuitInsertMixin = defineMixin({
    insertCircuit() {
        if (!this.canEdit()) return;
        const plugin = this.plugin;
        const penIdx = Math.max(0, Math.min(this.penSizes.length - 1, this.sizeMem.pen));
        if (!plugin.circuitSession) plugin.circuitSession = newCircuitSession(penIdx, plugin.settings.circuitLook);
        plugin.circuitSession.look.line = penIdx;          // the circuit is drawn with the current pen
        new CircuitModal(this.app, plugin.circuitSession, (c, look) => this.placeCircuit(c, look), false, look => this.rememberCircuitLook(look)).open();
    },

    /** The ⚙ options of the circuit editor survive a restart (and are used by "Circuit element…"). */
    rememberCircuitLook(look: CircuitLook) {
        this.plugin.settings.circuitLook = savedLook(look);
        void this.plugin.saveSettings();
    },

    /** "Circuit element…": a menu of the elements; the picked one goes into the note with short leads (an editable circuit). */
    insertCircuitElement(anchor?: HTMLElement) {
        if (!this.canEdit()) return;
        if (!elementIcons) { elementIcons = true; for (const t of ORDER) addIcon(elementIcon(t), elementIconSvg(t)); }
        const menu = new Menu();
        for (const t of ORDER) menu.addItem(i => i.setTitle(TYPES[t].name).setIcon(elementIcon(t)).onClick(() => {
            const penIdx = Math.max(0, Math.min(this.penSizes.length - 1, this.sizeMem.pen));
            const look = circuitLookFrom(penIdx, this.plugin.circuitSession?.look ?? this.plugin.settings.circuitLook);
            this.placeCircuit(singleElement(t, look.autoNum), look);
        }));
        const r = anchor?.getBoundingClientRect(), p = this.lastPointerClient;
        if (r) menu.showAtPosition({ x: r.left, y: r.bottom });
        else if (p) menu.showAtPosition({ x: p.x, y: p.y });
        else { const a = this.scrollArea?.getBoundingClientRect(); menu.showAtPosition({ x: a ? a.left + a.width / 2 : 100, y: a ? a.top + a.height / 2 : 100 }); }
    },

    /** Pen strokes of a circuit, placed by `at`: wires and labels `width` wide, element symbols thicker. */
    circuitStrokes(c: Circuit, dots: boolean, at: DrawingPlace, width: number, ink: string, g: string): Stroke[] {
        const strokes: Stroke[] = [];
        const parts = circuitParts(c, { dots });
        const add = (pls: Polyline[], w: number) => {
            for (const pl of dropDegenerate(pls)) {
                const pts = resample(pl.map(([x, y]) => [at.ax + (x - at.ox) * at.k, at.ay + (y - at.oy) * at.k] as [number, number]), RESAMPLE_STEP);
                if (pts.length < 2) continue;
                strokes.push({ points: pts.map(([x, y]) => this.mkPoint(x, y)), color: ink, width: w, isHighlighter: false, g });
            }
        };
        add(parts.thin, width);
        add(parts.thick, Math.round(width * SYMBOL_WIDTH * 100) / 100);
        return strokes;
    },

    /** Converts the circuit to pen strokes, puts them in the middle of the view (one undo step) and selects them. */
    placeCircuit(c: Circuit, look: CircuitLook) {
        const pageIndex = this.pageIndexAtViewCenter();
        const page = this.noteData.pages[pageIndex];
        if (!page) return;
        const pls = dropDegenerate(circuitToPolylines(c, { dots: look.dots }));
        if (!pls.length) return;

        const { x0, y0, x1, y1 } = plBox(pls);
        // 1 editor px = 1 page unit (resized in the note afterwards); shrink to fit the page if needed.
        const pw = this.pageW(pageIndex), ph = this.pageH(pageIndex), margin = 20;
        const k = Math.min(1, (pw - 2 * margin) / Math.max(1, x1 - x0), (ph - 2 * margin) / Math.max(1, y1 - y0));
        const center = this.getVisibleCenter(pageIndex);
        const w = (x1 - x0) * k, h = (y1 - y0) * k;
        const left = Math.max(margin, Math.min(pw - margin - w, center.x - w / 2));
        const top = Math.max(margin, Math.min(ph - margin - h, center.y - h / 2));

        const width = this.penSizes[look.line] ?? this.penSizes[this.sizeMem.pen];
        const ink = this.noteInk(CIRCUIT_INK);
        const strokes = this.circuitStrokes(c, look.dots, { ox: x0, oy: y0, k, ax: left, ay: top }, width, ink, newId());
        if (!strokes.length) return;
        markDrawing(strokes, { type: 'circuit', circuit: cloneCircuit(c), look: { ...look }, ink, width, id: newId(), n: 0, pts: 0 });

        page.strokes.push(...strokes);
        this.pushHistoryAction({ type: 'paste', page: pageIndex, strokes, images: [] });
        this.requestSave();
        this.activateLassoForInsert();
        this.selection = { page: pageIndex, strokes: [...strokes], images: [] };
        this.updateSelectionUI();
        this.redrawPage(pageIndex);
    },

    /** "Edit circuit…": the editor with the circuit as it was; the new drawing keeps the place and size on the page. */
    editSelectedCircuit() {
        const sel = this.selection, found = this.selectionSource();
        if (!sel || !found || found.src.type !== 'circuit' || !this.canEdit()) return;
        const src = found.src, { width } = this.sourceLook(src), ink = this.noteInk(CIRCUIT_INK);
        const pageIndex = sel.page, old = found.strokes;
        const g = old.find(s => s.g)?.g ?? newId();
        const session = { circuit: cloneCircuit(src.circuit), hist: [], redo: [], look: { ...src.look } };
        new CircuitModal(this.app, session, (c, look) => {
            const pls = dropDegenerate(circuitToPolylines(c, { dots: look.dots }));
            if (!pls.length) return;
            const place = placeLike(plBox(dropDegenerate(circuitToPolylines(src.circuit, { dots: src.look.dots }))), strokesBox(old));
            const fresh = this.circuitStrokes(c, look.dots, place, width, ink, g);
            if (!fresh.length) return;
            markDrawing(fresh, { type: 'circuit', circuit: cloneCircuit(c), look: { ...look }, ink, width, id: newId(), n: 0, pts: 0 });
            this.replaceDrawing(pageIndex, old, fresh);
        }, true).open();
    },
});
export type CircuitInsertMethods = typeof circuitInsertMixin;
