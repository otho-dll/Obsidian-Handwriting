import { defineMixin } from './mixin';
import { keyCombo } from '../keys';
import { INERTIA_TAU_MS } from '../constants';

/** Scrolling, zooming, finger gestures, mouse wheel and inertia. */
export const navigationMixin = defineMixin({
    // --- FIT TO WIDTH ---
    scheduleRedrawAfterZoom() {
        if (this.redrawTimer !== null) window.clearTimeout(this.redrawTimer);
        this.redrawTimer = window.setTimeout(() => {
            this.redrawTimer = null;
            this.resizeAndRedrawAll();
        }, 150);
    },

    // Page (or the pair of pages in the two-page view) across the full view width (centered), keeping the page you're looking at.
    fitToWidth() {
        if (!this.scrollArea) return;
        this.stopInertia();
        const vw = this.scrollArea.clientWidth;
        // Page in the middle of the view (before the zoom change)
        const idx = this.pageIndexAtViewCenter();
        const L = this.layoutNow();
        // Two-page view: the whole column (a pair), also when the current page sits alone in its row.
        const rowW = this.twoUp ? L.w : (L.rows[L.row[idx]]?.w ?? this.pageW(idx));
        const z = Math.max(0.4, Math.min(4, (vw - 24) / rowW));
        const top = this.pageTop(idx);
        this.currentZoom = z;
        this.pagePositionY = -(top - 10) * z + this.topInset;
        this.pagePositionX = (vw - this.wrapperW() * z) / 2;   // pages are centered in the column
        this.activePageIndex = idx;
        this.applyManualZoom();
        this.scheduleRedrawAfterZoom();
    },

    /** Changes the zoom so the center of the view stays at the same place in the note. */
    zoomKeepingCenter(z: number) {
        if (!this.scrollArea) return;
        this.stopInertia();
        const vw = this.scrollArea.clientWidth, vh = this.scrollArea.clientHeight;
        const old = this.currentZoom;
        const cx = (vw / 2 - this.pagePositionX) / old, cy = (vh / 2 - this.pagePositionY) / old;
        z = Math.max(0.4, Math.min(4, z));
        this.currentZoom = z;
        this.pagePositionX = vw / 2 - cx * z;
        this.pagePositionY = vh / 2 - cy * z;
        this.applyManualZoom();
        this.scheduleRedrawAfterZoom();
    },

    // --- MOUSE WHEEL ---
    setupWheel(target: HTMLElement) {
        this.registerDomEvent(target, 'wheel', (e: WheelEvent) => {
            e.preventDefault();
            this.lastActivityAt = performance.now();
            this.stopInertia();
            const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? target.clientHeight : 1;
            const dx = e.deltaX * unit;
            const dy = e.deltaY * unit;

            if (e.ctrlKey || e.metaKey) {
                // Zoom around the cursor
                const newZoom = Math.max(0.4, Math.min(4.0, this.currentZoom * Math.exp(-dy * 0.002)));
                const factor = newZoom / this.currentZoom;
                const rect = target.getBoundingClientRect();
                const ox = e.clientX - rect.left;
                const oy = e.clientY - rect.top;
                this.pagePositionX = ox - (ox - this.pagePositionX) * factor;
                this.pagePositionY = oy - (oy - this.pagePositionY) * factor;
                this.currentZoom = newZoom;
                this.zoomGesture = true;
                this.applyManualZoom();
                if (this.redrawTimer !== null) window.clearTimeout(this.redrawTimer);
                this.redrawTimer = window.setTimeout(() => {
                    this.redrawTimer = null;
                    this.zoomGesture = false;
                    this.resizeAndRedrawAll();
                }, 150);
            } else if (e.shiftKey) {
                this.pagePositionX -= dy || dx;
                this.applyManualZoom();
            } else {
                this.pagePositionX -= dx;
                this.pagePositionY -= dy;
                this.applyManualZoom();
            }
        }, { passive: false });
    },

    // --- MOUSE / HAND PANNING ---
    /**
     * Dragging the page with the mouse: the middle button, the left button while the pan key (default Space) is held,
     * or the Hand tool (mouse or pen). Capture phase on the scroll area, so the page canvas never sees the press.
     */
    setupMousePan(target: HTMLElement) {
        let keyDown = false;
        let pan: { id: number; x: number; y: number } | null = null;
        const typing = (e: Event) => !!(e.target as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"]');
        const syncCursor = () => {
            target.toggleClass('hw-pan-ready', keyDown || this.currentTool === 'hand');
            target.toggleClass('hw-panning', !!pan);
        };
        this.syncPanCursor = syncCursor;

        // the radial menu key (Settings → Mouse and keyboard): opens the ring at the mouse pointer. It works without
        // clicking the note first: listened for on the window; the note under the pointer takes it, else the active one.
        const win = this.contentEl.ownerDocument.defaultView ?? window;
        this.registerDomEvent(target, 'pointerenter', () => { this.contentEl.addClass('hw-pointer-in'); });
        this.registerDomEvent(target, 'pointerleave', () => { this.contentEl.removeClass('hw-pointer-in'); });
        this.registerDomEvent(win, 'keydown', (e: KeyboardEvent) => {
            const rk = this.plugin.settings.radialKey;
            if (!rk || e.repeat || e.isComposing || typing(e) || keyCombo(e) !== rk) return;
            if (!this.contentEl.isConnected || this.contentEl.offsetParent === null) return;   // a tab in the background
            const doc = this.contentEl.ownerDocument;
            if (doc.querySelector('.modal-container')) return;   // a dialog / the settings are open
            const over = this.contentEl.hasClass('hw-pointer-in');
            if (!over && (doc.querySelector('.hw-pointer-in') || this.app.workspace.getMostRecentLeaf() !== this.leaf)) return;
            e.preventDefault();
            e.stopPropagation();
            this.openRadialAtPointer();
        }, { capture: true });
        this.registerDomEvent(this.contentEl, 'keydown', (e: KeyboardEvent) => {
            const key = this.plugin.settings.panKey;
            if (!key || e.code !== key || typing(e) || e.ctrlKey || e.metaKey) return;
            if (key === 'Space') e.preventDefault();   // no button "click", no page scroll
            if (!keyDown) { keyDown = true; syncCursor(); }
        });
        this.registerDomEvent(activeDocument, 'keyup', (e: KeyboardEvent) => {
            if (keyDown && e.code === this.plugin.settings.panKey) { keyDown = false; syncCursor(); }
        });
        this.registerDomEvent(window, 'blur', () => { if (keyDown) { keyDown = false; syncCursor(); } });

        const startsPan = (e: PointerEvent) => {
            if (e.pointerType === 'mouse') {
                if (e.button === 1) return this.plugin.settings.middleMousePan;
                if (e.button === 0) return keyDown || this.currentTool === 'hand';
                return false;
            }
            return e.pointerType === 'pen' && e.button === 0 && this.currentTool === 'hand';
        };
        this.registerDomEvent(target, 'pointerdown', (e: PointerEvent) => {
            if (pan || !startsPan(e)) return;
            // only presses on the note itself (not on the pages panel, calculator or other floating panels)
            const t = e.target as HTMLElement | null;
            if (t && t !== target && !this.pagesWrapper.contains(t) && !t.closest('.hw-edge')) return;
            e.preventDefault();       // also blocks the browser's middle-button autoscroll
            e.stopPropagation();
            this.stopInertia();
            pan = { id: e.pointerId, x: e.clientX, y: e.clientY };
            try { target.setPointerCapture(e.pointerId); } catch { /* the pointer is already gone */ }
            this.lastActivityAt = performance.now();
            syncCursor();
        }, { capture: true });
        this.registerDomEvent(target, 'pointermove', (e: PointerEvent) => {
            if (!pan || e.pointerId !== pan.id) return;
            e.preventDefault();
            e.stopPropagation();
            this.pagePositionX += e.clientX - pan.x;
            this.pagePositionY += e.clientY - pan.y;
            pan.x = e.clientX; pan.y = e.clientY;
            this.lastActivityAt = performance.now();
            this.applyManualZoom();
        }, { capture: true });
        const end = (e: PointerEvent) => {
            if (!pan || e.pointerId !== pan.id) return;
            e.stopPropagation();
            pan = null;
            if (target.hasPointerCapture(e.pointerId)) target.releasePointerCapture(e.pointerId);
            syncCursor();
            this.resizeAndRedrawAll();
        };
        this.registerDomEvent(target, 'pointerup', end, { capture: true });
        this.registerDomEvent(target, 'pointercancel', end, { capture: true });
        // Middle click must not open links / paste (Linux) after a pan.
        this.registerDomEvent(target, 'auxclick', (e: MouseEvent) => { if (e.button === 1) e.preventDefault(); });
        this.registerDomEvent(target, 'mousedown', (e: MouseEvent) => { if (e.button === 1 && this.plugin.settings.middleMousePan) e.preventDefault(); }, { capture: true });
    },

    /** Space covered by the tool dock at the top. A view resting at the top moves down with it (and back up). */
    setTopInset(v: number) {
        v = Math.max(0, Math.round(v));
        const old = this.topInset;
        if (v === old) return;
        const atTop = this.pagePositionY >= 20 + old - 1;
        this.topInset = v;
        if (atTop) this.pagePositionY += v - old;
        this.applyManualZoom();
    },

    // --- SCROLL INERTIA ---
    stopInertia() {
        if (this.inertiaRaf !== null) {
            window.cancelAnimationFrame(this.inertiaRaf);
            this.inertiaRaf = null;
        }
    },

    // vx, vy in screen pixels per millisecond; speed decays exponentially and stops at the document edge.
    startInertia(vx: number, vy: number) {
        this.stopInertia();
        let last = performance.now();
        const step = (now: number) => {
            const dt = Math.min(48, Math.max(1, now - last));
            last = now;
            const wantX = this.pagePositionX + vx * dt;
            const wantY = this.pagePositionY + vy * dt;
            this.pagePositionX = wantX;
            this.pagePositionY = wantY;
            this.applyManualZoom();
            // If the view limits undid the shift (document edge), stop that axis.
            if (Math.abs(this.pagePositionX - wantX) > 0.5) vx = 0;
            if (Math.abs(this.pagePositionY - wantY) > 0.5) vy = 0;
            const k = Math.exp(-dt / INERTIA_TAU_MS);
            vx *= k;
            vy *= k;
            if (Math.hypot(vx, vy) < 0.02) {
                this.inertiaRaf = null;
                return;
            }
            this.inertiaRaf = window.requestAnimationFrame(step);
        };
        this.inertiaRaf = window.requestAnimationFrame(step);
    },

    /**
     * Applies the current zoom / position. Only the clamping, the CSS transform and moving the current-page frame
     * happen at once (cheap); everything else (choosing the current page, edge shadows, canvas windows, position memory) runs once per frame – touch and
     * pen report 120–240 events per second, and each of those steps reads the layout.
     */
    applyManualZoom() {
        if (!this.pagesWrapper || !this.scrollArea) return;

        const viewportWidth = this.scrollArea.clientWidth;
        const viewportHeight = this.scrollArea.clientHeight;
        // (DOM writes happen once per frame in afterViewChange, so this read rarely has to recompute the layout)
        const wrapperH = this.pagesWrapper.clientHeight;
        // Hidden view (background tab, switching notes): it has size 0 and pages have height 0. Recomputing the position
        // in this state "clamped" it to the start of the note – so we don't touch anything then.
        if (viewportWidth === 0 || viewportHeight === 0 || wrapperH === 0) return;

        const scaledWidth = this.wrapperW() * this.currentZoom;
        const scaledHeight = wrapperH * this.currentZoom;

        const marginX = 20;
        const marginY = 20;

        if (scaledWidth + marginX * 2 <= viewportWidth) {
            this.pagePositionX = (viewportWidth - scaledWidth) / 2;
        } else {
            // Zoomed in (the page is wider than the view): the page can be pushed further sideways, so its edge can be
            // brought towards the middle of the screen – writing at the edge of the page without an awkward hand position.
            // The extra room grows with the zoom (none at "fit width") up to 40 % of the view width.
            const extraX = Math.min(viewportWidth * 0.4, Math.max(0, scaledWidth - viewportWidth));
            const minX = viewportWidth - scaledWidth - marginX - extraX;
            const maxX = marginX + extraX;
            this.pagePositionX = Math.max(minX, Math.min(maxX, this.pagePositionX));
        }

        // The floating tool dock covers the top of the view: the note can't be pushed under it at the top.
        const inset = this.topInset;
        if (scaledHeight + marginY * 2 <= viewportHeight - inset) {
            this.pagePositionY = inset + (viewportHeight - inset - scaledHeight) / 2;
        } else {
            const minY = viewportHeight - scaledHeight - marginY;
            const maxY = marginY + inset;
            this.pagePositionY = Math.max(minY, Math.min(maxY, this.pagePositionY));
        }

        this.pagesWrapper.style.transform = `translate(${this.pagePositionX}px, ${this.pagePositionY}px) scale(${this.currentZoom})`;
        this.layoutVersion++;   // pointer -> page coordinates must use the new position right away
        // The current-page frame and indicator move together with the pages (in the same frame, no trailing).
        this.positionCurrentFrame();
        if (this.currentPageIdx >= 0) this.placePageIndicator(this.currentPageIdx);
        // While the view moves the page column is its own compositor layer (moving = no repaint). The hint is removed
        // shortly after the movement stops, so the pages are drawn sharp again at the final zoom.
        if (!this.movingClassOn) { this.pagesWrapper.addClass('hw-moving'); this.movingClassOn = true; }
        if (this.movingTimer !== null) window.clearTimeout(this.movingTimer);
        this.movingTimer = window.setTimeout(() => {
            this.movingTimer = null;
            this.movingClassOn = false;
            this.pagesWrapper?.removeClass('hw-moving');
        }, 250);
        if (this.viewRaf === null) this.viewRaf = window.requestAnimationFrame(() => { this.viewRaf = null; this.afterViewChange(); });
    },

    /** The part of applyManualZoom that runs once per frame (see there). */
    afterViewChange() {
        if (!this.pagesWrapper || !this.scrollArea) return;
        const viewportWidth = this.scrollArea.clientWidth;
        const viewportHeight = this.scrollArea.clientHeight;
        const wrapperH = this.pagesWrapper.clientHeight;
        if (viewportWidth === 0 || viewportHeight === 0 || wrapperH === 0) return;
        const z = this.currentZoom;
        const scaledWidth = this.wrapperW() * z;
        const scaledHeight = wrapperH * z;
        // Canvas windows first (layout reads), then the DOM writes below.
        this.updateVirtualization();
        this.scrollArea.style.setProperty('--hw-zoom', String(z));
        // "Continues" hints: a shadow on the side where there is more content.
        const eps = 2;
        const more = {
            left: this.pagePositionX < -eps,
            right: this.pagePositionX + scaledWidth > viewportWidth + eps,
            top: this.pagePositionY < -eps,
            bottom: this.pagePositionY + scaledHeight > viewportHeight + eps,
        };
        for (const k of ['top', 'right', 'bottom', 'left'] as const) this.edgeEls[k]?.toggleClass('hw-edge-on', more[k]);
        // The hints cover only the pages of the row at that edge (not the app background next to them).
        const fit = (el: HTMLElement | undefined, r: number) => {
            const row = this.layoutNow().rows[r];
            if (!el || !row) return;
            const x0 = Math.max(0, this.pagePositionX + row.x * z);
            const x1 = Math.min(viewportWidth, this.pagePositionX + (row.x + row.w) * z);
            el.style.left = `${x0}px`;
            el.style.width = `${Math.max(0, x1 - x0)}px`;
        };
        if (more.top) fit(this.edgeEls.top, this.rowAtWrapperY(-this.pagePositionY / z));
        if (more.bottom) fit(this.edgeEls.bottom, this.rowAtWrapperY((viewportHeight - this.pagePositionY) / z));
        for (const k of ['left', 'right'] as const) {
            const el = this.edgeEls[k];
            if (!el || !more[k]) continue;
            el.style.top = `${Math.max(0, this.pagePositionY)}px`;
            el.style.bottom = `${Math.max(0, viewportHeight - (this.pagePositionY + scaledHeight))}px`;
        }
        this.refreshZoomButton();
        this.updateCurrentPage();
        this.posTrack();
    },

    // Should the touch be ignored (a palm resting on the screen)?
    /**
     * Whether the touch is a palm. `second` = the second finger of a gesture: the contact size isn't checked (the thumb
     * can be wide when zooming, and the palm is cut off anyway by the three-contact rule and gesture recognition in touch.ts).
     */
    shouldRejectTouch(e: PointerEvent, second = false): boolean {
        const st = this.plugin.settings;
        if (st.palmRejection === 'off') return false;
        if (st.palmRejection === 'strict') return true;
        if (performance.now() - this.lastPenAt < st.palmPenTimeout) return true;
        if (!second && st.palmContactSize > 0 && Math.max(e.width || 0, e.height || 0) > st.palmContactSize) return true;
        return false;
    },
});
export type NavigationMethods = typeof navigationMixin;
