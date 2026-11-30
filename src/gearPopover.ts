/**
 * The ⚙ options of the dialogs (Insert solid, Insert circuit): a small panel above the ⚙ button with rows of
 * segmented buttons. It closes on a tap outside it or on the button; every change redraws it.
 */
export interface GearRows {
    /** A titled row of segmented buttons: `[value, label, tooltip?]`. */
    seg<T>(title: string, items: [T, string, string?][], cur: T, set: (v: T) => void): void;
    /** An On / Off row. */
    onOff(title: string, value: boolean, set: (v: boolean) => void, tip?: string): void;
    /** A line of help text. */
    note(text: string): void;
}

export class GearPopover {
    private pop: HTMLElement | null = null;

    /** `host`: the element the panel is placed in (positioned); `fill` adds the rows; `changed` runs after a change. */
    constructor(private host: HTMLElement, private btn: HTMLElement, private fill: (rows: GearRows) => void, private changed: () => void = () => {}) {
        btn.addEventListener('click', () => this.toggle());
    }

    get isOpen() { return !!this.pop; }
    toggle() { if (this.pop) this.close(); else this.open(); }

    open() {
        if (this.pop) return;
        const pop = this.host.createDiv({ cls: 'hw-gear-pop' });
        this.pop = pop;
        this.btn.addClass('is-active');
        this.refresh();
        // above the ⚙ button, kept inside the host
        const cr = this.host.getBoundingClientRect(), br = this.btn.getBoundingClientRect();
        const left = Math.max(0, Math.min(cr.width - pop.offsetWidth - 4, br.left - cr.left));
        pop.style.left = `${left}px`;
        pop.style.bottom = `${cr.bottom - br.top + 6}px`;
        activeDocument.addEventListener('pointerdown', this.outside, true);
    }

    close() {
        this.pop?.remove();
        this.pop = null;
        this.btn.removeClass('is-active');
        activeDocument.removeEventListener('pointerdown', this.outside, true);
    }

    /** Redraws the rows (after a change made elsewhere, e.g. the view turned by dragging). */
    refresh() {
        const pop = this.pop;
        if (!pop) return;
        pop.empty();
        const after = () => { this.refresh(); this.changed(); };
        const rows: GearRows = {
            seg: (title, items, cur, set) => {
                pop.createDiv({ cls: 'hw-solid-sub', text: title });
                const row = pop.createDiv({ cls: 'hw-solid-seg' });
                for (const [v, label, tip] of items) {
                    const b = row.createEl('button', { text: label, attr: tip ? { title: tip } : {} });
                    b.toggleClass('is-active', v === cur);
                    b.onclick = () => { set(v); after(); };
                }
            },
            onOff: (title, value, set, tip) => rows.seg(title, [[true, 'On', tip], [false, 'Off', tip]], value, set),
            note: (text) => { pop.createDiv({ cls: 'hw-plot-help', text }); },
        };
        this.fill(rows);
    }

    private outside = (e: PointerEvent) => {
        const t = e.target as Node;
        if (this.pop?.contains(t) || this.btn.contains(t)) return;
        this.close();
    };
}
