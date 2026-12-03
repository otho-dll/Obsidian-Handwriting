import { App, Menu, Notice, Platform, PluginSettingTab, Setting, setIcon } from 'obsidian';
import { canUseDisk, pickDiskFolder } from './disk';
import { canOpenDevTools, toggleDevTools } from './desktop';
import { PageTemplate, PAGE_TEMPLATES } from './templates';
import { QUICK_ACTIONS, TOOLBAR_ITEMS } from './quickActions';
import { setSvg, appendSvg } from './svg';
import { CONVERTER_FILE, saveConverterScript, copyConverterCommand } from './converter';
import { LOGO_FILE } from './constants';
import { HandwritingSettings, DEFAULT_PEN_PALETTE, DEFAULT_HIGHLIGHTER_PALETTE, DEFAULT_PEN_SIZES, DEFAULT_HIGH_SIZES, DEFAULT_SHAPE_SIZES, SIZE_LIMITS, cleanSizes } from './settings';
import type HandwritingPlugin from './main';
import { keyCombo, keyComboLabel } from './keys';
import { buildRadialRing, radialChoices, radialColorList, radialEntries, radialRingSize, RADIAL_MAX, RADIAL_MIN } from './view/radialMenu';

export class HandwritingSettingTab extends PluginSettingTab {
    /** The category shown (kept while Obsidian runs). */
    private category = 'pen';
    /** Narrow screen: a category page is open (otherwise the list); a redraw (this.display()) keeps it. */
    private pageOpen = false;
    /** Groups of the list that are unfolded (kept while Obsidian runs). */
    private expanded = new Set<string>();
    private resizeObs: ResizeObserver | null = null;
    constructor(app: App, private plugin: HandwritingPlugin) { super(app, plugin); }

    /** "About": the logo in the middle, under it the name, the version, the description, the AI note and the author. */
    private renderAbout(parent: HTMLElement) {
        const m = this.plugin.manifest;
        const card = parent.createDiv({ cls: 'hw-about' });
        const logo = card.createDiv({ cls: 'hw-about-logo' });
        // Built-in logo: the handwritten "H" on the plugin's green (same path as site/render.mjs → LOGO_H_PATH).
        // A custom logo.png in the plugin folder still takes precedence.
        const placeholder = () => {
            logo.empty();
            setSvg(logo, '<svg viewBox="0 0 64 64" width="100%" height="100%" fill="none" stroke-linecap="round" stroke-linejoin="round"><rect width="64" height="64" fill="#4f7552"/><path d="M12.4 14.8C14.4 11.2 18.2 10.3 20.7 12.2C22.7 13.8 24.6 13.7 26.1 12.4C26.5 22.5 26 33 24.4 43.5C23.8 48.2 21.7 52.6 18.8 53.2C16.2 53.7 15.4 50.7 17.6 47.9C19.9 45 23.6 43.4 27 41.4C33 35 39.5 25.5 45 15.8C47 12.2 47.2 8.6 44.6 8.6C42 8.6 40.9 11.6 41 15.4C41.3 27 41.7 38.5 42.3 46.8C42.6 51.6 45 54.2 47.7 53C50.2 51.9 51.6 49.2 52.2 46.6" stroke="#ffffff" stroke-width="3.9"/></svg>');
        };
        const dir = m.dir ?? `${this.app.vault.configDir}/plugins/${m.id}`;
        const path = `${dir}/${LOGO_FILE}`;
        void (async () => {
            try {
                if (await this.app.vault.adapter.exists(path)) {
                    const img = logo.createEl('img');
                    img.alt = `${m.name} logo`;
                    img.src = this.app.vault.adapter.getResourcePath(path);
                    img.onerror = placeholder;
                } else placeholder();
            } catch { placeholder(); }
        })();
        const info = card.createDiv({ cls: 'hw-about-info' });
        info.createDiv({ text: m.name, cls: 'hw-about-name' });
        info.createDiv({ text: `Version ${m.version}`, cls: 'hw-about-version' });
        info.createDiv({ cls: 'hw-about-text', text: 'Handwritten notes made with engineering students in mind: circuit diagrams, 3D solids, function plots and a calculator, inserted as ink you can erase and write on – plus PDF import and export and version history.' });
        info.createDiv({ cls: 'hw-about-text hw-about-ai', text: 'This extension has been made using ClaudeCode under my supervision.' });
        if (m.author) info.createDiv({ cls: 'hw-about-author', text: `Author: ${m.author}` });
    }

    display(): void {
        const { containerEl } = this;
        containerEl.empty();
        containerEl.addClass('hw-settings-wide');   // the list and the page use the whole width (Obsidian / themes limit it)
        const st = this.plugin.settings;

        // Layout: the categories in a list on the left (with a search field), the chosen category on the right. On a narrow
        // screen: the list first, a category opens over it with "← Settings".
        const root = containerEl.createDiv({ cls: 'hw-set' });
        const nav = root.createDiv({ cls: 'hw-set-nav' });
        const searchWrap = nav.createDiv({ cls: 'hw-set-search-wrap' });
        const search = searchWrap.createEl('input', { type: 'search', cls: 'hw-set-search', attr: { placeholder: 'Search settings…', 'aria-label': 'Search settings' } });
        const clearBtn = searchWrap.createEl('button', { cls: 'hw-set-search-clear', attr: { 'aria-label': 'Clear the search', title: 'Clear the search' } });
        setIcon(clearBtn, 'x');
        const list = nav.createDiv({ cls: 'hw-set-list' });
        const pane = root.createDiv({ cls: 'hw-set-pane' });
        const back = pane.createEl('button', { cls: 'hw-set-back', text: '← Settings' });
        const noMatch = pane.createDiv({ cls: 'hw-set-nomatch', text: 'No settings match.' });
        const pages = new Map<string, { page: HTMLElement; item: HTMLElement; title: string }>();
        const advOf = new Map<HTMLElement, HTMLElement>();
        /** The groups of the list: a click unfolds their pages under them. */
        const groups = new Map<string, { wrap: HTMLElement; subs: HTMLElement }>();
        const groupOf = new Map<string, string>();
        const group = (id: string, title: string, icon: string) => {
            const wrap = list.createDiv({ cls: 'hw-set-group' });
            const head = wrap.createEl('button', { cls: 'hw-set-item hw-set-group-head', attr: { 'aria-expanded': 'false' } });
            setIcon(head.createSpan({ cls: 'hw-set-icon' }), icon);
            head.createSpan({ text: title });
            setIcon(head.createSpan({ cls: 'hw-set-chevron' }), 'chevron-right');
            const subs = wrap.createDiv({ cls: 'hw-set-subitems' });
            const setOpen = (open: boolean) => {
                wrap.toggleClass('is-expanded', open);
                head.setAttribute('aria-expanded', String(open));
                if (open) this.expanded.add(id); else this.expanded.delete(id);
            };
            head.onclick = () => setOpen(!wrap.hasClass('is-expanded'));
            groups.set(id, { wrap, subs });
            setOpen(this.expanded.has(id));
        };
        group('tools', 'Tools', 'pen-tool');
        group('controls', 'Controls', 'hand');
        group('appearance', 'Appearance', 'layout-template');
        group('files', 'Files', 'folder');
        const show = (id: string) => {
            if (id === 'files') id = 'export';   // the page of earlier versions
            if (!pages.has(id)) id = 'pen';
            const g = groupOf.get(id);
            if (g) { const gr = groups.get(g); gr?.wrap.addClass('is-expanded'); this.expanded.add(g); gr?.wrap.querySelector('.hw-set-group-head')?.setAttribute('aria-expanded', 'true'); }
            this.category = id;
            for (const [k, v] of pages) { v.page.toggle(k === id); v.item.toggleClass('is-active', k === id); }
            root.addClass('is-open');
            this.pageOpen = true;
            pane.scrollTop = 0;
        };
        back.onclick = () => { root.removeClass('is-open'); this.pageOpen = false; };
        /**
         * A category: its entry in the list (under its group) and its page; returns the page body (`adv(body)` = its
         * Advanced part).
         */
        const category = (id: string, title: string, icon: string, inGroup?: string) => {
            const host = (inGroup && groups.get(inGroup)?.subs) || list;
            if (inGroup) groupOf.set(id, inGroup);
            const item = host.createEl('button', { cls: inGroup ? 'hw-set-item hw-set-subitem' : 'hw-set-item' });
            setIcon(item.createSpan({ cls: 'hw-set-icon' }), icon);
            item.createSpan({ text: title });
            item.onclick = () => show(id);
            const page = pane.createDiv({ cls: 'hw-set-page' });
            new Setting(page).setName(title).setHeading().settingEl.addClass('hw-set-heading');
            const body = page.createDiv({ cls: 'hw-set-body' });
            // rarely needed settings: folded at the bottom of the page
            const det = page.createEl('details', { cls: 'hw-set-adv' });
            det.createEl('summary', { text: 'Advanced' });
            advOf.set(body, det.createDiv({ cls: 'hw-set-body' }));
            pages.set(id, { page, item, title });
            return body;
        };
        const adv = (body: HTMLElement) => advOf.get(body) ?? body;

        {
            let c = category('pen', 'Pen', 'pen-tool', 'tools');
            new Setting(c).setName('Pen pressure').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(c)
                .setName('Pressure sensitivity')
                .setDesc('Stroke width follows the pen pressure (pens only; the mouse draws with a constant width). Highlighter and shapes keep a constant width.')
                .addToggle(t => t.setValue(st.pressureEnabled).onChange(async (v) => { st.pressureEnabled = v; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));
            new Setting(adv(c))
                .setName('Sensitivity strength')
                .setDesc('How strongly pressure changes the width (0% = no effect, 100% = from hairline to double width).')
                .addSlider(sl => sl.setLimits(0, 100, 5).setValue(Math.round(st.pressureSensitivity * 100))
                    .onChange(async (v) => { st.pressureSensitivity = v / 100; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));

            // Thin / medium / thick widths of each tool (the three thickness buttons on the toolbar / in the dock).
            new Setting(c).setName('Thickness').setHeading().settingEl.addClass('hw-set-sub');
            c.createEl('p', { cls: 'setting-item-description hw-set-note', text: 'Widths behind the thin / medium / thick buttons, in page pixels (an A4 page is about 794 px wide). Strokes already written keep their width.' });
            const sizeRow = (name: string, key: 'penSizes' | 'highSizes' | 'shapeSizes', def: number[], lim: readonly [number, number], step: number) => {
                const s = new Setting(c).setName(name).setDesc(`Default ${def.join(' / ')} · allowed ${lim[0]}–${lim[1]}`);
                const inputs: HTMLInputElement[] = [];
                const show = () => inputs.forEach((inp, i) => { inp.value = String(st[key][i]); });
                const commit = async () => {
                    const vals = inputs.map(inp => parseFloat(inp.value.replace(',', '.')));
                    if (vals.some(v => !isFinite(v))) { show(); return; }
                    st[key] = cleanSizes(vals, def, lim[0], lim[1]);
                    show();
                    await this.plugin.saveSettings();
                    this.plugin.refreshViews();
                };
                for (const lbl of ['Thin', 'Medium', 'Thick']) s.addText(t => {
                    t.inputEl.type = 'number';
                    t.inputEl.step = String(step);
                    t.inputEl.min = String(lim[0]);
                    t.inputEl.max = String(lim[1]);
                    t.inputEl.addClass('hw-size-input');
                    t.inputEl.setAttribute('aria-label', `${name}: ${lbl}`);
                    t.inputEl.setAttribute('title', lbl);
                    t.inputEl.addEventListener('change', () => { void commit(); });
                    inputs.push(t.inputEl);
                });
                s.addExtraButton(b => b.setIcon('reset').setTooltip('Reset to default').onClick(async () => {
                    st[key] = [...def];
                    show();
                    await this.plugin.saveSettings();
                    this.plugin.refreshViews();
                }));
                show();
            };
            sizeRow('Pen thickness', 'penSizes', DEFAULT_PEN_SIZES, SIZE_LIMITS.pen, 0.1);
            sizeRow('Highlighter thickness', 'highSizes', DEFAULT_HIGH_SIZES, SIZE_LIMITS.high, 1);
            sizeRow('Shape thickness', 'shapeSizes', DEFAULT_SHAPE_SIZES, SIZE_LIMITS.shape, 0.5);

            c = category('touch', 'Touch and palm', 'hand', 'controls');
            new Setting(c).setName('Palm rejection').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(c)
                .setName('Mode')
                .setDesc('Auto: touch is ignored while the pen is near the screen and for very large contact areas (a palm). Strict: touch never scrolls or zooms — use the mouse wheel / the fit button instead.')
                .addDropdown(d => d
                    .addOption('off', 'Off')
                    .addOption('auto', 'Auto (recommended)')
                    .addOption('strict', 'Strict (touch disabled)')
                    .setValue(st.palmRejection)
                    .onChange(async (v) => { st.palmRejection = v as HandwritingSettings['palmRejection']; await this.plugin.saveSettings(); }));
            new Setting(adv(c))
                .setName('Ignore touch after pen activity (ms)')
                .setDesc('Auto mode: how long touch stays ignored after the pen leaves the screen or lifts.')
                .addSlider(sl => sl.setLimits(0, 2000, 50).setValue(st.palmPenTimeout)
                    .onChange(async (v) => { st.palmPenTimeout = v; await this.plugin.saveSettings(); }));
            new Setting(adv(c))
                .setName('Palm contact size (px)')
                .setDesc('Auto mode: touches wider than this are treated as a palm. 0 disables the check (some devices report wrong sizes).')
                .addSlider(sl => sl.setLimits(0, 120, 5).setValue(st.palmContactSize)
                    .onChange(async (v) => { st.palmContactSize = v; await this.plugin.saveSettings(); }));
            new Setting(c).setName('Gestures').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(c)
                .setName('Pinch to zoom')
                .setDesc('Zoom with two fingers. Zooming starts only after a clear pinch, never while three or more fingers (a resting hand) touch the screen, and not while the pen is near the screen. Turn it off if your hand still zooms the page by accident.')
                .addToggle(t => t.setValue(st.pinchZoom).onChange(async (v) => { st.pinchZoom = v; await this.plugin.saveSettings(); }));

            new Setting(c)
                .setName('Long-press menu (touch)')
                .setDesc('Open the page menu when you hold a finger still on the page. Turn off if a resting hand still triggers it. (A mouse right-click always opens the menu.)')
                .addToggle(t => t.setValue(st.longPressMenu).onChange(async (v) => { st.longPressMenu = v; await this.plugin.saveSettings(); }));

            new Setting(adv(c))
                .setName('Long-press delay')
                .setDesc('How long to hold a finger (in milliseconds) before the menu opens. Shorter = faster, but a resting hand may trigger it more easily.')
                .addSlider(sl => sl.setLimits(200, 1000, 50).setValue(st.longPressMs)
                    .onChange(async (v) => { st.longPressMs = v; await this.plugin.saveSettings(); }));

            c = category('mouse', 'Mouse and keyboard', 'mouse', 'tools');
            new Setting(c)
                .setName('Middle button moves the page')
                .setDesc('Hold the mouse wheel (middle button) and drag to move the note. The wheel scrolls, Shift + wheel scrolls sideways, Ctrl + wheel zooms.')
                .addToggle(t => t.setValue(st.middleMousePan).onChange(async (v) => { st.middleMousePan = v; await this.plugin.saveSettings(); }));
            const keyName = (code: string) => !code ? 'Off'
                : code.replace(/^Key/, '').replace(/^Digit/, '').replace(/^(Alt|Control|Shift|Meta)(Left|Right)$/, '$2 $1');
            const panKeySetting = new Setting(c)
                .setName('Hold a key and drag to move the page')
                .setDesc('While this key is held, dragging with the left mouse button moves the note instead of drawing. The Hand tool (Appearance → Toolbar) does the same without a key.');
            const keyLabel = panKeySetting.controlEl.createSpan({ cls: 'hw-key-label' });
            const showKey = () => { keyLabel.setText(keyName(st.panKey)); };
            showKey();
            // recording a key: on the window, before Obsidian's own key handling (the settings dialog takes keys too)
            const recWin = () => this.containerEl.ownerDocument.defaultView ?? window;
            let recording: ((e: KeyboardEvent) => void) | null = null;
            const stopRecording = () => { if (recording) { recWin().removeEventListener('keydown', recording, true); recording = null; } };
            panKeySetting.addButton(b => b.setButtonText('Change…').onClick(() => {
                stopRecording();
                keyLabel.setText('Press a key… (Esc cancels)');
                b.buttonEl.focus();   // not a text field: the key must not be typed anywhere
                recording = (e: KeyboardEvent) => {
                    if (e.isComposing) return;
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    const code = e.code;
                    stopRecording();
                    if (code !== 'Escape' && code) { st.panKey = code; void this.plugin.saveSettings(); }
                    showKey();
                };
                recWin().addEventListener('keydown', recording, true);
            }));
            panKeySetting.addButton(b => b.setButtonText('Turn off').onClick(async () => {
                stopRecording();
                st.panKey = '';
                showKey();
                await this.plugin.saveSettings();
            }));

            // the radial menu without a pen: a key of its own (over a note – no need to click it first)
            const radialKeySetting = new Setting(c)
                .setName('Radial menu key')
                .setDesc('Click Change…, press the key (optionally with Ctrl/Alt/Shift). Then press it over a note to open the menu at the pointer. Click a field to pick it; Esc closes the menu.');
            const rkLabel = radialKeySetting.controlEl.createSpan({ cls: 'hw-key-label' });
            const showRk = () => { rkLabel.setText(keyComboLabel(st.radialKey)); };
            showRk();
            let rkRec: ((e: KeyboardEvent) => void) | null = null;
            const stopRk = () => { if (rkRec) { recWin().removeEventListener('keydown', rkRec, true); rkRec = null; } };
            radialKeySetting.addButton(b => b.setButtonText('Change…').onClick(() => {
                stopRk();
                rkLabel.setText('Press a key… (Esc cancels)');
                b.buttonEl.focus();
                rkRec = (e: KeyboardEvent) => {
                    if (e.isComposing) return;
                    e.preventDefault();
                    e.stopImmediatePropagation();
                    if (e.code === 'Escape') { stopRk(); showRk(); return; }
                    const combo = keyCombo(e);
                    if (!combo) return;   // a modifier alone: wait for the key
                    stopRk();
                    st.radialKey = combo;
                    void this.plugin.saveSettings();
                    showRk();
                };
                recWin().addEventListener('keydown', rkRec, true);
            }));
            radialKeySetting.addButton(b => b.setButtonText('Turn off').onClick(async () => {
                stopRk();
                st.radialKey = '';
                showRk();
                await this.plugin.saveSettings();
            }));

            c = category('penbutton', 'Pen button and radial menu', 'pointer', 'controls');
            new Setting(c)
                .setName('Pen side button')
                .setDesc('Action of the barrel button on the stylus. Switch: a click toggles between the current and the previous tool (e.g. Shapes and Pen). Radial menu: tools and colors in a ring around the pen – tap one, or keep the pen down and slide towards it. Snipping Tool works on Windows only. The button works when you press it with the pen tip on the screen (hold it and tap). Most pens send nothing while the pen hovers or in the middle of a stroke – for that, use the radial menu key (Tools → Mouse and keyboard).')
                .addDropdown(d => d
                    .addOption('snip', 'Screenshot (Snipping Tool)')
                    .addOption('menu', 'Page menu')
                    .addOption('swap', 'Switch to the previous tool')
                    .addOption('hold', 'Hold: draw with another tool')
                    .addOption('radial', 'Radial menu at the pen')
                    .addOption('undo', 'Undo')
                    .addOption('redo', 'Redo')
                    .addOption('none', 'Nothing')
                    .setValue(st.penButtonAction)
                    .onChange(async (v) => { st.penButtonAction = v as HandwritingSettings['penButtonAction']; holdTool.settingEl.toggle(v === 'hold'); await this.plugin.saveSettings(); }));
            const holdTool = new Setting(c)
                .setName('Tool while the button is held')
                .setDesc('A stroke drawn with the side button held uses this tool; when you let go, the previous tool is back.')
                .addDropdown(d => d
                    .addOption('eraser', 'Eraser')
                    .addOption('lasso', 'Selection')
                    .addOption('highlighter', 'Highlighter')
                    .addOption('pen', 'Pen')
                    .setValue(st.penHoldTool)
                    .onChange(async (v) => { st.penHoldTool = v as HandwritingSettings['penHoldTool']; await this.plugin.saveSettings(); }));
            holdTool.settingEl.toggle(st.penButtonAction === 'hold');

            // the radial menu: the ring itself, edited in place – × removes, + adds, drag moves, tap a color to change it
            new Setting(c).setName('Radial menu').setHeading().settingEl.addClass('hw-set-sub');
            c.createEl('p', { cls: 'setting-item-description hw-set-note', text: `Opens with the pen's side button (choose "Radial menu at the pen" above) or at the mouse pointer with the radial menu key (Tools → Mouse and keyboard). Below is the ring: × removes a field, + adds one, drag a tool round the ring to move it, tap a color to change it. ${RADIAL_MIN}–${RADIAL_MAX} tools; 0–4 colors of its own (not the toolbar's). The highlighter has its own colors in the ring: switch below to edit them.` });
            new Setting(c)
                .setName('Radial menu size')
                .setDesc('How big the ring is around the pen / pointer.')
                .addDropdown(d => d
                    .addOption('compact', 'Compact')
                    .addOption('normal', 'Normal')
                    .addOption('large', 'Large')
                    .setValue(st.radialSize)
                    .onChange(async (v) => { st.radialSize = v as HandwritingSettings['radialSize']; renderRadial(); await this.plugin.saveSettings(); }));
            // which colors the inner ring shows (and edits): the pen's (also for shapes) or the highlighter's
            let colorKey: 'radialColors' | 'radialHighlighterColors' = 'radialColors';
            const colorSwitch = c.createDiv({ cls: 'hw-radial-colorswitch' });
            const switchBtns = ([['radialColors', 'Pen & shapes colors'], ['radialHighlighterColors', 'Highlighter colors']] as const).map(([key, text]) => {
                const b = colorSwitch.createEl('button', { text });
                b.onclick = () => { colorKey = key; renderRadial(); };
                return [key, b] as const;
            });
            const rPrev = c.createDiv({ cls: 'hw-radial-edit' }).createDiv({ cls: 'hw-radial-preview' });
            const renderRadial = () => {
                for (const [key, b] of switchBtns) b.toggleClass('is-active', key === colorKey);
                rPrev.empty();
                rPrev.style.width = rPrev.style.height = `${radialRingSize(st.radialSize, true)}px`;
                const all = radialChoices().filter(a => !(a.id === 'screenshot' && !Platform.isWin));
                const ids = st.radialItems.filter(id => all.some(a => a.id === id));
                const colors = radialColorList(st[colorKey]);
                const saveItems = (next: string[]) => { st.radialItems = next; renderRadial(); void this.plugin.saveSettings(); };
                const saveColors = (next: string[]) => { st[colorKey] = next; renderRadial(); void this.plugin.saveSettings(); };
                buildRadialRing(rPrev.createDiv(), radialEntries(ids), colors.map(col => ({ label: col, color: col })), {
                    canRemove: ids.length > RADIAL_MIN,
                    canAdd: ids.length < RADIAL_MAX,
                    canAddColor: colors.length < 4,
                    onRemove: (k) => saveItems(ids.filter((_, x) => x !== k)),
                    onMove: (from, to) => { const arr = [...ids]; const [m] = arr.splice(from, 1); arr.splice(to, 0, m); saveItems(arr); },
                    onColor: (k, col) => { const next = [...colors]; next[k] = col; saveColors(next); },
                    onRemoveColor: (k) => saveColors(colors.filter((_, x) => x !== k)),
                    onAddColor: () => saveColors([...colors, colorKey === 'radialHighlighterColors' ? '#facc15' : '#808080']),
                    onAdd: (ev) => {
                        // what can be added, in groups; already on the ring – grayed out
                        const menu = new Menu();
                        let group = '';
                        for (const a of all) {
                            if (a.group !== group) { if (group) menu.addSeparator(); group = a.group; }
                            const on = ids.includes(a.id);
                            menu.addItem(it => {
                                it.setTitle(a.label.replace(/\s*\(.*\)\s*$/, '') + (a.id === 'minicalc' ? ' (mini)' : '')).setDisabled(on);
                                if (on) it.setChecked(true);
                                it.onClick(() => saveItems([...ids, a.id]));
                            });
                        }
                        menu.showAtMouseEvent(ev);
                    },
                }, st.radialSize);
            };
            renderRadial();
        }
        {
            const c = category('colors', 'Colors', 'palette', 'tools');
            const paletteRow = (name: string, desc: string, key: 'penPalette' | 'highlighterPalette', defaults: string[]) => {
                const setting = new Setting(c).setName(name).setDesc(desc);
                for (let i = 0; i < 5; i++) {
                    setting.addColorPicker(c => c.setValue(st[key][i]).onChange(async (v) => {
                        st[key][i] = v.toLowerCase();
                        await this.plugin.saveSettings();
                        this.plugin.refreshViews();
                    }));
                }
                setting.addExtraButton(b => b.setIcon('reset').setTooltip('Restore default colors').onClick(async () => {
                    st[key] = [...defaults];
                    await this.plugin.saveSettings();
                    this.plugin.refreshViews();
                    this.display();
                }));
            };
            paletteRow('Pen colors', 'Five quick colors shown in the toolbar. The first one is used when a note opens.', 'penPalette', DEFAULT_PEN_PALETTE);
            paletteRow('Highlighter colors', 'Five quick colors for the highlighter.', 'highlighterPalette', DEFAULT_HIGHLIGHTER_PALETTE);

        }
        {
            const c = category('pages', 'Pages', 'book-open', 'appearance');
            const v = category('view', 'View', 'eye', 'appearance');
            new Setting(c).setName('Page style').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(c)
                .setName('New notes')
                .setDesc('Light: white pages and a black pen. Dark: black pages and a white pen – the note itself is dark, so it also exports to PDF with black pages. An existing note can be switched in its Page style menu.')
                .addDropdown(d => d
                    .addOption('light', 'Light (white page, black pen)')
                    .addOption('dark', 'Dark (black page, white pen)')
                    .setValue(st.newNoteStyle)
                    .onChange(async (v) => { st.newNoteStyle = v as HandwritingSettings['newNoteStyle']; await this.plugin.saveSettings(); }));
            new Setting(c)
                .setName('Default page pattern')
                .setDesc('Used by notes that have no pattern of their own. Change a single note or page from the toolbar menu (⋯ → Pages and style).')
                .addDropdown(d => {
                    for (const t of PAGE_TEMPLATES) d.addOption(t.id, t.label);
                    d.setValue(st.defaultTemplate).onChange(async (v) => { st.defaultTemplate = v as PageTemplate; await this.plugin.saveSettings(); this.plugin.refreshViews(); });
                });
            new Setting(c)
                .setName('Default paper color')
                .addColorPicker(c => c.setValue(st.defaultPaper).onChange(async (v) => { st.defaultPaper = v.toLowerCase(); await this.plugin.saveSettings(); this.plugin.refreshViews(); }))
                .addExtraButton(b => b.setIcon('reset').setTooltip('White').onClick(async () => { st.defaultPaper = '#ffffff'; await this.plugin.saveSettings(); this.plugin.refreshViews(); this.display(); }));
            new Setting(v)
                .setName('Dark pages on screen')
                .setDesc('Shows light pages dark with light ink (colors keep their hue) – easier on the eyes at night and in a dark theme, and it saves battery on OLED screens. Only the display changes: the note, its colors and PDF exports stay as they are. Dark notes (Page style → New notes, or the Light / Dark switch in a note) are dark either way.')
                .addToggle(t => t.setValue(st.oledDarkPaper).onChange(async (v) => { st.oledDarkPaper = v; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));

            new Setting(v).setName('Zoom').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(v)
                .setName('Favorite zoom levels')
                .setDesc(st.zoomPresets.length
                    ? `Saved: ${st.zoomPresets.map(z => Math.round(z * 100) + '%').join(', ')}. Add or remove them in the zoom panel (the button with the current zoom on the toolbar).`
                    : 'None yet. Tap the button with the current zoom on the toolbar and choose “+ Save” to keep the zoom you like to write at.')
                .addExtraButton(b => b.setIcon('trash').setTooltip('Remove all').onClick(async () => { st.zoomPresets = []; st.openZoom = 0; await this.plugin.saveSettings(); this.display(); }));
            new Setting(v)
                .setName('Zoom when opening a note')
                .setDesc('Notes always open where you left off. Choose whether they also keep the zoom you last used in them, or open at one of your favorite zoom levels.')
                .addDropdown(d => {
                    d.addOption('0', 'Last zoom used in the note');
                    for (const z of st.zoomPresets) d.addOption(String(z), `${Math.round(z * 100)}%`);
                    d.setValue(String(st.openZoom)).onChange(async (v) => { st.openZoom = Number(v); await this.plugin.saveSettings(); });
                });

            new Setting(v).setName('Layout').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(v)
                .setName('Two pages side by side')
                .setDesc('Show pages in pairs (1-2, 3-4, …) like an open notebook. Auto: pairs appear when you zoom out far enough for two pages to fit the view, and go back to one column when you zoom in. Only pages of the same orientation are paired; an endless page or a page without a partner sits alone, centered. To show just two chosen pages side by side, right-click a page → Show beside next page.')
                .addDropdown(d => d
                    .addOption('off', 'Off (one column)')
                    .addOption('auto', 'Auto (when two pages fit)')
                    .addOption('always', 'Always')
                    .setValue(st.twoPageMode)
                    .onChange(async (v) => { st.twoPageMode = v as HandwritingSettings['twoPageMode']; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));
            new Setting(adv(v))
                .setName('Odd number of pages')
                .setDesc('Which page sits alone when the note has an odd number of pages: the last one (1-2, 3-4, 5) or the first one, like an open book (1 | 2-3 | 4-5). With an even number all pages are in pairs.')
                .addDropdown(d => d
                    .addOption('last', 'Last page alone')
                    .addOption('first', 'First page alone')
                    .setValue(st.twoPageAlone)
                    .onChange(async (v) => { st.twoPageAlone = v as HandwritingSettings['twoPageAlone']; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));

            new Setting(v)
                .setName('Dim other pages')
                .setDesc('Pages other than the current one are slightly darker, so the page you write on stands out. The current page keeps its accent frame either way.')
                .addToggle(t => t.setValue(st.dimInactivePages).onChange(async (v) => { st.dimInactivePages = v; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));

            new Setting(c).setName('Pages panel').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(c)
                .setName('Pages panel side')
                .setDesc('Where the pages panel (thumbnails, adding / moving / deleting pages, page style) opens. On a phone it slides up from the bottom.')
                .addDropdown(d => d
                    .addOption('right', 'Right')
                    .addOption('left', 'Left')
                    .setValue(st.pagesPanelSide)
                    .onChange(async (v) => { st.pagesPanelSide = v as HandwritingSettings['pagesPanelSide']; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));
            new Setting(c)
                .setName('Pages panel handle')
                .setDesc('A small handle at the edge of the page view, on the side of the pages panel: tap it or drag it inwards to open the panel. A finger swipe in from that edge works too. On a narrow screen it sits at the bottom edge. It fades while you write.')
                .addToggle(t => t.setValue(st.pagesPanelHandle !== false).onChange(async (v) => { st.pagesPanelHandle = v; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));
            new Setting(adv(c))
                .setName('Pages panel columns')
                .setDesc('How many thumbnails sit side by side in the pages panel (the panel gets wider with more columns). On a phone it always shows three.')
                .addDropdown(d => d
                    .addOption('1', 'One (large thumbnails)')
                    .addOption('2', 'Two')
                    .addOption('3', 'Three (small thumbnails)')
                    .setValue(String(st.pagesPanelColumns))
                    .onChange(async (v) => { st.pagesPanelColumns = Number(v) as HandwritingSettings['pagesPanelColumns']; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));

        }
        {
            const c = category('toolbar', 'Toolbar', 'panel-top', 'appearance');
            c.createEl('p', { cls: 'setting-item-description hw-set-note', text: 'Decide what sits on the toolbar. Anything you turn off here moves into the "More" (⋯) menu, so it is still one tap away. The pen and the colors always stay on the toolbar; tap a tool again for its thickness and options.' });
            const save = async () => { await this.plugin.saveSettings(); this.plugin.refreshViews(); };
            new Setting(c)
                .setName('Tool options')
                .setDesc('Popups: tap the active tool again to open its thickness, opacity and other options. Dock: the options of the active tool (thickness, opacity, colors, shape and eraser options) are always shown in a floating bar under the toolbar – tap the active tool again to hide or show it. Side dock: the same bar stands upright at the edge opposite the pages handle and follows the height you write at, so the pen has the shortest way to it (in narrow windows it falls back to the dock under the toolbar).')
                .addDropdown(d => d
                    .addOption('popup', 'Popups (tap the tool again)')
                    .addOption('dock', 'Dock under the toolbar')
                    .addOption('side', 'Side dock (opposite the pages handle)')
                    .setValue(st.toolOptionsLayout)
                    .onChange(async (v) => { st.toolOptionsLayout = v as HandwritingSettings['toolOptionsLayout']; await save(); }));
            // Tools: chips that are on (on the toolbar) or off (in the ⋯ menu).
            new Setting(c).setName('Tools').setHeading().settingEl.addClass('hw-set-sub');
            c.createEl('p', { cls: 'setting-item-description', text: 'Tap a tool to show or hide it on the toolbar.' });
            const toolChips = c.createDiv({ cls: 'hw-chips' });
            const renderTools = () => {
                toolChips.empty();
                for (const it of TOOLBAR_ITEMS) {
                    const on = !st.toolbarHidden.includes(it.id);
                    const chip = toolChips.createEl('button', { cls: `hw-chip${on ? ' is-on' : ''}` });
                    chip.createSpan({ cls: 'hw-chip-mark', text: on ? '✓' : '+' });
                    chip.createSpan({ text: it.label });
                    chip.setAttribute('aria-pressed', String(on));
                    chip.onclick = async () => {
                        st.toolbarHidden = on ? [...st.toolbarHidden, it.id] : st.toolbarHidden.filter(x => x !== it.id);
                        renderTools();
                        await save();
                    };
                }
            };
            renderTools();

            // Shortcut buttons: the ones on the toolbar in their order (‹ › moves, × removes), the rest below to add.
            new Setting(c).setName('Shortcut buttons').setHeading().settingEl.addClass('hw-set-sub');
            c.createEl('p', { cls: 'setting-item-description', text: 'On the toolbar (in this order) – use ‹ › to move a button, × to remove it. Below: buttons you can add.' });
            const onBox = c.createDiv({ cls: 'hw-chips hw-chips-on' });
            c.createDiv({ cls: 'hw-chips-label', text: 'Available' });
            const offBox = c.createDiv({ cls: 'hw-chips' });
            const avail = QUICK_ACTIONS.filter(a => !(a.id === 'screenshot' && !Platform.isWin));
            const short = (l: string) => l.replace(/\s*\(.*\)\s*$/, '');
            const icon = (el: HTMLElement, svg: string) => { if (svg) { const s = el.createSpan({ cls: 'hw-chip-icon' }); appendSvg(s, `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${svg}</svg>`); } };
            const renderQuick = () => {
                onBox.empty(); offBox.empty();
                const ids = st.quickActions.filter(id => avail.some(a => a.id === id));
                if (ids.length === 0) onBox.createDiv({ cls: 'hw-chips-empty', text: 'No shortcut buttons on the toolbar.' });
                ids.forEach((id, k) => {
                    const a = avail.find(q => q.id === id)!;
                    const chip = onBox.createDiv({ cls: 'hw-chip is-on' });
                    chip.setAttribute('title', a.label);
                    const left = chip.createEl('button', { cls: 'hw-chip-btn', text: '‹' });
                    left.setAttribute('aria-label', `Move ${short(a.label)} left`);
                    left.disabled = k === 0;
                    icon(chip, a.icon);
                    chip.createSpan({ text: short(a.label) });
                    const right = chip.createEl('button', { cls: 'hw-chip-btn', text: '›' });
                    right.setAttribute('aria-label', `Move ${short(a.label)} right`);
                    right.disabled = k === ids.length - 1;
                    const rm = chip.createEl('button', { cls: 'hw-chip-btn hw-chip-x', text: '×' });
                    rm.setAttribute('aria-label', `Remove ${short(a.label)}`);
                    const move = async (d: number) => { const arr = [...ids]; [arr[k], arr[k + d]] = [arr[k + d], arr[k]]; st.quickActions = arr; renderQuick(); await save(); };
                    left.onclick = () => move(-1);
                    right.onclick = () => move(1);
                    rm.onclick = async () => { st.quickActions = ids.filter(x => x !== id); renderQuick(); await save(); };
                });
                for (const a of avail) {
                    if (ids.includes(a.id)) continue;
                    const chip = offBox.createEl('button', { cls: 'hw-chip' });
                    chip.setAttribute('title', a.label);
                    chip.createSpan({ cls: 'hw-chip-mark', text: '+' });
                    icon(chip, a.icon);
                    chip.createSpan({ text: short(a.label) });
                    chip.onclick = async () => { st.quickActions = [...ids, a.id]; renderQuick(); await save(); };
                }
                if (offBox.childElementCount === 0) offBox.createDiv({ cls: 'hw-chips-empty', text: 'All shortcut buttons are on the toolbar.' });
            };
            renderQuick();
        }
        {
            const c = category('export', 'Export and import', 'file-output', 'files');
            const nm = category('naming', 'Naming scheme', 'file-pen-line', 'files');
            new Setting(c)
                .setName('Where to keep pasted images and PDF pages')
                .setDesc('Hidden folder: every note gets its own hidden folder next to it (".Note name.hnote-data") with its images, PDF pages and version history – the note and this folder together contain everything, and the folder follows the note when you rename, move or delete it. To move images of older notes there, run the command "Move images of the current note into its hidden folder". Note: some sync services – for example Obsidian Sync – may skip hidden folders; if images do not appear on your other devices, choose the attachment folder. Inside the note file: images and PDF pages are stored in the .hnote file itself, so one file holds everything (easy to send or back up). The file gets much bigger (a 30-page PDF is roughly 5–15 MB), every save writes all of it, and some sync services limit file sizes (Obsidian Sync Standard: 5 MB per file). To embed the images of an existing note, run the command "Embed images of the current note into the note file".')
                .addDropdown(d => d
                    .addOption('hidden', 'Hidden folder next to the note')
                    .addOption('vault', 'Obsidian attachment folder')
                    .addOption('embedded', 'Inside the note file')
                    .setValue(st.attachmentLocation)
                    .onChange(async (v) => { st.attachmentLocation = v as HandwritingSettings['attachmentLocation']; await this.plugin.saveSettings(); }));
            new Setting(c).setName('PDF without Obsidian (Python)').setHeading().settingEl.addClass('hw-set-sub');
            c.createDiv({ cls: 'setting-item-description hw-set-note', text: 'hnote2pdf.py turns .hnote notes into PDF files on any computer with Python 3 – no Obsidian and no plugin needed. Use it to convert many notes at once, or to keep your notes readable if you ever stop using Obsidian. The PDF keeps sharp vector handwriting, images, page patterns and page titles as bookmarks.' });
            new Setting(c)
                .setName('Save the converter to your vault')
                .setDesc(`Writes ${CONVERTER_FILE} into the root of the vault (updated with each plugin version). Usage: python3 ${CONVERTER_FILE} "Note.hnote" → "Note.pdf" next to the note; add a folder and -r to convert whole folders.`)
                .addButton(b => b.setButtonText(`Save ${CONVERTER_FILE}`).onClick(() => { void saveConverterScript(this.app); }))
                .addButton(b => b.setButtonText('Copy command for the whole vault').onClick(() => { void copyConverterCommand(this.app, null); }));

            nm.createEl('p', { cls: 'setting-item-description hw-set-note', text: 'How a new note is named when you create it from the file menu or the command.' });

            const dynamic: { setting: Setting; show: () => boolean }[] = [];
            const updateVisibility = () => { for (const d of dynamic) d.setting.settingEl.toggle(d.show()); };
            const changed = async () => { await this.plugin.saveSettings(); refresh(); updateVisibility(); };
            const withFolder = () => st.nameMode !== 'date';
            const withDate = () => st.nameMode !== 'folder';

            // 1. The name scheme first, then only the options that fit it.
            new Setting(nm)
                .setName('Name scheme')
                .setDesc('What a new note is called. A number (001, 002…) is added only when a note with the same name already exists.')
                .addDropdown(d => d
                    .addOption('folderDate', 'Folder name + date')
                    .addOption('date', 'Date only')
                    .addOption('folder', 'Folder name only')
                    .setValue(st.nameMode)
                    .onChange(async (v) => { st.nameMode = v as HandwritingSettings['nameMode']; await changed(); }));

            new Setting(nm)
                .setName('Continue numbered names in the folder')
                .setDesc('When the folder already has numbered notes (e.g. Exercise 1, Exercise 2), a new note gets the next number (Exercise 3) instead of a name from the scheme. Notes named by the scheme don\'t count.')
                .addToggle(t => t
                    .setValue(st.continueSeries)
                    .onChange(async (v) => { st.continueSeries = v; await this.plugin.saveSettings(); }));

            const preview = nm.createEl('p', { cls: 'setting-item-description hw-name-preview' });
            const sample = 'University/Quantum Physics/Lectures';
            const refresh = () => {
                const n = this.plugin.buildNoteName(sample);
                preview.setText(`Example (created in the folder "${sample}"): ${n}.hnote`);
            };

            const add = (setting: Setting, show: () => boolean) => { dynamic.push({ setting, show }); };

            add(new Setting(nm)
                .setName('Folders in the name')
                .setDesc('How many folders (counting from the one the note is created in) go into the name.')
                .addDropdown(d => d
                    .addOption('1', 'Current folder only')
                    .addOption('2', 'Two folders (parent + current)')
                    .addOption('3', 'Three folders')
                    .setValue(String(st.folderLevels))
                    .onChange(async (v) => { st.folderLevels = Number(v) as 1 | 2 | 3; await changed(); })), withFolder);

            add(new Setting(nm)
                .setName('Folder name style')
                .setDesc('Abbreviation: initials of the words ("Quantum Physics" → QP) or the first 3 letters of a single word ("Mathematics" → MAT).')
                .addDropdown(d => d
                    .addOption('abbr', 'Abbreviation')
                    .addOption('full', 'Full folder name')
                    .setValue(st.folderStyle)
                    .onChange(async (v) => { st.folderStyle = v as HandwritingSettings['folderStyle']; await changed(); })), withFolder);

            add(new Setting(adv(nm))
                .setName('Separator between parts')
                .setDesc('Placed between folder names and between the folder name and the date.')
                .addDropdown(d => d
                    .addOption('-', 'Hyphen  (QP-13-10-2026)')
                    .addOption('_', 'Underscore  (QP_13-10-2026)')
                    .addOption(' ', 'Space  (QP 13-10-2026)')
                    .setValue(st.separator === '' ? ' ' : st.separator)
                    .onChange(async (v) => { st.separator = v; await changed(); })),
                () => st.nameMode === 'folderDate' || (st.nameMode === 'folder' && st.folderLevels > 1));

            add(new Setting(adv(nm))
                .setName('Date separator')
                .setDesc('The date is always day, month, year (DD-MM-YYYY). A slash cannot be used in file names.')
                .addDropdown(d => d
                    .addOption('-', 'Hyphen  (13-10-2026)')
                    .addOption('.', 'Dot  (13.10.2026)')
                    .addOption('_', 'Underscore  (13_10_2026)')
                    .addOption(' ', 'Space  (13 10 2026)')
                    .setValue(st.dateSeparator)
                    .onChange(async (v) => { st.dateSeparator = v as HandwritingSettings['dateSeparator']; await changed(); })), withDate);

            add(new Setting(adv(nm))
                .setName('Date shows')
                .addDropdown(d => d
                    .addOption('dmy', 'Day, month and year (DD-MM-YYYY)')
                    .addOption('dm', 'Day and month only (DD-MM)')
                    .setValue(st.dateParts)
                    .onChange(async (v) => { st.dateParts = v as HandwritingSettings['dateParts']; await changed(); })), withDate);

            updateVisibility();
            refresh();
            new Setting(c).setName('PDF export').setHeading().settingEl.addClass('hw-set-sub');
            const disk = canUseDisk();
            new Setting(c)
                .setName('Where to save')
                .setDesc('Ask: a dialog appears on each export. Default folders save straight away. Next to note: same folder as the note.')
                .addDropdown(d => {
                    d.addOption('ask', 'Ask every time')
                        .addOption('folder', 'Default folder in the vault')
                        .addOption('note', 'Next to the note');
                    if (disk) d.addOption('disk', 'Default folder on this computer');
                    d.setValue(st.pdfExportMode === 'disk' && !disk ? 'ask' : st.pdfExportMode)
                        .onChange(async (v) => { st.pdfExportMode = v as HandwritingSettings['pdfExportMode']; await this.plugin.saveSettings(); });
                });
            new Setting(c)
                .setName('Default folder in the vault')
                .setDesc('Vault-relative path, e.g. "Exports/PDF". Created automatically if it does not exist. Empty = next to the note.')
                .addText(t => t.setPlaceholder('Exports/PDF').setValue(st.pdfExportFolder)
                    .onChange(async (v) => { st.pdfExportFolder = v.trim().replace(/^\/+|\/+$/g, ''); await this.plugin.saveSettings(); }));
            const diskSetting = new Setting(c)
                .setName('Default folder on this computer')
                .setDesc(disk
                    ? 'Full path of a folder outside the vault, e.g. C:\\Users\\You\\Documents\\Notes PDF. Used when "Where to save" is set to the computer folder, and suggested in the export dialog.'
                    : 'Available only in the desktop app.');
            if (disk) {
                let input: HTMLInputElement | null = null;
                diskSetting.addText(t => {
                    input = t.inputEl;
                    t.setPlaceholder('C:\\Users\\You\\Documents').setValue(st.pdfExportDiskFolder)
                        .onChange(async (v) => { st.pdfExportDiskFolder = v.trim(); await this.plugin.saveSettings(); });
                });
                diskSetting.addExtraButton(b => b.setIcon('folder-open').setTooltip('Choose a folder…').onClick(async () => {
                    const picked = await pickDiskFolder(st.pdfExportDiskFolder);
                    if (!picked) { new Notice('The folder picker is not available here: type the path instead.'); return; }
                    st.pdfExportDiskFolder = picked;
                    if (input) input.value = picked;
                    await this.plugin.saveSettings();
                }));
            }
            new Setting(adv(c))
                .setName('Export resolution')
                .setDesc('Higher = sharper but a larger file and more memory (mobile devices are limited to 2×).')
                .addDropdown(d => d
                    .addOption('2', 'Standard (2×)')
                    .addOption('3', 'High (3×)')
                    .addOption('4', 'Maximum (4×)')
                    .setValue(String(st.pdfScale))
                    .onChange(async (v) => { st.pdfScale = Number(v) as 2 | 3 | 4; await this.plugin.saveSettings(); }));
        }
        {
            const c = category('history', 'Version history', 'history', 'files');
            c.createDiv({ cls: 'setting-item-description hw-set-note', text: 'Versions of each note are saved automatically in the note’s hidden folder (".Note name.hnote-data/history"): while you work, when you close a note and before pages are deleted or an older version is restored. Open them from the ⋯ menu → Version history.' });
            new Setting(c)
                .setName('Save versions')
                .addToggle(t => t.setValue(st.historyEnabled).onChange(async (v) => { st.historyEnabled = v; await this.plugin.saveSettings(); }));
            new Setting(c)
                .setName('While working, save a version at most every')
                .addDropdown(d => d
                    .addOption('5', '5 minutes')
                    .addOption('10', '10 minutes')
                    .addOption('15', '15 minutes')
                    .addOption('30', '30 minutes')
                    .addOption('60', '1 hour')
                    .setValue(String(st.historyInterval))
                    .onChange(async (v) => { st.historyInterval = Number(v); await this.plugin.saveSettings(); }));
            new Setting(c)
                .setName('Keep versions for')
                .setDesc('All versions from the last 24 hours are kept; older days keep one version per day.')
                .addDropdown(d => d
                    .addOption('7', '7 days')
                    .addOption('30', '30 days')
                    .addOption('90', '90 days')
                    .addOption('365', '1 year')
                    .setValue(String(st.historyKeepDays))
                    .onChange(async (v) => { st.historyKeepDays = Number(v); await this.plugin.saveSettings(); }));
            new Setting(adv(c))
                .setName('Space limit per note')
                .setDesc('When a note\'s history grows larger, the oldest versions are removed first.')
                .addDropdown(d => d
                    .addOption('10', '10 MB')
                    .addOption('50', '50 MB')
                    .addOption('200', '200 MB')
                    .addOption('1000', '1 GB')
                    .setValue(String(st.historyMaxMB))
                    .onChange(async (v) => { st.historyMaxMB = Number(v); await this.plugin.saveSettings(); }));
        }
        {
            const c = category('display', 'Display and OLED', 'monitor', 'controls');
            new Setting(c).setName('Performance').setHeading().settingEl.addClass('hw-set-sub');
            new Setting(c)
                .setName('Canvas sharpness')
                .setDesc('Lower sharpness uses fewer pixels, which makes writing, erasing and scrolling smoother when zoomed in on a page full of notes. If it still lags, choose Fast.')
                .addDropdown(d => d
                    .addOption('high', 'High (sharpest)')
                    .addOption('balanced', 'Balanced (recommended)')
                    .addOption('fast', 'Fast (smoothest)')
                    .setValue(st.canvasQuality)
                    .onChange(async (v) => { st.canvasQuality = v as HandwritingSettings['canvasQuality']; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));
            new Setting(adv(c))
                .setName('Low-latency ink')
                .setDesc('The stroke you are writing is drawn on a separate screen layer, so writing stays smooth at any zoom and on full pages. Turn off if the line flickers or looks doubled while writing on your device.')
                .addToggle(t => t.setValue(st.lowLatencyInk).onChange(async (v) => { st.lowLatencyInk = v; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));


            new Setting(c).setName('OLED care').setHeading().settingEl.addClass('hw-set-sub');
            c.createDiv({ cls: 'setting-item-description hw-set-note', text: 'Protects OLED screens from burn-in: bright areas and edges that stay in the same place for hours wear the pixels unevenly. Each option works on its own. Your notes, PDF exports and other devices are not affected. (Dark pages, the biggest saving, are under Appearance → View.)' });
            const save = async () => { await this.plugin.saveSettings(); this.plugin.refreshViews(); };
            new Setting(c)
                .setName('Fade the toolbar while writing')
                .setDesc('A moment after you start writing, the toolbar and the page number fade. They come back when the cursor or pen gets close to them, or when you tap them.')
                .addToggle(t => t.setValue(st.oledDimToolbar).onChange(async (v) => { st.oledDimToolbar = v; await save(); }));
            new Setting(c)
                .setName('Pixel shift')
                .setDesc('Every few minutes the whole view moves by 1–2 pixels, so the edges of the toolbar and pages do not stay on the same pixels. Too small to notice.')
                .addToggle(t => t.setValue(st.oledPixelShift).onChange(async (v) => { st.oledPixelShift = v; await save(); }));
            const idleTime = new Setting(c)
                .setName('Dim after')
                .setDesc('How long without any mouse, pen, touch or keyboard input before the note dims.')
                .addDropdown(d => {
                    for (const m of [1, 2, 3, 5, 10, 15, 30]) d.addOption(String(m), m === 1 ? '1 minute' : `${m} minutes`);
                    d.setValue(String(st.oledIdleMinutes)).onChange(async (v) => { st.oledIdleMinutes = Number(v); await save(); });
                });
            new Setting(c)
                .setName('Dim when idle')
                .setDesc('When you leave the note open and step away, the view darkens almost to black. Any movement brings it back (the first tap only wakes it, it does not draw).')
                .addToggle(t => t.setValue(st.oledIdleDim).onChange(async (v) => { st.oledIdleDim = v; idleTime.settingEl.toggle(v); await save(); }));
            c.appendChild(idleTime.settingEl);
            idleTime.settingEl.toggle(st.oledIdleDim);
        }
        {
            const c = category('debug', 'Troubleshooting', 'wrench');
            const logDesc = createFragment(f => {
                f.appendText('Debug logging records what the plugin is doing behind the scenes – remembering your place in a note, page thumbnails, pen and shape events, the tool dock. ');
                f.appendText('It changes nothing in your notes and nothing is sent anywhere: the messages stay on this device, in memory, until Obsidian is closed. ');
                f.appendText('Turn it on only when reporting a problem: reproduce the problem, then open the log with the button below (or the command "Show debug log") and copy it into the report. ');
                f.appendText('On a computer with a keyboard you can also see the messages in the developer console (Ctrl+Shift+I, log level "Verbose").');
            });
            const showLog = new Setting(createDiv())
                .setName('Debug log')
                .setDesc(canOpenDevTools()
                    ? 'View or copy the collected messages, or open the developer console – no keyboard needed (tablet mode).'
                    : 'View or copy the collected messages.')
                .addButton(b => b.setButtonText('Show debug log').onClick(() => this.plugin.openDebugLog()));
            if (canOpenDevTools()) showLog.addButton(b => b.setButtonText('Open developer console').onClick(() => { if (!toggleDevTools()) new Notice('The developer console is not available here.'); }));
            new Setting(c)
                .setName('Debug logging')
                .setDesc(logDesc)
                .addToggle(t => t.setValue(st.debugLog).onChange(async (v) => { st.debugLog = v; showLog.settingEl.toggle(v); await this.plugin.saveSettings(); this.plugin.refreshViews(); }));
            c.appendChild(showLog.settingEl);
            showLog.settingEl.toggle(st.debugLog);
            new Setting(c)
                .setName('Performance overlay')
                .setDesc('Shows frame rate, slow frames, long tasks, zoom and canvas size in the corner of the note. Useful for finding out what makes writing or scrolling lag.')
                .addToggle(t => t.setValue(st.perfOverlay).onChange(async (v) => { st.perfOverlay = v; await this.plugin.saveSettings(); this.plugin.refreshViews(); }));
        }

        this.renderAbout(category('about', 'About', 'info'));
        const ORDER: Record<string, string[]> = {
            tools: ['pen', 'colors', 'mouse'],
            controls: ['touch', 'penbutton', 'display'],
            appearance: ['toolbar', 'pages', 'view'],
            files: ['export', 'naming', 'history'],
        };
        for (const [g, ids] of Object.entries(ORDER)) for (const id of ids) { const v = pages.get(id); if (v) { groups.get(g)?.subs.appendChild(v.item); pane.appendChild(v.page); } }
        for (const id of ['debug', 'about']) { const v = pages.get(id); if (v) { list.appendChild(v.item); pane.appendChild(v.page); } }
        for (const a of advOf.values()) if (!a.childElementCount) a.parentElement?.hide();

        // Search: every page whose settings match (name or description), only the matching settings, Advanced unfolded
        const all = (el: Element, sel: string) => Array.from(el.querySelectorAll<HTMLElement>(sel));
        const runSearch = () => {
            const q = search.value.trim().toLowerCase();
            root.toggleClass('is-search', !!q);
            if (!q) {
                // only what the search hid comes back (settings hidden by another option stay hidden)
                all(pane, '.hw-search-miss').forEach(el => el.removeClass('hw-search-miss'));
                for (const a of advOf.values()) if (a.childElementCount) a.parentElement?.removeAttribute('open');
                noMatch.hide();
                const open = this.pageOpen;
                show(this.category);
                if (!open) { root.removeClass('is-open'); this.pageOpen = false; }
                return;
            }
            let any = false;
            for (const [, v] of pages) {
                let n = 0;
                all(v.page, '.setting-item').forEach(el => {
                    if (el.hasClass('hw-set-heading')) return;   // the page title stays above its results
                    // a setting hidden by another option (e.g. "Dim after" while dimming is off) is not a result
                    const hit = !el.hasClass('setting-item-heading') && el.style.display !== 'none' && (el.textContent ?? '').toLowerCase().includes(q);
                    el.toggleClass('hw-search-miss', !hit);
                    if (hit) n++;
                });
                v.page.toggle(n > 0);
                // an Advanced part with results opens; one without is left out
                all(v.page, 'details.hw-set-adv').forEach(d => {
                    const hits = all(d, '.setting-item').some(el => !el.hasClass('hw-search-miss') && el.style.display !== 'none');
                    d.toggleClass('hw-search-miss', !hits);
                    if (hits) d.setAttribute('open', '');
                });
                v.item.removeClass('is-active');
                any ||= n > 0;
            }
            noMatch.toggle(!any);
            root.addClass('is-open');
        };
        const syncClear = () => clearBtn.toggleClass('is-shown', !!search.value);
        search.addEventListener('input', () => { syncClear(); runSearch(); });
        clearBtn.onclick = () => { search.value = ''; syncClear(); runSearch(); search.focus(); };
        syncClear();
        noMatch.hide();
        // narrow (phone, tablet upright): the list alone first, unless a page was open (a redraw from inside it)
        const wasOpen = this.pageOpen;
        show(this.category);
        if (!wasOpen) { root.removeClass('is-open'); this.pageOpen = false; }
        const narrow = () => root.toggleClass('is-narrow', containerEl.clientWidth > 0 && containerEl.clientWidth < 560);
        narrow();
        this.resizeObs?.disconnect();
        this.resizeObs = new ResizeObserver(narrow);
        this.resizeObs.observe(containerEl);
    }

    hide() { this.resizeObs?.disconnect(); this.resizeObs = null; this.pageOpen = false; }
}
