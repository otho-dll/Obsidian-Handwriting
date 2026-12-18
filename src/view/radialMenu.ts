import { defineMixin } from './mixin';
import { ICON_BUCKET, ICON_CALC_MINI, ICON_ERASER, ICON_HIGHLIGHTER, ICON_LASSO_LOOP, ICON_PEN, ICON_REDO, ICON_SHAPES, ICON_UNDO } from '../icons';
import { setSvg } from '../svg';
import { QUICK_ACTIONS, quickAction } from '../quickActions';

const ICON_HAND = '<path d="M18 11V6a2 2 0 0 0-4 0"/><path d="M14 10V4a2 2 0 0 0-4 0v2"/><path d="M10 10.5V6a2 2 0 0 0-4 0v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-6-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/>';

/** Tools and actions only the radial menu has (besides the shortcut actions of the toolbar and the menus). */
export const RADIAL_TOOLS: { id: string; label: string; icon: string }[] = [
    { id: 'pen', label: 'Pen', icon: ICON_PEN },
    { id: 'highlighter', label: 'Highlighter', icon: ICON_HIGHLIGHTER },
    { id: 'eraser', label: 'Eraser', icon: ICON_ERASER },
    { id: 'lasso', label: 'Selection', icon: ICON_LASSO_LOOP },
    { id: 'shape', label: 'Shapes', icon: ICON_SHAPES },
    { id: 'fill', label: 'Bucket fill', icon: ICON_BUCKET },
    { id: 'hand', label: 'Hand (move the page)', icon: ICON_HAND },
    { id: 'undo', label: 'Undo', icon: ICON_UNDO },
    { id: 'redo', label: 'Redo', icon: ICON_REDO },
    { id: 'minicalc', label: 'Calculator (mini)', icon: ICON_CALC_MINI },
];
export const DEFAULT_RADIAL_ITEMS = ['pen', 'highlighter', 'eraser', 'lasso', 'shape', 'undo'];
export const RADIAL_MIN = 2, RADIAL_MAX = 8;
const TOOL_IDS = new Set(['pen', 'highlighter', 'eraser', 'lasso', 'shape', 'fill', 'hand', 'undo', 'redo']);

/** Everything that can go on the outer ring, in groups (for the "+" menu in the settings). */
export function radialChoices(): { group: string; id: string; label: string; icon: string }[] {
    const tools = RADIAL_TOOLS.filter(t => TOOL_IDS.has(t.id)).map(t => ({ group: 'Tools', ...t }));
    const calc = RADIAL_TOOLS.filter(t => !TOOL_IDS.has(t.id)).map(t => ({ group: 'Insert and more', ...t }));
    const quick = QUICK_ACTIONS.map(a => ({ group: 'Insert and more', id: a.id, label: a.title.replace(/…$/, ''), icon: a.icon }));
    return [...tools, ...calc, ...quick];
}

export type RadialSize = 'compact' | 'normal' | 'large';
/**
 * Sizes of the ring (px): `out` / `in` – radii of the tools and the colors, `item` / `dot` – their diameters. The
 * colors keep clear of the tools (their gap is at least 7 px).
 */
export const RADIAL_DIMS: Record<RadialSize, { out: number; in: number; item: number; dot: number }> = {
    compact: { out: 58, in: 24, item: 36, dot: 18 },
    normal: { out: 70, in: 28, item: 44, dot: 22 },
    large: { out: 84, in: 32, item: 52, dot: 26 },
};
export const radialDims = (size: unknown) => RADIAL_DIMS[size === 'normal' || size === 'large' ? size : 'compact'];
/** In the settings editor the tools move out, so the × of every field has room outside it. */
const editDims = (size: unknown) => { const d = radialDims(size); return { ...d, out: d.out + 22 }; };
/** Width of the ring (px). */
export const radialRingSize = (size: unknown, edit = false) => {
    const d = edit ? editDims(size) : radialDims(size);
    return 2 * d.out + d.item + (edit ? 28 : 8);
};
/** Sliding the pen further than this from the center picks the field it points at when the pen is lifted. */
const PICK_PX = 18;
/** Colors of the inner ring until the user picks their own (Settings → Controls → Pen button and radial menu). */
export const DEFAULT_RADIAL_COLORS = ['#1f2328', '#d1242f', '#0969da'];

/** A field of the ring: an icon (outer ring) or a color (inner ring). */
export interface RadialEntry { label: string; icon?: string; color?: string; active?: boolean }
export interface RadialItem extends RadialEntry { run: () => void; el?: HTMLElement; a: number; ring: 'out' | 'in' }

/** Editing the ring in the settings: remove / add / move tools, change / remove / add colors. */
export interface RadialEdit {
    canRemove: boolean;
    canAdd: boolean;
    canAddColor: boolean;
    onRemove(i: number): void;
    onAdd(ev: MouseEvent): void;
    onMove(from: number, to: number): void;
    onColor(i: number, color: string): void;
    onRemoveColor(i: number): void;
    onAddColor(): void;
}

/** An icon's paths in a 24-unit SVG. */
const ringIcon = (paths: string) => `<svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" fill="none">${paths}</svg>`;
/** Angle of field i of n: the first straight up, clockwise. */
const angleOf = (i: number, n: number) => -Math.PI / 2 + i * 2 * Math.PI / Math.max(1, n);

/**
 * The ring itself (the radial menu and its editor in the settings share it): `ring` gets its size and one button per
 * field – tools around, colors inside. With `edit`: a × on every field, a "+" slot on each ring, tools can be dragged
 * round the ring and a color opens a color picker. Returns the buttons in the order given.
 */
export function buildRadialRing(ring: HTMLElement, outer: RadialEntry[], colors: RadialEntry[], edit?: RadialEdit, size: unknown = 'compact'): { out: HTMLElement[]; in: HTMLElement[] } {
    ring.addClass('hw-radial');
    ring.toggleClass('is-edit', !!edit);
    const d = edit ? editDims(size) : radialDims(size), SIZE = radialRingSize(size, !!edit);
    const R_OUT = d.out, R_IN = d.in;
    ring.style.width = ring.style.height = `${SIZE}px`;
    ring.style.setProperty('--hw-radial-item', `${d.item}px`);
    ring.style.setProperty('--hw-radial-dot', `${d.dot}px`);
    // in the editor the "+" slot takes a place on each ring
    const nOut = outer.length + (edit?.canAdd ? 1 : 0), nIn = colors.length + (edit?.canAddColor ? 1 : 0);
    const place = (el: HTMLElement, i: number, n: number, r: number) => {
        const a = angleOf(i, n);
        el.style.left = `${SIZE / 2 + Math.cos(a) * r}px`;
        el.style.top = `${SIZE / 2 + Math.sin(a) * r}px`;
    };
    const make = (list: RadialEntry[], kind: 'out' | 'in') => list.map((it, i): HTMLElement => {
        // in the editor a color is a label around an invisible color input (tap = the color picker)
        const b: HTMLElement = ring.createEl(edit && kind === 'in' ? 'label' : 'button', { cls: `hw-radial-item hw-radial-${kind}`, attr: { 'aria-label': it.label, title: it.label } });
        place(b, i, kind === 'out' ? nOut : nIn, kind === 'out' ? R_OUT : R_IN);
        if (it.icon) setSvg(b, ringIcon(it.icon));
        if (it.color) b.style.setProperty('--hw-radial-color', it.color);
        b.toggleClass('is-active', !!it.active);
        return b;
    });
    const out = make(outer, 'out'), inn = make(colors, 'in');
    if (!edit) return { out, in: inn };

    // × on every tool (not at the minimum) and every color: just outside the field, on its outer side (away from
    // the center), so it never covers the field next to it
    const badge = (host: HTMLElement, i: number, n: number, diam: number, label: string, fn: () => void) => {
        const a = angleOf(i, n), r = diam / 2 + 6;
        const x = host.createSpan({ cls: 'hw-radial-x', text: '×', attr: { 'aria-label': label, title: label, role: 'button' } });
        x.style.left = `${diam / 2 + Math.cos(a) * r}px`;
        x.style.top = `${diam / 2 + Math.sin(a) * r}px`;
        x.addEventListener('pointerdown', e => e.stopPropagation());
        x.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); fn(); });
    };
    out.forEach((b, i) => { if (edit.canRemove) badge(b, i, nOut, d.item, `Remove ${outer[i].label}`, () => edit.onRemove(i)); });
    inn.forEach((b, i) => {
        // tap a color: the color picker (an invisible input over the dot)
        const input = b.createEl('input', { type: 'color', cls: 'hw-radial-colorinput', attr: { 'aria-label': 'Change this color' } });
        input.value = (colors[i].color ?? '#808080').toLowerCase();
        input.addEventListener('change', () => edit.onColor(i, input.value.toLowerCase()));
        badge(b, i, nIn, d.dot, 'Remove this color', () => edit.onRemoveColor(i));
    });
    if (edit.canAdd) {
        const plus = ring.createEl('button', { cls: 'hw-radial-item hw-radial-out hw-radial-add', text: '+', attr: { 'aria-label': 'Add a tool', title: 'Add a tool' } });
        place(plus, outer.length, nOut, R_OUT);
        plus.onclick = (e) => edit.onAdd(e);
    }
    if (edit.canAddColor) {
        const plus = ring.createEl('button', { cls: 'hw-radial-item hw-radial-in hw-radial-add', text: '+', attr: { 'aria-label': 'Add a color', title: 'Add a color' } });
        place(plus, colors.length, nIn, R_IN);
        plus.onclick = () => edit.onAddColor();
    }

    // drag a tool round the ring: it follows the pointer and lands in the place nearest to where it is let go
    out.forEach((b, from) => {
        let drag: { id: number; x: number; y: number; moved: boolean } | null = null;
        b.addEventListener('pointerdown', e => {
            if (e.button > 0) return;
            drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false };
            b.setPointerCapture(e.pointerId);
        });
        b.addEventListener('pointermove', e => {
            if (!drag || e.pointerId !== drag.id) return;
            if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) return;
            drag.moved = true;
            b.addClass('is-dragging');
            // the ring may be shown scaled (the settings preview): back to its own px
            const r = ring.getBoundingClientRect(), k = r.width / SIZE || 1;
            b.style.left = `${(e.clientX - r.left) / k}px`;
            b.style.top = `${(e.clientY - r.top) / k}px`;
        });
        const end = (e: PointerEvent) => {
            if (!drag || e.pointerId !== drag.id) return;
            const moved = drag.moved;
            drag = null;
            b.removeClass('is-dragging');
            if (!moved) return;
            const r = ring.getBoundingClientRect();
            const ang = Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2));
            let to = from, best = Infinity;
            for (let i = 0; i < outer.length; i++) {
                const d = Math.abs(Math.atan2(Math.sin(ang - angleOf(i, nOut)), Math.cos(ang - angleOf(i, nOut))));
                if (d < best) { best = d; to = i; }
            }
            if (to !== from) edit.onMove(from, to); else place(b, from, nOut, R_OUT);
        };
        b.addEventListener('pointerup', end);
        b.addEventListener('pointercancel', end);
    });
    return { out, in: inn };
}

/** The ring's fields for a list of ids (unknown ids are left out). */
export function radialEntries(ids: string[]): (RadialEntry & { id: string })[] {
    const out: (RadialEntry & { id: string })[] = [];
    for (const id of ids.slice(0, RADIAL_MAX)) {
        const t = RADIAL_TOOLS.find(x => x.id === id);
        if (t) { out.push({ id, label: t.label, icon: t.icon }); continue; }
        const a = quickAction(id);
        if (a) out.push({ id, label: a.title.replace(/…$/, ''), icon: a.icon });
    }
    return out;
}

/** The colors of the inner ring from the settings (0–4). */
export function radialColorList(v: unknown): string[] {
    return Array.isArray(v) ? v.filter((c): c is string => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)).slice(0, 4) : [...DEFAULT_RADIAL_COLORS];
}

/**
 * Radial menu (pen side button = 'radial', or the command "Open radial menu" with a hotkey): a ring of tools and
 * colors around the pen tip / the mouse pointer. Tap or click a field, or – when it was opened with the pen on the
 * page – slide towards it and lift the pen.
 */
export const radialMenuMixin = defineMixin({
    /** Remembers a pen color (newest first, without repeats). */
    noteRecentPenColor(c: string) {
        const col = c.toLowerCase();
        this.recentPenColors = [col, ...this.recentPenColors.filter(x => x !== col)].slice(0, 6);
    },

    closeRadialMenu() {
        const c = this.radialClose;
        this.radialClose = null;
        c?.();
    },

    /** The command "Open radial menu": at the mouse pointer over the note (the middle of the view when it is elsewhere). */
    openRadialAtPointer() {
        if (this.radialEl) { this.closeRadialMenu(); return; }
        const area = this.scrollArea;
        if (!area) return;
        const r = area.getBoundingClientRect(), p = this.lastPointerClient;
        const inside = !!p && p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
        this.showRadialMenu(p && inside ? p.x : r.left + r.width / 2, p && inside ? p.y : r.top + r.height / 2, false);
    },

    showRadialMenu(clientX: number, clientY: number, penDown: boolean) {
        if (this.radialEl) return;
        const cur = this.currentTool;
        const st = this.plugin.settings;
        const dims = radialDims(st.radialSize), SIZE = radialRingSize(st.radialSize);
        const cx = Math.max(SIZE / 2 + 4, Math.min(window.innerWidth - SIZE / 2 - 4, clientX));
        const cy = Math.max(SIZE / 2 + 4, Math.min(window.innerHeight - SIZE / 2 - 4, clientY));
        const outer = radialEntries(Array.isArray(st.radialItems) ? st.radialItems : DEFAULT_RADIAL_ITEMS).map(e => {
            const id = e.id;
            const run = id === 'undo' ? () => this.undo() : id === 'redo' ? () => this.redo()
                : id === 'minicalc' ? () => this.toggleCalculator('mini', { x: cx, y: cy })
                : TOOL_IDS.has(id) ? () => this.setTool?.(id as 'pen' | 'highlighter' | 'eraser' | 'lasso' | 'shape' | 'fill' | 'hand')
                : () => this.runQuickAction(id);
            const active = cur === id || ((id === 'calculator' || id === 'minicalc') && !!this.calcPanelEl) || (id === 'pages' && !!this.pagesPanelEl);
            return { ...e, active, run };
        });
        // the inner ring: the user's own colors (Settings → Controls → Pen button and radial menu), not the toolbar palette
        // A color goes to the current tool when it has one (pen, highlighter, shapes); otherwise to the pen. Sliding
        // the pen over a tool first and then onto a color gives the color to that tool (colorsFor(it)).
        type ColorTool = 'pen' | 'highlighter' | 'shape';
        const colorsFor = (colorTool: ColorTool) => {
            const fillTarget = colorTool === 'shape' && this.shapeColorTarget === 'fill' && this.shapeFill !== 'none';
            const curColor = (colorTool === 'highlighter' ? this.highlighterColor
                : colorTool === 'shape' ? (fillTarget ? (this.shapeFillColor || this.shapeColor) : this.shapeColor) : this.penColor).toLowerCase();
            const toolName = colorTool === 'highlighter' ? 'Highlighter' : colorTool === 'shape' ? (fillTarget ? 'Shape fill' : 'Shape') : 'Pen';
            // the highlighter has its own colors (Settings → radial menu); pen colors follow the note (white pen in a dark one)
            const ringColors = colorTool === 'highlighter' ? radialColorList(st.radialHighlighterColors) : radialColorList(st.radialColors).map(c => this.noteInk(c));
            return ringColors.map(c => ({
                label: `${toolName} color ${c}`, color: c, active: c.toLowerCase() === curColor,
                run: () => {
                    if (colorTool === 'highlighter') this.highlighterColor = c;
                    else if (colorTool === 'shape') { if (fillTarget) this.shapeFillColor = c; else this.shapeColor = c; }
                    else { this.penColor = c; this.noteRecentPenColor(c); }
                    this.persistMemory();
                    if (this.currentTool !== colorTool) this.setTool?.(colorTool);
                    this.refreshToolbarUI?.();
                },
            }));
        };
        const curColorTool: ColorTool = cur === 'highlighter' || cur === 'shape' ? cur : 'pen';
        const inner = colorsFor(curColorTool).map(it => ({ ...it, active: it.active && cur === curColorTool }));
        const items: RadialItem[] = [
            ...outer.map((it, i) => ({ ...it, ring: 'out' as const, a: angleOf(i, outer.length) })),
            ...inner.map((it, i) => ({ ...it, ring: 'in' as const, a: angleOf(i, inner.length) })),
        ];

        const backdrop = activeDocument.body.createDiv({ cls: 'hw-radial-backdrop' });
        this.radialEl = backdrop;
        const ring = backdrop.createDiv();
        ring.style.left = `${cx - SIZE / 2}px`;
        ring.style.top = `${cy - SIZE / 2}px`;
        const btns = buildRadialRing(ring, outer, inner, undefined, st.radialSize);

        let done = false;
        const cleanup = () => {
            window.removeEventListener('pointermove', onMove, true);
            window.removeEventListener('pointerup', onUp, true);
            window.removeEventListener('pointercancel', onCancel, true);
            window.removeEventListener('keydown', onKey, true);
        };
        const close = () => {
            if (done) return;
            done = true;
            cleanup();
            backdrop.remove();
            if (this.radialEl === backdrop) { this.radialEl = null; this.radialClose = null; }
        };
        this.radialClose = close;
        // `done`: the release over a color also ends in a click on the pressed tool – only the first pick counts
        const pick = (it: RadialItem) => { if (done) return; close(); it.run(); };

        /** Pressed on a tool with colors and not lifted yet: sliding onto a color and lifting gives the tool that color. */
        let press: number | null = null;
        const wire = (list: RadialItem[], els: HTMLElement[]) => list.forEach((it, i) => {
            const b = els[i];
            b.addEventListener('pointerdown', e => {
                e.stopPropagation();
                const id = (it as RadialItem & { id?: string }).id;
                if (it.ring !== 'out' || (id !== 'pen' && id !== 'highlighter' && id !== 'shape') || e.button > 0) return;
                press = e.pointerId;
                arm(id);
                // a pen / finger holds the button it pressed (implicit capture) – the moves are tracked on the window
                if (b.hasPointerCapture?.(e.pointerId)) b.releasePointerCapture(e.pointerId);
            });
            b.onclick = (e) => { e.stopPropagation(); pick(it); };
            it.el = b;
        });
        wire(items, [...btns.out, ...btns.in]);

        /**
         * The pen slid over a tool with colors: it is "armed" – marked on the ring, and the inner ring shows its colors
         * (the highlighter has its own) – so a color picked next goes to it.
         */
        let armed: ColorTool | null = null;
        const arm = (tool: ColorTool) => {
            if (armed === tool) return;
            armed = tool;
            for (const it of items) {
                const id = (it as RadialItem & { id?: string }).id;
                if (it.ring === 'out' && id && TOOL_IDS.has(id)) it.el?.toggleClass('is-active', id === tool);
            }
            for (const it of items.filter(x => x.ring === 'in')) it.el?.remove();
            const list = colorsFor(tool);
            const tmp = createDiv();
            const fresh = buildRadialRing(tmp, [], list, undefined, st.radialSize).in;
            const newItems: RadialItem[] = list.map((it, i) => ({ ...it, ring: 'in' as const, a: angleOf(i, list.length) }));
            for (const b of fresh) ring.appendChild(b);
            wire(newItems, fresh);
            items.splice(outer.length, items.length - outer.length, ...newItems);
        };
        ring.addEventListener('pointerdown', e => e.stopPropagation());
        backdrop.addEventListener('pointerdown', () => close());
        backdrop.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });

        /** The field the pen points at from the center (null in the middle). */
        const aimed = (x: number, y: number): RadialItem | null => {
            const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy);
            if (d < PICK_PX) return null;
            const list = items.filter(it => it.ring === (d < (dims.in + dims.out) / 2 ? 'in' : 'out'));
            const ang = Math.atan2(dy, dx);
            let best: RadialItem | null = null, bd = Infinity;
            for (const it of list) {
                const diff = Math.abs(Math.atan2(Math.sin(ang - it.a), Math.cos(ang - it.a)));
                if (diff < bd) { bd = diff; best = it; }
            }
            return best;
        };
        let hot: RadialItem | null = null;
        let moved = false;
        /** The color under the pointer (inner ring only, not too far out). */
        const aimedColor = (x: number, y: number): RadialItem | null => {
            const d = Math.hypot(x - cx, y - cy);
            if (d > dims.in + dims.dot) return null;
            const h = aimed(x, y);
            return h?.ring === 'in' ? h : null;
        };
        const setHot = (h: RadialItem | null) => {
            if (h === hot) return;
            hot?.el?.removeClass('is-hot');
            hot = h;
            hot?.el?.addClass('is-hot');
        };
        const onMove = (e: PointerEvent) => {
            if (press !== null && e.pointerId === press) { setHot(aimedColor(e.clientX, e.clientY)); return; }
            if (!penDown || e.pointerType !== 'pen' || e.buttons === 0) return;
            if (Math.hypot(e.clientX - cx, e.clientY - cy) > PICK_PX) moved = true;
            const h = aimed(e.clientX, e.clientY);
            const hid = h?.ring === 'out' ? (h as RadialItem & { id?: string }).id : undefined;
            if (hid === 'pen' || hid === 'highlighter' || hid === 'shape') arm(hid);
            if (h === hot) return;
            hot?.el?.removeClass('is-hot');
            hot = h;
            hot?.el?.addClass('is-hot');
        };
        const onUp = (e: PointerEvent) => {
            if (press !== null && e.pointerId === press) {
                press = null;
                const c = aimedColor(e.clientX, e.clientY);
                setHot(null);
                // over a color: that color for the pressed tool; over the tool itself its click picks it as before
                if (c) { e.preventDefault(); e.stopPropagation(); pick(c); }
                return;
            }
            if (!penDown || e.pointerType !== 'pen') return;
            penDown = false;   // later taps work like with a finger
            // the lift still reaches the page, so the stroke started before the menu opened is dropped there
            if (moved && hot) { e.preventDefault(); pick(hot); }
        };
        const onCancel = (e: PointerEvent) => { if (e.pointerId === press) { press = null; setHot(null); } };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
        window.addEventListener('pointermove', onMove, true);
        window.addEventListener('pointerup', onUp, true);
        window.addEventListener('pointercancel', onCancel, true);
        window.addEventListener('keydown', onKey, true);
    },
});
export type RadialMenuMethods = typeof radialMenuMixin;
