import { setIcon } from 'obsidian';
import { defineMixin } from './mixin';
import { CalculatorCore } from '../math/calculator';

/** The mini calculator fades while you write next to it, and comes back this long after the pen is lifted. */
const FADE_BACK_MS = 1000;

/** Floating calculator: a panel on the note that can be dragged anywhere. */
export const calcPanelMixin = defineMixin({
    /**
     * `mode`: 'mini' opens (or switches to) the mini calculator, 'basic' the basic one (not scientific), 'full' the full
     * one as it was last; none = toggle as it was. An open calculator in the asked mode closes. `at`: a point on the
     * screen to open it at (the radial menu's center – kept inside the view).
     */
    toggleCalculator(mode?: 'mini' | 'basic' | 'full', at?: { x: number; y: number }) {
        const st = this.plugin.calcState;
        if (this.calcPanelEl) {
            const isMini = st.tab === 'mini';
            if (!mode || (mode === 'mini') === isMini) { this.closeCalculator(); return; }
            this.closeCalculator();
        }
        if (mode === 'mini') { if (st.tab !== 'mini') st.lastFullTab = st.tab === 'sci' ? 'sci' : 'basic'; st.tab = 'mini'; }
        else if (mode === 'basic') { st.tab = 'basic'; st.lastFullTab = 'basic'; }
        else if (mode === 'full' && st.tab === 'mini') st.tab = st.lastFullTab ?? 'basic';
        const mini = st.tab === 'mini';
        const host = this.contentEl;
        const panel = host.createDiv({ cls: 'hw-calc-float' });
        panel.toggleClass('is-mini', mini);
        this.calcPanelEl = panel;
        panel.addEventListener('pointerdown', (e) => e.stopPropagation());
        panel.addEventListener('wheel', (e) => e.stopPropagation());

        const head = panel.createDiv({ cls: 'hw-calc-float-head' });
        if (!mini) head.createSpan({ text: 'Calculator', cls: 'hw-calc-float-title' });
        // switch between the mini and the full calculator (same history, same place)
        const sw = head.createEl('button', { cls: 'hw-calc-float-switch' });
        setIcon(sw, mini ? 'maximize-2' : 'minimize-2');
        sw.setAttribute('aria-label', mini ? 'Full calculator' : 'Mini calculator (+ − × ÷ √)');
        sw.setAttribute('title', sw.getAttribute('aria-label') ?? '');
        sw.addEventListener('pointerdown', (e) => e.stopPropagation());
        sw.onclick = () => this.toggleCalculator(mini ? 'full' : 'mini');
        const close = head.createEl('button', { text: '×', cls: 'hw-calc-float-close' });
        close.setAttribute('aria-label', 'Close calculator');
        close.addEventListener('pointerdown', (e) => e.stopPropagation());
        close.onclick = () => this.closeCalculator();
        const body = panel.createDiv({ cls: 'hw-calc-float-body' });
        const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
        // Opening / closing the history (on the left): the calculator stays in place and the panel grows to the left.
        let lastW = 0;
        const core = new CalculatorCore(body, st, coarse, () => {
            const w = panel.offsetWidth;
            if (st.pos) place(st.pos.x - (w - lastW), st.pos.y);
            lastW = panel.offsetWidth;
        });
        core.build();

        // Position: remembered, or the top-right corner of the view (below the toolbar).
        const place = (x: number, y: number) => {
            const hw = host.clientWidth, hh = host.clientHeight;
            const px = Math.max(0, Math.min(hw - panel.offsetWidth, x));
            const py = Math.max(0, Math.min(hh - 40, y));
            panel.style.left = px + 'px';
            panel.style.top = py + 'px';
            st.pos = { x: px, y: py };
        };
        if (at) {
            const hr = host.getBoundingClientRect();
            place(at.x - hr.left - panel.offsetWidth / 2, at.y - hr.top - Math.min(panel.offsetHeight / 2, 60));
        } else if (st.pos) place(st.pos.x, st.pos.y);
        else place(host.clientWidth - panel.offsetWidth - 16, 60);
        lastW = panel.offsetWidth;

        // Dragging by the header.
        let drag: { dx: number; dy: number; id: number } | null = null;
        head.addEventListener('pointerdown', (e: PointerEvent) => {
            if ((e.target as HTMLElement).closest('button')) return;
            const r = panel.getBoundingClientRect();
            drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId };
            head.setPointerCapture(e.pointerId);
            e.preventDefault();
        });
        head.addEventListener('pointermove', (e: PointerEvent) => {
            if (!drag || e.pointerId !== drag.id) return;
            const hr = host.getBoundingClientRect();
            place(e.clientX - hr.left - drag.dx, e.clientY - hr.top - drag.dy);
        });
        const end = (e: PointerEvent) => { if (drag && e.pointerId === drag.id) drag = null; };
        head.addEventListener('pointerup', end);
        head.addEventListener('pointercancel', end);
        if (!coarse) core.focus();
        if (mini) this.bindCalcFade(panel);
        this.updateCalcButton();
    },

    /** Mini calculator: faded while writing on the page, back when the pen is lifted or comes over it. */
    bindCalcFade(panel: HTMLElement) {
        const area = this.scrollArea;
        if (!area) return;
        let timer: number | null = null;
        const down = (e: PointerEvent) => {
            if (panel.contains(e.target as Node)) return;
            if (timer !== null) { window.clearTimeout(timer); timer = null; }
            panel.addClass('is-faded');
        };
        const up = () => {
            if (timer !== null) window.clearTimeout(timer);
            timer = window.setTimeout(() => { timer = null; panel.removeClass('is-faded'); }, FADE_BACK_MS);
        };
        const over = () => { if (timer !== null) { window.clearTimeout(timer); timer = null; } panel.removeClass('is-faded'); };
        area.addEventListener('pointerdown', down, true);
        window.addEventListener('pointerup', up, true);
        window.addEventListener('pointercancel', up, true);
        panel.addEventListener('pointerenter', over);
        this.calcFadeOff = () => {
            if (timer !== null) window.clearTimeout(timer);
            area.removeEventListener('pointerdown', down, true);
            window.removeEventListener('pointerup', up, true);
            window.removeEventListener('pointercancel', up, true);
        };
    },

    closeCalculator() {
        this.calcFadeOff?.();
        this.calcFadeOff = null;
        if (this.calcPanelEl) { this.calcPanelEl.remove(); this.calcPanelEl = null; }
        this.updateCalcButton();
    },

    updateCalcButton() {
        this.calcBtn?.toggleClass('active', !!this.calcPanelEl);
    },
});
export type CalcPanelMethods = typeof calcPanelMixin;
