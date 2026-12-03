import { App, Modal, Notice, setIcon } from 'obsidian';
import { formatNumber } from './expression';
import { Value, evaluateInput, formatPolar, isCx, isMat, valueToInput } from './values';
import { UNIT_GROUPS, convertUnits } from './units';
import { Exact, exactAbs, exactNegative, exactToText, recognizeExact } from './exact';

/** Calculator state lives with the plugin (history and variables survive closing the window). */
export interface CalcState {
    /** Whether the history panel next to the calculator is open. */
    historyOpen?: boolean;
    /** Position of the floating panel (px relative to the view) – remembered between openings. */
    pos?: { x: number; y: number };
    /** Tab: basic (small), scientific, or mini (only + − × ÷ and √, as small as possible – for the floating panel). */
    tab?: 'basic' | 'sci' | 'mini';
    /** The full tab to go back to from the mini calculator. */
    lastFullTab?: 'basic' | 'sci';
    /** Whether the unit converter is expanded (scientific tab). */
    unitsOpen?: boolean;
    unitGroup?: string;
    /** expr – the entry, result – result to display, ins – result to insert back (without the unit). */
    history: { expr: string; result: string; ins?: string; exact?: string }[];
    vars: Record<string, Value>;
    degrees: boolean;
    /** Results as decimals; by default (undefined) as fractions and roots where possible (√3/2). */
    decimal?: boolean;
    ans: Value;
}
export function newCalcState(): CalcState { return { history: [], vars: {}, degrees: false, ans: 0, tab: 'basic' }; }

type Key = string | [label: string, insert: string, title?: string];

// Basic: operations, powers, roots, trigonometry and logarithms – 5 columns × 6 rows.
const BASIC_KEYS: Key[] = [
    ['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['ln', 'ln('], ['log', 'log('],
    ['√', 'sqrt('], ['x²', '^2'], ['xʸ', '^'], ['(', '('], [')', ')'],
    '7', '8', '9', '÷', '⌫',
    '4', '5', '6', '×', 'C',
    '1', '2', '3', '-', ['π', 'pi'],
    '0', '.', ['ans', 'ans'], '+', '=',
];

// Scientific: extra functions above the regular keypad – 6 columns.
const SCI_KEYS: Key[] = [
    ['asin', 'asin('], ['acos', 'acos('], ['atan', 'atan('], ['sinh', 'sinh('], ['cosh', 'cosh('], ['tanh', 'tanh('],
    ['eˣ', 'exp('], ['10ˣ', '10^'], ['x⁻¹', '^(-1)'], ['|x|', 'abs('], ['n!', '!'], ['nCr', 'nCr(', 'Combinations nCr(n, r)'],
    ['i', 'i', 'Imaginary unit'], ['∠', '∠', 'Polar form: 10∠30'], ['°', '°', 'Degrees, e.g. 30°'], ['re', 're('], ['im', 'im('], ['arg', 'arg(', 'Angle of a complex number'],
    ['[', '[', 'Matrix: [1, 2; 3, 4]'], [']', ']'], [',', ','], [';', ';', 'Next matrix row'], ['det', 'det(', 'Determinant'], ['inv', 'inv(', 'Inverse matrix'],
    ['∫', 'int(', 'Integral: int(x^2, 0, 1)'], ['d/dx', 'der(', 'Derivative: der(x^3, 2)'], ['solve', 'solve(', 'Solve f(x) = 0: solve(x^2 - 2, 1)'], ['x', 'x', 'Variable for ∫, d/dx and solve'], ['e', 'e'], ['%', '%', 'Modulo'],
];

// Mini: a pocket calculator – 5 columns × 4 rows, "=" two rows tall in the last column (see .hw-calc-pad-mini).
// √ takes the root of the number before it (or of the one typed next).
const MINI_KEYS: Key[] = [
    '7', '8', '9', '÷', 'C',
    '4', '5', '6', '×', '⌫',
    '1', '2', '3', '-', '=',
    ['√', '√', 'Square root of the number'], '0', '.', '+',
];

/** Shared calculator UI: used in the dialog (command) and in the floating panel on the note. */
export class CalculatorCore {
    private input!: HTMLInputElement;
    private resultEl!: HTMLElement;
    private histEl!: HTMLElement;
    private modeBtn!: HTMLButtonElement;
    private exactBtn?: HTMLButtonElement;
    /** Where the cursor was when the entry lost focus (start, end) – null: at the end. */
    private caret: [number, number] | null = null;
    /** The last result shown, to draw it again when switching between exact and decimal. */
    private shown: { v: Value; text: string; src: string } | null = null;
    private histPane!: HTMLElement;
    private histBtn!: HTMLElement;
    private main!: HTMLElement;
    private sciEl!: HTMLElement;
    private unitsEl!: HTMLElement;
    private tabBtns: Record<'basic' | 'sci', HTMLElement> = {} as Record<'basic' | 'sci', HTMLElement>;

    constructor(private contentEl: HTMLElement, private st: CalcState, private noSoftKeyboard = false, private onLayout?: () => void) {}

    build() {
        if (this.st.tab === 'mini') { this.buildMini(); return; }
        const { contentEl } = this;
        contentEl.empty();
        contentEl.removeClass('hw-calc-mini');
        contentEl.addClass('hw-calc-row');
        const main = this.main = contentEl.createDiv({ cls: 'hw-calc-main' });

        // Bar: tabs + angle mode + copy + history (icons, so it takes little space).
        const top = main.createDiv({ cls: 'hw-calc-top' });
        const tabs = top.createDiv({ cls: 'hw-calc-tabs' });
        for (const [k, label] of [['basic', 'Basic'], ['sci', 'Scientific']] as const) {
            const b = tabs.createEl('button', { text: label, cls: 'hw-calc-tab' });
            b.onclick = () => this.setTab(k);
            this.tabBtns[k] = b;
        }
        top.createDiv({ cls: 'hw-calc-topspace' });
        this.modeBtn = top.createEl('button', { cls: 'hw-calc-mode' });
        this.modeBtn.setAttribute('aria-label', 'Angle unit (radians / degrees)');
        this.modeBtn.onclick = () => { this.st.degrees = !this.st.degrees; this.updateMode(); this.preview(); };
        const copy = top.createEl('button', { cls: 'hw-calc-icon' });
        setIcon(copy, 'copy');
        copy.setAttribute('aria-label', 'Copy result');
        copy.onclick = () => {
            const last = this.st.history[this.st.history.length - 1];
            const txt = this.resultEl.dataset.value ?? last?.result;
            if (txt) { void navigator.clipboard.writeText(txt); new Notice('Copied: ' + txt); }
        };
        this.histBtn = top.createEl('button', { cls: 'hw-calc-icon hw-calc-histbtn' });
        setIcon(this.histBtn, 'history');
        this.histBtn.setAttribute('aria-label', 'Show or hide the history');
        this.histBtn.onclick = () => this.setHistoryOpen(!this.st.historyOpen);

        this.input = main.createEl('input', { type: 'text', cls: 'hw-calc-input' });
        this.input.placeholder = '0';
        if (this.noSoftKeyboard) this.input.setAttribute('inputmode', 'none');
        this.buildResultRow(main);
        this.bindInput();

        // History panel next to the calculator (on the left, like the Windows calculator): scrolling list + clear.
        this.histPane = contentEl.createDiv({ cls: 'hw-calc-histpane' });
        const histInner = this.histPane.createDiv({ cls: 'hw-calc-histinner' });
        const histHead = histInner.createDiv({ cls: 'hw-calc-histhead' });
        histHead.createSpan({ text: 'History', cls: 'hw-calc-histtitle' });
        const clr = histHead.createEl('button', { cls: 'hw-calc-histclear' });
        setIcon(clr.createSpan(), 'trash-2');
        clr.createSpan({ text: ' Clear' });
        clr.setAttribute('aria-label', 'Clear history');
        clr.onclick = () => { this.st.history = []; this.drawHistory(); };
        this.histEl = histInner.createDiv({ cls: 'hw-calc-history' });
        this.histPane.addEventListener('pointerdown', (e) => e.stopPropagation());
        contentEl.insertBefore(this.histPane, main);

        // Scientific tab: extra functions + unit converter (above the regular keypad).
        this.sciEl = main.createDiv({ cls: 'hw-calc-sci' });
        const sciPad = this.sciEl.createDiv({ cls: 'hw-calc-pad hw-calc-pad6' });
        for (const k of SCI_KEYS) this.addKey(sciPad, k);
        const unitsBar = this.sciEl.createDiv({ cls: 'hw-calc-unitsbar' });
        const unitsToggle = unitsBar.createEl('button', { cls: 'hw-calc-unitsbtn' });
        setIcon(unitsToggle.createSpan(), 'ruler');
        unitsToggle.createSpan({ text: ' Unit converter' });
        this.unitsEl = this.sciEl.createDiv({ cls: 'hw-calc-units' });
        unitsToggle.onclick = () => { this.st.unitsOpen = !this.st.unitsOpen; this.updateTab(); };
        this.buildUnits();
        this.sciEl.createDiv({ cls: 'hw-calc-help', text: 'Examples: (3+4i)·2 · 10∠30 · [1,2;3,4]·[5;6] · int(x^2,0,1) · solve(x^2-2,1) · 100 km/h to m/s' });

        const pad = main.createDiv({ cls: 'hw-calc-pad' });
        for (const k of BASIC_KEYS) this.addKey(pad, k);

        this.input.addEventListener('input', () => this.preview());
        this.input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); this.commit(); }
            else if (e.key === 'ArrowUp') {
                const last = this.st.history[this.st.history.length - 1];
                if (last && !this.input.value) { this.input.value = last.expr; e.preventDefault(); }
            }
        });
        this.updateMode();
        this.updateExact();
        this.updateTab(false);
        this.drawHistory();
        this.setHistoryOpen(!!this.st.historyOpen, false);
    }

    /**
     * The mini calculator: a display (the entry with the result under it), the exact / decimal switch under the
     * display, the small keypad. No tabs and no history.
     */
    private buildMini() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.removeClass('hw-calc-row');
        contentEl.addClass('hw-calc-mini');
        const main = this.main = contentEl.createDiv({ cls: 'hw-calc-main' });
        const display = main.createDiv({ cls: 'hw-calc-display' });
        this.input = display.createEl('input', { type: 'text', cls: 'hw-calc-input' });
        this.input.placeholder = '0';
        if (this.noSoftKeyboard) this.input.setAttribute('inputmode', 'none');
        this.resultEl = display.createDiv({ cls: 'hw-calc-result' });
        const row = main.createDiv({ cls: 'hw-calc-minirow' });
        this.buildExactBtn(row);
        this.bindInput();
        const pad = main.createDiv({ cls: 'hw-calc-pad hw-calc-pad-mini' });
        for (const k of MINI_KEYS) this.addKey(pad, k);
        this.updateExact();
        this.input.addEventListener('input', () => this.preview());
        this.input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.commit(); } });
    }

    /** The result line: the exact / decimal switch on the left, the result on the right. */
    private buildResultRow(main: HTMLElement) {
        const row = main.createDiv({ cls: 'hw-calc-resrow' });
        this.buildExactBtn(row);
        this.resultEl = row.createDiv({ cls: 'hw-calc-result' });
    }

    /** The exact / decimal switch (a/b or 0.5). */
    private buildExactBtn(parent: HTMLElement) {
        const b = this.exactBtn = parent.createEl('button', { cls: 'hw-calc-mode hw-calc-exactbtn' });
        b.setAttribute('aria-label', 'Exact or decimal result');
        b.setAttribute('title', 'Exact or decimal result');
        b.addEventListener('mousedown', (e) => e.preventDefault());
        b.onclick = () => this.toggleExact();
    }

    /** Remembers the cursor of the entry, so the keys write where it was even after the entry lost focus. */
    private bindInput() {
        const el = this.input;
        const save = () => { this.caret = [el.selectionStart ?? el.value.length, el.selectionEnd ?? el.value.length]; };
        for (const ev of ['input', 'keyup', 'pointerup', 'select', 'blur']) el.addEventListener(ev, save);
    }

    /** The cursor (selection) in the entry: live while it has focus, otherwise the remembered one, by default at the end. */
    private sel(): [number, number] {
        const el = this.input, len = el.value.length;
        if (el.ownerDocument.activeElement === el) {
            const s = el.selectionStart ?? len;
            return [s, el.selectionEnd ?? s];
        }
        if (!this.caret) return [len, len];
        const s = Math.min(this.caret[0], len);
        return [s, Math.max(s, Math.min(this.caret[1], len))];
    }

    /** Puts the cursor at pos, shows it and remembers it. */
    private setCaret(pos: number) {
        this.focusInput();
        this.input.setSelectionRange(pos, pos);
        this.caret = [pos, pos];
    }

    /** Mini calculator √: in front of the number just typed, otherwise where the next number goes. */
    private root() {
        const el = this.input;
        const end = this.sel()[0];
        const m = /(\d+\.?\d*|\.\d+)$/.exec(el.value.slice(0, end));
        if (m && !(el.value.slice(0, end - m[0].length).endsWith('√'))) {
            this.setCaret(end - m[0].length);
            this.insert('√');
            this.setCaret(end + 1);
        } else if (!el.value.trim() && this.st.history.length > 0) this.insert('√ans');
        else this.insert('√');
    }

    private addKey(pad: HTMLElement, k: Key) {
        const [label, text, title] = typeof k === 'string' ? [k, k === '÷' ? '/' : k === '×' ? '*' : k, undefined] : k;
        const b = pad.createEl('button', { text: label });
        // the keys don't take the focus: the cursor stays visible in the entry, where it was
        b.addEventListener('mousedown', (e) => e.preventDefault());
        if (title) { b.setAttribute('aria-label', title); b.setAttribute('title', title); }
        if (label === '=') { b.addClass('mod-cta'); b.addClass('hw-calc-eq'); b.onclick = () => this.commit(); return; }
        if (label === '⌫') { b.addClass('hw-calc-op'); b.onclick = () => this.backspace(); return; }
        if (label === 'C') { b.addClass('hw-calc-op'); b.onclick = () => { this.input.value = ''; this.setCaret(0); this.preview(); }; return; }
        if (label === '√' && this.st.tab === 'mini') { b.addClass('hw-calc-op'); b.onclick = () => this.root(); return; }
        if ('+-×÷'.includes(label) && label.length === 1) {
            b.addClass('hw-calc-op');
            // mini calculator: an operation on an empty entry goes on from the last result, like a pocket calculator
            if (this.st.tab === 'mini') { b.onclick = () => this.insert(!this.input.value && this.st.history.length > 0 ? 'ans' + text : text); return; }
        }
        b.onclick = () => this.insert(text);
    }

    private setTab(tab: 'basic' | 'sci') {
        if (this.st.tab === tab) return;
        this.st.tab = tab;
        this.st.lastFullTab = tab;
        this.updateTab();
    }

    private updateTab(notify = true) {
        if (this.st.tab === 'mini') return;
        const tab = this.st.tab ?? 'basic';
        for (const k of ['basic', 'sci'] as const) this.tabBtns[k].toggleClass('is-active', k === tab);
        this.main.toggleClass('is-sci', tab === 'sci');
        this.sciEl.toggle(tab === 'sci');
        this.unitsEl.toggle(!!this.st.unitsOpen);
        if (notify) this.onLayout?.();
    }

    /** Unit converter: quantity, value, "from" and "to" unit. */
    private buildUnits() {
        const el = this.unitsEl;
        el.empty();
        const groupSel = el.createEl('select', { cls: 'hw-calc-ugroup' });
        for (const g of UNIT_GROUPS) groupSel.createEl('option', { value: g.name, text: g.name });
        const group = UNIT_GROUPS.find(g => g.name === this.st.unitGroup) ?? UNIT_GROUPS[0];
        groupSel.value = group.name;
        const row = el.createDiv({ cls: 'hw-calc-urow' });
        const val = row.createEl('input', { type: 'text', cls: 'hw-calc-uval' });
        val.value = '1';
        if (this.noSoftKeyboard) val.setAttribute('inputmode', 'decimal');
        const from = row.createEl('select');
        row.createSpan({ text: '→' });
        const to = row.createEl('select');
        for (const u of group.units) { from.createEl('option', { value: u, text: u.replace('^2', '²').replace('^3', '³') }); to.createEl('option', { value: u, text: u.replace('^2', '²').replace('^3', '³') }); }
        to.selectedIndex = Math.min(1, group.units.length - 1);
        const out = el.createDiv({ cls: 'hw-calc-uout' });
        const update = () => {
            const v = parseFloat(val.value.replace(',', '.'));
            if (isNaN(v)) { out.setText(''); delete out.dataset.value; return; }
            try {
                const r = formatNumber(convertUnits(v, from.value, to.value));
                out.setText(`= ${r} ${to.options[to.selectedIndex]?.text ?? to.value}`);
                out.dataset.value = r;
            } catch (e) { out.setText(e instanceof Error ? e.message : 'Error'); delete out.dataset.value; }
        };
        out.setAttribute('title', 'Insert into the calculator');
        out.onclick = () => { if (out.dataset.value) this.insert(out.dataset.value); };
        val.oninput = update; from.onchange = update; to.onchange = update;
        groupSel.onchange = () => { this.st.unitGroup = groupSel.value; this.buildUnits(); this.onLayout?.(); };
        update();
    }

    private setHistoryOpen(open: boolean, notify = true) {
        this.st.historyOpen = open;
        this.histPane.toggle(open);
        this.histBtn.toggleClass('is-active', open);
        if (open) this.histEl.scrollTop = this.histEl.scrollHeight;
        if (notify) this.onLayout?.();
    }

    focus() { this.input.focus(); }
    /** The entry has inputmode="none" on touch screens, so focusing it shows the cursor without the on-screen keyboard. */
    private focusInput() { this.input.focus({ preventScroll: true }); }

    private updateMode() { if (this.modeBtn) this.modeBtn.setText(this.st.degrees ? 'DEG' : 'RAD'); }
    private updateExact() { this.exactBtn?.setText(this.st.decimal ? '0.5' : 'a/b'); }

    private toggleExact() {
        this.st.decimal = !this.st.decimal;
        this.updateExact();
        if (this.shown) this.showResult(this.shown.v, this.shown.text, this.shown.src);
        this.drawHistory();
    }

    private insert(text: string) {
        const el = this.input;
        const [s, e] = this.sel();
        el.value = el.value.slice(0, s) + text + el.value.slice(e);
        this.setCaret(s + text.length);
        this.preview();
    }
    private backspace() {
        const el = this.input;
        const [s, e] = this.sel();
        if (s !== e) { el.value = el.value.slice(0, s) + el.value.slice(e); this.setCaret(s); }
        else if (s > 0) { el.value = el.value.slice(0, s - 1) + el.value.slice(s); this.setCaret(s - 1); }
        else this.setCaret(0);
        this.preview();
    }

    private ctx(vars: Record<string, Value>) {
        return { vars: { ...vars, ans: this.st.ans }, degrees: this.st.degrees };
    }

    /** Result on screen: a number, a complex number (also in polar form) or a matrix as a grid. */
    private showResult(v: Value, text: string, src: string) {
        const el = this.resultEl;
        el.empty();
        el.removeClass('is-error');
        el.removeClass('has-frac');
        el.dataset.value = text;
        this.shown = { v, text, src };
        if (isMat(v)) {
            const grid = el.createDiv({ cls: 'hw-calc-matrix' });
            grid.style.gridTemplateColumns = `repeat(${v.cols}, auto)`;
            for (const x of v.d) grid.createSpan({ text: formatNumber(x) });
            return;
        }
        const ex = this.st.decimal ? null : exactOf(v, src);
        if (ex) { el.createSpan({ text: '= ' }); renderExact(el, ex); el.toggleClass('has-frac', !!el.querySelector('.hw-calc-frac')); }
        else el.createSpan({ text: '= ' + text });
        if (isCx(v)) el.createDiv({ cls: 'hw-calc-polar', text: formatPolar(v, this.st.degrees) });
    }

    private preview() {
        const src = this.input.value;
        this.resultEl.removeClass('is-error');
        delete this.resultEl.dataset.value;
        this.shown = null;
        if (!src.trim()) { this.resultEl.empty(); return; }
        try {
            const r = evaluateInput(src, this.ctx({ ...this.st.vars }));
            this.showResult(r.value, r.text, src);
        } catch {
            this.resultEl.empty();   // errors don't get in the way while typing
        }
    }

    private commit() {
        const src = this.input.value.trim();
        if (!src) return;
        try {
            const c = this.ctx(this.st.vars);
            const r = evaluateInput(src, c);
            // An assignment goes into the calculator variables (without "ans").
            if (r.assigned) this.st.vars[r.assigned] = r.value;
            this.st.ans = r.value;
            const ex = exactOf(r.value, src);
            const exact = ex ? exactToText(ex) : undefined;
            this.st.history.push({ expr: src, result: r.assigned ? `${r.assigned} = ${r.text}` : r.text, ins: valueToInput(r.value), exact: exact && r.assigned ? `${r.assigned} = ${exact}` : exact });
            if (this.st.history.length > 100) this.st.history.shift();
            this.input.value = '';
            this.caret = null;
            if (this.st.tab === 'mini') this.input.placeholder = src;   // the calculation stays readable above its result
            this.showResult(r.value, r.text, src);
            this.drawHistory();
        } catch (e) {
            this.resultEl.empty();
            this.resultEl.addClass('is-error');
            this.resultEl.setText(e instanceof Error ? e.message : 'Error');
        }
        this.focusInput();
    }

    private drawHistory() {
        if (!this.histEl) return;
        this.histEl.empty();
        if (this.st.history.length === 0) {
            this.histEl.createDiv({ text: 'There\'s no history yet.', cls: 'hw-calc-histempty' });
            return;
        }
        for (const h of this.st.history) {
            const row = this.histEl.createDiv({ cls: 'hw-calc-hrow' });
            row.createDiv({ text: h.expr, cls: 'hw-calc-hexpr' });
            const shown = (!this.st.decimal && h.exact) || h.result;
            const res = row.createDiv({ text: /^[a-z_]\w* = /i.test(shown) ? shown : '= ' + shown, cls: 'hw-calc-hres' });
            row.onclick = () => this.insert(h.expr);
            res.onclick = (e) => {
                e.stopPropagation();
                // The result is inserted as a number (without the unit and without "a = ").
                this.insert(h.ins ?? h.result.replace(/^[a-z_]\w* = /i, ''));
            };
        }
        this.histEl.scrollTop = this.histEl.scrollHeight;
    }
}

/** Exact form of a real result – not for an entry that is just a number (0.5 stays 0.5) nor for a unit conversion. */
function exactOf(v: Value, src: string): Exact | null {
    if (typeof v !== 'number') return null;
    const expr = src.replace(/^\s*[A-Za-z_]\w*\s*=(?!=)/, '').trim();
    if (/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(expr) || /\bto\b|\bin\b/.test(expr)) return null;
    return recognizeExact(v);
}

/** Draws an exact value: √ with a bar over the number and a real (horizontal) fraction bar. */
function renderExact(parent: HTMLElement, e: Exact) {
    const box = parent.createSpan({ cls: 'hw-calc-exact' });
    if (exactNegative(e)) box.createSpan({ text: '−' });
    const p = exactAbs(e);
    const numerator = (into: HTMLElement) => {
        const term = (t: HTMLElement) => {
            const b = Math.abs(p.b);
            if (p.pi) { t.appendText((b === 1 ? '' : b) + 'π'); return; }
            if (p.rad === 1) { t.appendText(String(b)); return; }
            if (b !== 1) t.appendText(String(b));
            const r = t.createSpan({ cls: 'hw-calc-sqrt' });
            r.createSpan({ text: '√', cls: 'hw-calc-sqrt-sign' });
            r.createSpan({ text: String(p.rad), cls: 'hw-calc-rad' });
        };
        if (p.a === 0) { term(into); return; }
        if (p.a < 0 && p.b > 0) { term(into); into.appendText(' − ' + -p.a); return; }
        into.appendText(String(p.a) + (p.b < 0 ? ' − ' : ' + '));
        term(into);
    };
    if (p.den === 1) { numerator(box); return; }
    const frac = box.createSpan({ cls: 'hw-calc-frac' });
    numerator(frac.createSpan({ cls: 'hw-calc-frac-num' }));
    frac.createSpan({ text: String(p.den), cls: 'hw-calc-frac-den' });
}

export class CalculatorModal extends Modal {
    private wasMini = false;
    constructor(app: App, private st: CalcState) { super(app); }
    onOpen() {
        this.contentEl.addClass('hw-calc-modal');
        this.titleEl.setText('Calculator');
        // the dialog always shows the full calculator (the mini one is for the floating panel)
        if (this.st.tab === 'mini') { this.wasMini = true; this.st.tab = this.st.lastFullTab ?? 'basic'; }
        const core = new CalculatorCore(this.contentEl, this.st);
        core.build();
        window.setTimeout(() => core.focus(), 30);
    }
    onClose() {
        this.contentEl.empty();
        if (this.wasMini) { if (this.st.tab !== 'mini') this.st.lastFullTab = this.st.tab; this.st.tab = 'mini'; }
    }
}
