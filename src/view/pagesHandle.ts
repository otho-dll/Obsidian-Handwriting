import { Platform } from 'obsidian';
import { defineMixin } from './mixin';

/** Width of the window below which the pages panel is a sheet from the bottom (as in pagesPanel.ts). */
const SHEET_BELOW = 600;
/** The handle comes back this long after the pen / finger is lifted. */
const QUIET_MS = 1500;
/**
 * An edge swipe starts up to EDGE_OUT px outside the view's edge (at the very edge of Obsidian's window, beyond the
 * view) or EDGE_IN px inside it, and opens the panel after moving SWIPE_PX inwards.
 */
const EDGE_OUT = 16, EDGE_IN = 28, SWIPE_PX = 40;

/**
 * Ways to the pages panel that don't depend on the toolbar: a small handle at the edge of the view on the panel's side
 * (a pill at the bottom edge on a phone, where the panel is a sheet), and a finger swipe in from that edge.
 * The handle fades while you write and is hidden while the panel is open.
 */
export const pagesHandleMixin = defineMixin({
    /** Side of the handle now: the panel's side, or the bottom when the panel opens as a sheet. */
    pagesHandleSide(): 'left' | 'right' | 'bottom' {
        const w = this.contentEl.clientWidth;
        return w > 0 && w < SHEET_BELOW ? 'bottom' : this.plugin.settings.pagesPanelSide;
    },

    /**
     * Phone: Obsidian's navigation bar at the bottom floats over the view. Its height over the view goes into
     * `--hw-navbar-inset`, so the handle pill and the pages sheet sit above it.
     */
    updateNavbarInset() {
        const area = this.scrollArea;
        if (!area) return;
        const nav = this.contentEl.ownerDocument.querySelector<HTMLElement>('.mobile-navbar');
        let inset = 0;
        if (nav && nav.offsetParent !== null) {
            const a = area.getBoundingClientRect(), n = nav.getBoundingClientRect();
            if (n.height > 0 && n.top < a.bottom && n.bottom > a.top) inset = Math.max(0, Math.min(a.height / 3, a.bottom - n.top));
        }
        this.contentEl.style.setProperty('--hw-navbar-inset', `${Math.round(inset)}px`);
    },

    /** (Re)builds the handle; called when the view opens, after a settings change and when the view is resized. */
    buildPagesHandle() {
        this.updateNavbarInset();
        const area = this.scrollArea;
        const want = this.plugin.settings.pagesPanelHandle !== false && !!area;
        const side = this.pagesHandleSide();
        const el = this.pagesHandleEl;
        if (el && want && el.parentElement === area && el.dataset.side === side) return;
        el?.remove();
        this.pagesHandleEl = null;
        if (!want || !area) return;
        const h = area.createEl('button', { cls: `hw-pp-handle is-${side}` });
        h.dataset.side = side;
        h.setAttribute('aria-label', 'Pages panel');
        h.setAttribute('title', 'Pages panel (tap or drag)');
        h.createSpan({ cls: 'hw-pp-handle-grip' });
        // tap, or drag inwards: open the panel
        let start: { x: number; y: number; id: number } | null = null;
        h.addEventListener('pointerdown', (e) => {
            e.stopPropagation();
            start = { x: e.clientX, y: e.clientY, id: e.pointerId };
            h.setPointerCapture(e.pointerId);
        });
        h.addEventListener('pointermove', (e) => {
            if (!start || e.pointerId !== start.id) return;
            const d = side === 'left' ? e.clientX - start.x : side === 'right' ? start.x - e.clientX : start.y - e.clientY;
            if (d > 24) { start = null; this.openPagesPanel('pages'); }
        });
        const end = (e: PointerEvent) => {
            if (!start || e.pointerId !== start.id) return;
            const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
            start = null;
            if (e.type === 'pointerup' && moved < 10) this.togglePagesPanel('pages');
        };
        h.addEventListener('pointerup', end);
        h.addEventListener('pointercancel', end);
        h.addEventListener('click', (e) => e.stopPropagation());
        this.pagesHandleEl = h;
        this.bindPagesHandleEvents();
    },

    /** Once per view: the handle fades while writing, and a finger swipe in from the panel's edge opens the panel. */
    bindPagesHandleEvents() {
        if (this.pagesHandleBound || !this.scrollArea) return;
        this.pagesHandleBound = true;
        const area = this.scrollArea;
        let quietTimer: number | null = null;
        let swipe: { x: number; y: number; id: number; side: 'left' | 'right' | 'bottom' } | null = null;
        // the pen (or the mouse with a writing tool) is down on the page: the side dock follows it when it is lifted
        let writing: number | null = null;
        this.registerDomEvent(area, 'pointerdown', (e: PointerEvent) => {
            const h = this.pagesHandleEl, t = e.target as Node;
            if (h?.contains(t) || this.pagesPanelEl?.contains(t)) return;
            writing = e.pointerType === 'pen' || (e.pointerType === 'mouse' && e.button === 0 && this.currentTool !== 'hand') ? e.pointerId : null;
            if (h) {
                if (quietTimer !== null) { window.clearTimeout(quietTimer); quietTimer = null; }
                h.addClass('is-quiet');
            }
        }, { capture: true });
        // a finger starting at the panel's edge – also just outside the view, at the very edge of Obsidian's window
        // (not on a phone's side edges – Obsidian opens its sidebars there). Listened for on the whole document.
        const doc = this.contentEl.ownerDocument;
        this.registerDomEvent(doc, 'pointerdown', (e: PointerEvent) => {
            swipe = null;
            if (e.pointerType !== 'touch' || this.pagesPanelEl || this.plugin.settings.pagesPanelHandle === false) return;
            if (!this.contentEl.isConnected || this.contentEl.offsetParent === null) return;   // a tab in the background
            if (this.pagesHandleEl?.contains(e.target as Node)) return;
            const r = area.getBoundingClientRect(), side = this.pagesHandleSide();
            if (Platform.isPhone && side !== 'bottom') return;
            const x = e.clientX, y = e.clientY;
            const inset = parseFloat(this.contentEl.style.getPropertyValue('--hw-navbar-inset')) || 0, bottom = r.bottom - inset;
            const near = side === 'left' ? x > r.left - EDGE_OUT && x < r.left + EDGE_IN && y > r.top && y < r.bottom
                : side === 'right' ? x < r.right + EDGE_OUT && x > r.right - EDGE_IN && y > r.top && y < r.bottom
                    : y < bottom + EDGE_OUT && y > bottom - EDGE_IN && x > r.left && x < r.right;
            if (near) swipe = { x, y, id: e.pointerId, side };
        }, { capture: true });
        this.registerDomEvent(doc, 'pointermove', (e: PointerEvent) => {
            const s = swipe;
            if (!s || e.pointerId !== s.id) return;
            const dx = e.clientX - s.x, dy = e.clientY - s.y;
            const inward = s.side === 'left' ? dx : s.side === 'right' ? -dx : -dy;
            const across = s.side === 'bottom' ? Math.abs(dx) : Math.abs(dy);
            if (across > Math.max(30, inward)) { swipe = null; return; }   // mostly along the edge: an ordinary scroll
            if (inward > SWIPE_PX) {
                swipe = null;
                this.cancelTouchGestures?.();
                this.openPagesPanel('pages');
            }
        }, { capture: true });
        const up = (e: PointerEvent) => {
            if (swipe && e.pointerId === swipe.id) swipe = null;
            if (writing !== null && e.pointerId === writing) { writing = null; this.dockFollowPen?.(e.clientY); }
            if (quietTimer !== null) window.clearTimeout(quietTimer);
            quietTimer = window.setTimeout(() => { quietTimer = null; this.pagesHandleEl?.removeClass('is-quiet'); }, QUIET_MS);
        };
        this.registerDomEvent(window, 'pointerup', up);
        this.registerDomEvent(window, 'pointercancel', up);
    },
});
export type PagesHandleMethods = typeof pagesHandleMixin;
