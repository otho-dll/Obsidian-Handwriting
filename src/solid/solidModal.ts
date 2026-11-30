import { App, Modal, setIcon } from 'obsidian';
import type { Polyline } from '../circuit/font';
import { renderSolid, solidBox, type SolidLines } from './render';
import { VIEW_ANGLES } from './projection';
import { newSolidSpec, LINE_BLACK, SHADE_GREY, SOLIDS, solidDef, solidLook, solidPaint, solidParams, type HiddenMode, type ProjectionKind, type SolidKind, type SolidLook, type SolidSpec } from './types';
import { DEFAULT_PEN_PALETTE } from '../settings';
import { polylinePath, svgEl } from '../svg';
import { GearPopover } from '../gearPopover';
import { deepClone } from '../utils';


/** Editor state kept for the whole Obsidian session (survives Cancel / ×). */
export interface SolidSession { spec: SolidSpec }
export function newSolidSession(): SolidSession { return { spec: newSolidSpec() }; }

const PROJECTIONS: [ProjectionKind, string, string][] = [
    ['iso', 'Isometric', 'Isometric view (30° axes, true lengths)'],
    ['free', 'Free', 'Any angle – drag the preview to rotate the solid'],
];
const HIDDEN: [HiddenMode, string][] = [['hide', 'Hidden'], ['dashed', 'Dashed'], ['solid', 'Solid']];
/** Most colors of the dialog's own list ("+" adds to it). */
export const SOLID_COLORS_MAX = 8;

const f1 = (v: number) => Math.round(v * 10) / 10;
const pathD = polylinePath;


/** Color of each line: its own (a colored edge), else the solid's line color. */
export function edgeColors(ids: number[], edges: Record<number, string>, base: string): string[] {
    return ids.map(id => edges[id] ?? base);
}

/**
 * The drawing of a solid into an SVG (the viewBox fits it). `lw`: line width in screen pixels. From the back: hidden
 * edges of a shaded solid (the fill covers them), the fills, the center lines, hidden edges of an unshaded solid, the
 * visible edges.
 */
function drawLines(svg: SVGSVGElement, r: SolidLines, hidden: HiddenMode, lw: number, pad = 0.08, color = LINE_BLACK, edges: Record<number, string> = {}, filled = false) {
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    const b = solidBox(r);
    if (!isFinite(b.x0)) return;
    const w = Math.max(1, b.x1 - b.x0), h = Math.max(1, b.y1 - b.y0), p = pad * Math.max(w, h);
    svg.setAttribute('viewBox', `${f1(b.x0 - p)} ${f1(b.y0 - p)} ${f1(w + 2 * p)} ${f1(h + 2 * p)}`);
    const line = (ls: Polyline[], extra: Record<string, string | number>, stroke = color) => {
        if (!ls.length) return;
        svgEl(svg, 'path', { d: pathD(ls), fill: 'none', stroke, 'stroke-width': lw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', ...extra });
    };
    // one path per color
    const colored = (ls: Polyline[], ids: number[], extra: Record<string, string | number>) => {
        const by = new Map<string, Polyline[]>();
        edgeColors(ids, edges, color).forEach((c, i) => { if (ls[i]) (by.get(c) ?? by.set(c, []).get(c)!).push(ls[i]); });
        for (const [c, group] of by) line(group, extra, c);
    };
    const hiddenStyle: Record<string, string | number> = hidden === 'dashed' ? { 'stroke-dasharray': '7 5', 'stroke-width': lw * 0.85 } : {};
    if (filled) colored(r.hidden, r.hiddenIds, hiddenStyle);
    for (const f of r.fills) svgEl(svg, 'path', { d: pathD([f.ring]) + 'Z', fill: f.color, stroke: 'none' });
    line(r.axes, { 'stroke-width': lw * 0.7, 'stroke-dasharray': '14 4 2 4', opacity: 0.8 });
    if (!filled) colored(r.hidden, r.hiddenIds, hiddenStyle);
    colored(r.visible, r.visibleIds, {});
}

/**
 * Options of the dialog: the dialog's own colors (Settings, `solidColors`) and how to add one, and whether it edits a
 * solid already in the note.
 */
export interface SolidModalOptions { colors?: string[]; addColor?: (c: string) => void; editing?: boolean }

/** What a tap on the preview would color: a visible edge (its number) or a face. */
type Hit = { edge: number } | { face: number } | null;

/**
 * "Insert solid": a 3D solid inserted into the note as ordinary pen strokes, at a standard size (resized in the note).
 * Layout as the circuit editor: the preview, a strip of the solids, the options of the solid (proportions, look,
 * coloring parts); the bar below: reset the view, help, ⚙ (view, hidden edges, center lines) … Cancel, Insert.
 */
export class SolidModal extends Modal {
    private svg!: SVGSVGElement;
    private opts!: HTMLElement;
    private badge!: HTMLElement;
    private paintBar!: HTMLElement;
    private helpEl!: HTMLElement;
    private gear: GearPopover | null = null;
    private kindBtns = new Map<SolidKind, HTMLElement>();
    private raf = 0;
    private drag: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
    private ro: ResizeObserver | null = null;
    /** The drawing on screen (coloring parts looks up the tapped edge / face in it). */
    private shown: SolidLines | null = null;
    /** Coloring parts: a tap on the preview colors an edge or a face (dragging still rotates the solid). */
    private painting = false;
    private paintColor = DEFAULT_PEN_PALETTE[1] ?? '#dc2626';
    /** Coloring parts: the part under the pointer (shown before the tap). */
    private hover: Hit = null;

    constructor(app: App, private session: SolidSession, private onInsert: (lines: SolidLines, spec: SolidSpec) => void, private o: SolidModalOptions = {}) {
        super(app);
    }
    private get spec() { return this.session.spec; }
    /** Color swatches: `first`, the default pen palette, the dialog's own colors (without white). */
    private colors(first: string[]): string[] {
        const out: string[] = [];
        for (const c of [...first, ...DEFAULT_PEN_PALETTE, ...(this.o.colors ?? [])]) {
            const l = c.toLowerCase();
            if (!/^#[0-9a-f]{6}$/.test(l) || out.includes(l) || l === '#ffffff') continue;
            out.push(l);
        }
        return out;
    }
    private setLook(change: Partial<SolidLook>) { this.spec.look = { ...solidLook(this.spec), ...change }; this.refreshOptions(); this.schedule(); }

    onOpen() {
        const { contentEl, modalEl } = this;
        contentEl.empty();
        contentEl.addClass('hw-solid-modal');
        modalEl.addClass('mod-plot', 'mod-circuit', 'mod-solid');
        this.titleEl.setText(this.o.editing ? 'Edit solid' : 'Insert solid');

        const main = contentEl.createDiv({ cls: 'hw-sm-main' });
        // the preview
        const sheet = main.createDiv({ cls: 'hw-sm-preview' });
        this.svg = svgEl(sheet, 'svg', { role: 'img', 'aria-label': 'Preview of the solid – drag to rotate it' });
        this.svg.addClass('hw-sm-board');
        this.badge = sheet.createDiv({ cls: 'hw-solid-badge' });
        this.paintBar = sheet.createDiv({ cls: 'hw-sm-paintbar' });
        this.helpEl = sheet.createDiv({ cls: 'hw-circuit-help' });
        const ul = this.helpEl.createEl('ul');
        for (const t of [
            'Pick a solid in the strip. Drag the preview to rotate it (the view switches to Free); ↺ goes back to isometric.',
            'The sliders change only the proportions. The solid goes into the note at a standard size – select it there and drag a corner to resize it.',
            'Color parts: tap a face or an edge to give it its own color, tap it again to take the color off.',
            '⚙: the view, how hidden edges are drawn and the center lines.',
            'Later: select the drawing in the note and pick Edit solid… to change it.',
        ]) ul.createEl('li', { text: t });
        this.helpEl.addEventListener('pointerdown', () => this.helpEl.removeClass('is-open'));
        this.bindDrag();

        // the solids: a strip of small drawings (name in the tooltip)
        const strip = main.createDiv({ cls: 'hw-sm-strip' });
        for (const s of SOLIDS) {
            const b = strip.createEl('button', { cls: 'hw-sm-kind', attr: { title: s.name, 'aria-label': s.name } });
            const ic = svgEl(b, 'svg', { 'aria-hidden': 'true' });
            drawLines(ic, renderSolid({ ...newSolidSpec(), kind: s.kind, projection: 'iso', hidden: 'hide', axes: false }, 160), 'hide', 1.3, 0.06, 'currentColor');
            b.onclick = () => { this.spec.kind = s.kind; this.hover = null; this.refreshOptions(); this.schedule(); };
            this.kindBtns.set(s.kind, b);
        }

        // the options of the solid
        this.opts = main.createDiv({ cls: 'hw-sm-opts' });

        // bar (as in the circuit editor): tools · help, ⚙ … Cancel, Insert solid
        const bar = contentEl.createDiv({ cls: 'hw-circuit-bar hw-sm-bar' });
        const tool = (icon: string, label: string, fn?: (ev: MouseEvent) => void) => {
            const b = bar.createEl('button', { cls: 'hw-circuit-icon', attr: { 'aria-label': label, title: label } });
            setIcon(b, icon);
            if (fn) b.onclick = fn;
            return b;
        };
        tool('rotate-ccw', 'Reset the view (isometric)', () => {
            const d = newSolidSpec();
            this.spec.projection = 'iso'; this.spec.yaw = d.yaw; this.spec.pitch = d.pitch;
            this.gear?.refresh(); this.refreshBadge(); this.schedule();
        });
        bar.createDiv({ cls: 'hw-circuit-strip-sep' });
        tool('circle-help', 'How it works', () => this.helpEl.toggleClass('is-open', !this.helpEl.hasClass('is-open')));
        const gearBtn = tool('settings', 'Options: view, hidden edges, center lines');
        this.gear = new GearPopover(contentEl, gearBtn, rows => {
            const s = this.spec;
            rows.seg('View', PROJECTIONS, s.projection, k => this.setProjection(k));
            if (s.projection === 'free') rows.note(`Rotated ${Math.round(s.yaw)}°, tilted ${Math.round(s.pitch)}° – drag the preview.`);
            else rows.note('Dragging the preview switches to Free.');
            rows.seg('Hidden edges', HIDDEN, s.hidden, k => { s.hidden = k; });
            rows.onOff('Center lines (axes of symmetry)', s.axes, v => { s.axes = v; });
        }, () => { this.refreshBadge(); this.schedule(); });
        bar.createDiv({ cls: 'hw-circuit-spacer' });
        bar.createEl('button', { text: 'Cancel' }).onclick = () => this.close();
        const ok = bar.createEl('button', { text: this.o.editing ? 'Update solid' : 'Insert solid', cls: 'mod-cta' });
        ok.onclick = () => {
            this.onInsert(renderSolid(this.spec, 1024), deepClone(this.spec));
            this.close();
        };

        this.refreshOptions();
        this.ro = new ResizeObserver(() => this.schedule());
        this.ro.observe(this.svg);
        this.render(true);
    }

    onClose() {
        this.ro?.disconnect();
        window.cancelAnimationFrame(this.raf);
        this.gear?.close();
        this.contentEl.empty();
    }

    /** Switching from Isometric to Free: dragging starts from the isometric angles. */
    private setProjection(k: ProjectionKind) {
        const s = this.spec;
        if (k === 'free' && s.projection === 'iso') { s.yaw = VIEW_ANGLES.iso.yaw; s.pitch = VIEW_ANGLES.iso.pitch; }
        s.projection = k;
    }

    /** The badge on the preview: that it can be rotated (or what a tap does while coloring parts). */
    private refreshBadge() {
        const b = this.badge;
        b.empty();
        b.toggle(!this.painting);
        setIcon(b.createSpan({ cls: 'hw-solid-badge-icon' }), 'rotate-3d');
        b.createSpan({ text: this.spec.projection === 'iso' ? 'Drag to rotate (switches to Free)' : 'Drag to rotate' });
    }

    // ---------------------------------------------------------------- the options panel
    /** A row of round color swatches and a "+" that adds a color of your own (to this dialog's list only). */
    private swatches(parent: HTMLElement, list: string[], current: string, pick: (c: string) => void, names: Record<string, string> = {}) {
        const row = parent.createDiv({ cls: 'hw-solid-swatches' });
        const cur = current.toLowerCase();
        for (const c of list) {
            const name = names[c] ?? c;
            const b = row.createEl('button', { cls: 'hw-solid-swatch', attr: { 'aria-label': name, title: name } });
            b.style.setProperty('--hw-sw', c);
            b.toggleClass('is-active', cur === c);
            b.onclick = () => pick(c);
        }
        const other = !list.includes(cur);
        const wrap = row.createEl('label', { cls: 'hw-solid-swatch hw-solid-other', attr: { title: 'Add a color', 'aria-label': 'Add a color' } });
        wrap.toggleClass('is-active', other);
        if (other) wrap.style.setProperty('--hw-sw', cur); else wrap.createSpan({ text: '+' });
        const input = wrap.createEl('input', { type: 'color' });
        input.value = /^#[0-9a-f]{6}$/.test(cur) ? cur : '#808080';
        input.onchange = () => {
            const c = input.value.toLowerCase();
            this.o.addColor?.(c);
            if (this.o.colors && !this.o.colors.includes(c)) { this.o.colors.push(c); if (this.o.colors.length > SOLID_COLORS_MAX) this.o.colors.shift(); }
            pick(c);
        };
    }

    /** A proportion for people: "1.35 ×" or "35 %". */
    private static fmt(v: number, share: boolean): string {
        return share ? `${Math.round(v * 100)} %` : `${(Math.round(v * 100) / 100).toString()} ×`;
    }

    /** The options of the chosen solid: its name, proportions, look, coloring parts. */
    private refreshOptions() {
        const s = this.spec, el = this.opts;
        for (const [k, b] of this.kindBtns) b.toggleClass('is-active', k === s.kind);
        el.empty();
        el.createDiv({ cls: 'hw-sm-title', text: solidDef(s.kind).name });
        const sec = (title: string) => { const d = el.createDiv({ cls: 'hw-plot-sec' }); d.createDiv({ cls: 'hw-plot-sectitle', text: title }); return d; };

        // proportions: a slider and its value each (the size is set in the note)
        const shape = sec('Shape');
        const defs = solidDef(s.kind).params;
        if (!defs.length) shape.createDiv({ cls: 'hw-plot-help', text: 'No dimensions – resize it in the note.' });
        else {
            const dims = shape.createDiv({ cls: 'hw-solid-dims' });
            const vals = solidParams(s);
            for (const p of defs) {
                const share = p.unit === 'ratio' && p.label.includes('share');
                const row = dims.createDiv({ cls: 'hw-solid-dim' });
                row.createSpan({ cls: 'hw-solid-dim-label', text: p.label });
                const range = row.createEl('input', { type: 'range', attr: { min: p.min, max: p.max, step: p.step, 'aria-label': p.label } });
                const out = row.createSpan({ cls: 'hw-solid-dim-val' });
                range.value = String(vals[p.key]);
                const show = (v: number) => out.setText(p.unit === 'count' ? String(v) : SolidModal.fmt(v, share));
                show(vals[p.key]);
                range.oninput = () => {
                    const v = Number(range.value);
                    if (!isFinite(v)) return;
                    const pr = (s.params[s.kind] ??= {});
                    pr[p.key] = v;
                    show(solidParams(s)[p.key]);
                    this.schedule();
                };
            }
            shape.createDiv({ cls: 'hw-plot-help', text: 'Only the proportions – resize the drawing in the note.' });
        }

        // look: line color, lines only / shaded, the solid's color
        const look = solidLook(s);
        const lk = sec('Look');
        lk.createDiv({ cls: 'hw-solid-sub', text: 'Lines' });
        this.swatches(lk, this.colors([LINE_BLACK]), look.line, c => this.setLook({ line: c }), { [LINE_BLACK]: 'Black' });
        const seg = lk.createDiv({ cls: 'hw-solid-seg' });
        for (const [shaded, label, tip] of [[false, 'Lines only', 'Only the edges'], [true, 'Shaded', 'Filled in tones – lighter where the light falls']] as const) {
            const b = seg.createEl('button', { text: label, attr: { title: tip } });
            b.toggleClass('is-active', look.shaded === shaded);
            b.onclick = () => this.setLook({ shaded });
        }
        if (look.shaded) {
            lk.createDiv({ cls: 'hw-solid-sub', text: 'Color of the solid' });
            this.swatches(lk, this.colors([SHADE_GREY]).filter(c => c !== LINE_BLACK), look.color, c => this.setLook({ color: c }), { [SHADE_GREY]: 'Gray' });
        }

        // coloring single faces / edges
        const pe = sec('Color parts');
        const row = pe.createDiv({ cls: 'hw-solid-seg' });
        const tog = row.createEl('button', { text: this.painting ? 'Done' : 'Color parts…', attr: { title: 'Give single faces or edges their own color' } });
        tog.toggleClass('is-active', this.painting);
        tog.onclick = () => this.setPainting(!this.painting);
        const paint = solidPaint(s);
        const n = Object.keys(paint.faces).length + Object.keys(paint.edges).length;
        const clr = row.createEl('button', { text: n ? `Clear (${n})` : 'Clear', attr: { title: 'Take the colors off all parts' } });
        clr.disabled = n === 0;
        clr.onclick = () => { if (s.paint) delete s.paint[s.kind]; this.refreshOptions(); this.schedule(); };

        this.refreshPaintBar();
        this.refreshBadge();
    }

    private setPainting(on: boolean) {
        this.painting = on;
        this.hover = null;
        this.svg.toggleClass('is-painting', on);
        this.refreshOptions();
        this.schedule();
    }

    /** Coloring parts: a banner over the preview – what to do, the colors, Done. */
    private refreshPaintBar() {
        const bar = this.paintBar;
        bar.empty();
        bar.toggle(this.painting);
        if (!this.painting) return;
        const head = bar.createDiv({ cls: 'hw-sm-paintbar-head' });
        setIcon(head.createSpan({ cls: 'hw-sm-paintbar-icon' }), 'paintbrush');
        head.createSpan({ cls: 'hw-sm-paintbar-text', text: 'Tap a face or an edge to color it' });
        const done = head.createEl('button', { text: 'Done', cls: 'mod-cta' });
        done.onclick = () => this.setPainting(false);
        this.swatches(bar, this.colors([]).filter(c => c !== LINE_BLACK), this.paintColor, c => { this.paintColor = c; this.refreshPaintBar(); this.schedule(); });
    }

    /** The visible edge near a screen point (a few pixels), else the face under it. */
    private hitAt(clientX: number, clientY: number): Hit {
        const r = this.shown, ctm = this.svg.getScreenCTM();
        if (!r || !ctm) return null;
        const pt = this.svg.createSVGPoint();
        pt.x = clientX; pt.y = clientY;
        const m = pt.matrixTransform(ctm.inverse());
        let best = -1, bd = 7 / Math.max(1e-6, Math.abs(ctm.a));
        r.visible.forEach((l, i) => {
            for (let k = 1; k < l.length; k++) {
                const [ax, ay] = l[k - 1], [bx, by] = l[k], dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy;
                const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((m.x - ax) * dx + (m.y - ay) * dy) / L2));
                const d = Math.hypot(m.x - ax - t * dx, m.y - ay - t * dy);
                if (d < bd) { bd = d; best = i; }
            }
        });
        if (best >= 0) return { edge: r.visibleIds[best] };
        const f = r.faceAt?.(m.x, m.y) ?? -1;
        return f < 0 ? null : { face: f };
    }

    /** Coloring parts: a tap colors the part (or takes its color off). */
    private paintAt(clientX: number, clientY: number) {
        const hit = this.hitAt(clientX, clientY);
        if (!hit) return;
        const s = this.spec;
        const p = ((s.paint ??= {})[s.kind] ??= { faces: {}, edges: {} });
        const toggle = (rec: Record<number, string>, id: number) => { if (rec[id] === this.paintColor) delete rec[id]; else rec[id] = this.paintColor; };
        if ('edge' in hit) toggle(p.edges, hit.edge); else toggle(p.faces, hit.face);
        this.hover = null;
        this.refreshOptions();
        this.schedule();
    }

    private sameHit(a: Hit, b: Hit) {
        if (!a || !b) return a === b;
        return 'edge' in a ? 'edge' in b && a.edge === b.edge : 'face' in b && a.face === b.face;
    }

    /** One render per frame; a coarser depth buffer while dragging or showing the part under the pointer. */
    private schedule() {
        if (this.raf) return;
        this.raf = window.requestAnimationFrame(() => { this.raf = 0; this.render(!this.drag?.moved && !this.hover); });
    }
    private render(fine: boolean) {
        if (!this.svg) return;
        // the face under the pointer is shown in the color a tap would give it
        const h = this.hover, s = this.spec;
        let spec = s;
        if (h && 'face' in h) {
            const p = solidPaint(s);
            spec = { ...s, paint: { ...(s.paint ?? {}), [s.kind]: { edges: p.edges, faces: { ...p.faces, [h.face]: this.paintColor } } } };
        }
        const r = renderSolid(spec, fine ? 768 : 400);
        this.shown = r;
        const look = solidLook(spec);
        drawLines(this.svg, r, s.hidden, 1.8, 0.08, look.line, solidPaint(spec).edges, look.shaded);
        // the edge under the pointer: thicker, in the color a tap would give it
        if (h && 'edge' in h) {
            const ls = r.visible.filter((_, i) => r.visibleIds[i] === h.edge);
            if (ls.length) svgEl(this.svg, 'path', { d: pathD(ls), fill: 'none', stroke: this.paintColor, 'stroke-width': 5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke', opacity: 0.85 });
        }
    }

    /** Dragging the preview rotates the solid (switches Isometric to Free). A tap colors a part, when that is on. */
    private bindDrag() {
        const svg = this.svg;
        svg.addEventListener('pointerdown', ev => {
            if (ev.button > 0) return;
            const s = this.spec;
            this.drag = { x: ev.clientX, y: ev.clientY, yaw: s.yaw, pitch: s.pitch, moved: false };
            svg.setPointerCapture(ev.pointerId);
        });
        svg.addEventListener('pointermove', ev => {
            const d = this.drag;
            if (!d) {
                // coloring parts: show what a tap would color (mouse and pen hovering)
                if (!this.painting || ev.pointerType === 'touch') return;
                const h = this.hitAt(ev.clientX, ev.clientY);
                if (!this.sameHit(h, this.hover)) { this.hover = h; this.schedule(); }
                return;
            }
            const s = this.spec;
            if (!d.moved) {
                if (Math.hypot(ev.clientX - d.x, ev.clientY - d.y) < 4) return;
                d.moved = true;
                if (this.hover) this.hover = null;
                if (s.projection === 'iso') {
                    s.yaw = d.yaw = VIEW_ANGLES.iso.yaw; s.pitch = d.pitch = VIEW_ANGLES.iso.pitch; s.projection = 'free';
                    this.refreshBadge();
                }
            }
            s.yaw = ((d.yaw - (ev.clientX - d.x) * 0.5) % 360 + 540) % 360 - 180;
            s.pitch = Math.max(-89, Math.min(89, d.pitch + (ev.clientY - d.y) * 0.5));
            this.schedule();
        });
        svg.addEventListener('pointerleave', () => { if (this.hover && !this.drag) { this.hover = null; this.schedule(); } });
        svg.addEventListener('pointerup', ev => {
            const d = this.drag;
            if (!d) return;
            this.drag = null;
            if (!d.moved) { if (this.painting) this.paintAt(ev.clientX, ev.clientY); return; }
            this.gear?.refresh();
            this.schedule();
        });
        svg.addEventListener('pointercancel', () => { if (!this.drag) return; this.drag = null; this.gear?.refresh(); this.schedule(); });
    }
}
