import { defineMixin } from './mixin';
import { Menu, Notice, Platform } from 'obsidian';
import { MENU_LAYOUT, QUICK_ACTIONS, quickAction } from '../quickActions';

/** One action of the ⋯ menu. `id`: the quick action behind it (for its Obsidian menu icon). */
export interface ActionItem {
    id: string;
    title: string;
    checked: boolean;
    run: () => void;
}

export const menusMixin = defineMixin({
    /** Whether an action appears in the menus on this device. */
    actionVisible(id: string): boolean {
        const a = quickAction(id);
        return !!a && (!a.windowsOnly || Platform.isWin);
    },

    /**
     * Items for the actions `ids` that are not on the toolbar already; `anchor` is where panels opened by an action
     * (zoom, contents) attach.
     */
    actionItems(ids: string[], anchor: () => HTMLElement | undefined): ActionItem[] {
        const onBar = new Set(this.plugin.settings.quickActions);
        const out: ActionItem[] = [];
        for (const id of ids) {
            const a = quickAction(id);
            if (!a || !this.actionVisible(id) || onBar.has(id)) continue;
            const title = id === 'zoom' ? `Zoom (${Math.round(this.currentZoom * 100)}%)…` : a.title;
            const checked = id === 'calculator' ? !!this.calcPanelEl : id === 'pages' ? !!this.pagesPanelEl : false;
            out.push({
                id, title, checked,
                run: () => {
                    // panels that open next to a button wait until the menu has gone (its closing tap would close them)
                    if (id === 'zoom' || id === 'circuitel') window.setTimeout(() => this.runQuickAction(id, anchor()), 30);
                    else this.runQuickAction(id, anchor());
                },
            });
        }
        return out;
    },

    /** Shows a menu right below the toolbar (not over it), aligned to the button. */
    showMenuBelow(menu: Menu, anchor: HTMLElement) {
        const tb = this.contentEl.querySelector<HTMLElement>('.hw-toolbar');
        const r = anchor.getBoundingClientRect();
        // (a button in the tool dock or in a submenu sits below the toolbar – then the menu opens below the button)
        const y = Math.max(tb ? tb.getBoundingClientRect().bottom : 0, r.bottom) + 2;
        // Button in the right half of the window: menu aligned to its right edge (opens to the left),
        // in the left half – to the left edge. Previously a wide menu was pushed far away from the button.
        if (r.left + r.width / 2 > window.innerWidth / 2) menu.showAtPosition({ x: r.right, y, left: true });
        else menu.showAtPosition({ x: Math.max(8, r.left), y });
    },

    /** "More" menu: flat, no submenus. */
    showMoreMenu(anchorEl: HTMLElement) {
        const st = this.plugin.settings;
        const change = (apply: () => void) => { apply(); void this.plugin.saveSettings(); this.plugin.refreshViews(); };
        const menu = new Menu();

        // Buttons moved from the toolbar to this menu (Settings → Toolbar).
        const hidden = new Set(st.toolbarHidden);
        const tool = (id: string, title: string, icon: string, t: 'eraser' | 'highlighter' | 'lasso' | 'shape' | 'fill' | 'hand') => {
            if (!hidden.has(id)) return false;
            menu.addItem(i => i.setTitle(title).setIcon(icon).setChecked(this.currentTool === t).onClick(() => {
                this.setTool?.(t);
                if (t === 'shape') window.setTimeout(() => this.openShapeOptions?.(anchorEl), 30);
            }));
            return true;
        };
        let any = false;
        any = tool('hand', 'Hand (move the page)', 'hand', 'hand') || any;
        any = tool('eraser', 'Eraser', 'eraser', 'eraser') || any;
        any = tool('highlighter', 'Highlighter', 'highlighter', 'highlighter') || any;
        any = tool('lasso', 'Select', 'lasso', 'lasso') || any;
        any = tool('shapes', 'Shapes…', 'shapes', 'shape') || any;
        any = tool('fill', 'Bucket fill', 'paint-bucket', 'fill') || any;
        if (hidden.has('undo')) {
            menu.addItem(i => i.setTitle('Undo').setIcon('undo-2').setDisabled(this.undoStack.length === 0).onClick(() => this.undo()));
            menu.addItem(i => i.setTitle('Redo').setIcon('redo-2').setDisabled(this.redoStack.length === 0).onClick(() => this.redo()));
            any = true;
        }

        // Extra actions: the menu only has what is NOT on the toolbar as a shortcut (Settings → Toolbar).
        const onBar = new Set(st.quickActions);
        for (const g of MENU_LAYOUT.classic) {
            const items = this.actionItems(g.filter(id => !onBar.has(id)), () => anchorEl);
            if (items.length === 0) continue;
            if (any) menu.addSeparator();
            any = true;
            for (const it of items) menu.addItem(i => {
                i.setTitle(it.title).setIcon(quickAction(it.id)?.menuIcon ?? 'circle').onClick(it.run);
                if (it.checked) i.setChecked(true);
            });
        }
        if (any) menu.addSeparator();
        menu.addItem(i => i.setTitle('Pen pressure').setIcon('pen-tool').setChecked(st.pressureEnabled).onClick(() => change(() => { st.pressureEnabled = !st.pressureEnabled; })));
        menu.addItem(i => i.setTitle('Palm rejection').setIcon('hand').setChecked(st.palmRejection !== 'off').onClick(() => change(() => { st.palmRejection = st.palmRejection === 'off' ? 'auto' : 'off'; })));
        menu.addItem(i => i.setTitle('Settings').setIcon('settings').onClick(() => this.openPluginSettings()));
        menu.onHide(() => this.moreMenuHidden?.());
        this.showMenuBelow(menu, anchorEl);
    },

    /** Opens the plugin settings (Toolbar section: what's on the toolbar and what's in the ⋯ menu). */
    openPluginSettings() {
        // App.setting is not in the public API typings.
        const setting = (this.app as unknown as { setting?: { open?: () => void; openTabById?: (id: string) => void } }).setting;
        if (!setting?.open) { new Notice('Open Settings → Handwritten Notebook → Appearance → Toolbar.'); return; }
        setting.open();
        setting.openTabById?.(this.plugin.manifest.id);
    },

    /** Toolbar shortcuts (chosen in the settings). */
    renderQuickSlots() {
        const host = this.quickHost;
        if (!host) return;
        const key = this.plugin.settings.quickActions.join('|');
        if (host.dataset.key === key && host.childElementCount > 0) return;   // unchanged: don't rebuild the buttons
        host.dataset.key = key;
        host.empty();
        this.calcBtn = null;
        this.zoomBtn = null;
        const ids = this.plugin.settings.quickActions;
        for (const id of ids) {
            const a = QUICK_ACTIONS.find(x => x.id === id);
            if (!a) continue;
            if (id === 'zoom') {
                // Zoom button: the current zoom instead of an icon; clicking opens the zoom panel.
                const zb = host.createEl('button', { cls: 'hw-tool-btn hw-zoom-btn', text: `${Math.round(this.currentZoom * 100)}%` });
                zb.setAttribute('aria-label', 'Zoom');
                zb.setAttribute('title', 'Zoom – fit width, 100%, favorite zoom levels');
                zb.onclick = () => this.runQuickAction(id, zb);
                this.zoomBtn = zb;
                continue;
            }
            const btn = this.createToolBtn(host, a.icon);
            btn.setAttribute('aria-label', a.label);
            btn.setAttribute('title', a.label);
            btn.onclick = () => this.runQuickAction(id, btn);
            if (id === 'calculator') { this.calcBtn = btn; this.updateCalcButton(); }
        }
    },

    runQuickAction(id: string, anchor?: HTMLElement) {
        switch (id) {
            case 'zoom': if (anchor) this.toggleZoomPanel(anchor); else this.cycleZoomPreset(); break;
            // from the toolbar and the menus: the basic calculator (the mini one is in the radial menu)
            case 'calculator': this.toggleCalculator('basic'); break;
            case 'minicalc': this.toggleCalculator('mini'); break;
            case 'fit': this.fitToWidth(); break;
            case 'plot': this.insertPlot(); break;
            case 'circuit': this.insertCircuit(); break;
            case 'circuitel': this.insertCircuitElement(anchor); break;
            case 'solid': this.insertSolid(); break;
            case 'image': this.importImages(); break;
            case 'pages': this.togglePagesPanel(); break;
            case 'pagestyle': this.openPageStylePop([this.pageIndexAtViewCenter()]); break;
            case 'screenshot':
                if (Platform.isWin) void this.startSnip();
                else new Notice('Snipping Tool is available on Windows only.');
                break;
            case 'importpdf': this.importPDF(); break;
            case 'exportpdf': void this.exportToPDF(); break;
            case 'print': void this.printNote(); break;
            case 'history': this.openVersionHistory(); break;
        }
    },
});
export type MenusMethods = typeof menusMixin;
