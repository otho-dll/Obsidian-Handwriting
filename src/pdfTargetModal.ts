import { App, Modal, Notice } from 'obsidian';
import { pickDiskFolder } from './disk';
import { parsePageRange } from './pageRange';

/** The part of the File System Access API used for "Save as…" (Chromium; not in every TypeScript DOM library). */
export interface SaveFileHandle {
    name?: string;
    createWritable(): Promise<{ write(data: Uint8Array | Blob): Promise<void>; close(): Promise<void> }>;
}
type SaveFilePicker = (options: { suggestedName: string; types: { description: string; accept: Record<string, string[]> }[] }) => Promise<SaveFileHandle>;

export type PdfTarget =
    | { kind: 'vault'; path: string }
    | { kind: 'disk'; folder: string; name: string }
    | { kind: 'download'; name: string }
    | { kind: 'handle'; handle: SaveFileHandle };

export const cleanFileName = (n: string) => (n.replace(/\.pdf$/i, '').replace(/[\\/:*?"<>|]/g, '-').trim() || 'Note') + '.pdf';
export const joinPath = (folder: string, name: string) => { const f = folder.replace(/^\/+|\/+$/g, ''); return f ? `${f}/${name}` : name; };

/** Pages of the note offered for export: how many there are and which one is current (0-based). */
export interface PdfPagesInfo { count: number; current: number }

/**
 * "Pages" row: All / Current page / Range (e.g. "1-3, 5"). Returns a getter with the chosen 0-based
 * page indices, or null (with a notice) when the range is not valid.
 */
export function buildPagesChoice(parent: HTMLElement, info: PdfPagesInfo, onEnter: () => void): () => number[] | null {
    const all = Array.from({ length: info.count }, (_, i) => i);
    if (info.count <= 1) return () => all;
    let choice: 'all' | 'current' | 'range' = 'all';
    const row = parent.createDiv({ cls: 'hw-pdf-row hw-pdf-pages' });
    row.createEl('label', { text: `Pages (the note has ${info.count})` });
    const tabs = row.createDiv({ cls: 'hw-pdf-tabs' });
    const bAll = tabs.createEl('button', { text: 'All' });
    const bCur = tabs.createEl('button', { text: `Current (${info.current + 1})` });
    const bRange = tabs.createEl('button', { text: 'Range' });
    const rangeIn = row.createEl('input', { type: 'text' });
    rangeIn.placeholder = `e.g. 1-3, 5  (1–${info.count})`;
    const refresh = () => {
        bAll.toggleClass('is-active', choice === 'all');
        bCur.toggleClass('is-active', choice === 'current');
        bRange.toggleClass('is-active', choice === 'range');
        rangeIn.toggle(choice === 'range');
    };
    bAll.onclick = () => { choice = 'all'; refresh(); };
    bCur.onclick = () => { choice = 'current'; refresh(); };
    bRange.onclick = () => { choice = 'range'; refresh(); rangeIn.focus(); };
    rangeIn.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); onEnter(); } });
    refresh();
    return () => {
        if (choice === 'all') return all;
        if (choice === 'current') return [Math.max(0, Math.min(info.current, info.count - 1))];
        const pages = parsePageRange(rangeIn.value, info.count);
        if (!pages) { new Notice(`Enter valid page numbers, e.g. 1-3, 5 (the note has ${info.count} pages).`); rangeIn.focus(); }
        return pages;
    };
}

/** Small dialog with only the page choice (export modes that don't ask where to save). */
export class PdfPagesModal extends Modal {
    private resolved = false;
    constructor(app: App, private info: PdfPagesInfo, private done: (pages: number[] | null) => void) { super(app); }

    onOpen() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('hw-pdf-modal');
        this.titleEl.setText('Export to PDF');
        const go = () => { const p = getPages(); if (p) this.finish(p); };
        const getPages = buildPagesChoice(contentEl, this.info, go);
        const btns = contentEl.createDiv({ cls: 'hw-pdf-buttons' });
        btns.createEl('button', { text: 'Cancel' }).onclick = () => this.finish(null);
        const bOk = btns.createEl('button', { cls: 'mod-cta', text: 'Export' });
        bOk.onclick = go;
        window.setTimeout(() => bOk.focus(), 30);
    }

    private finish(p: number[] | null) {
        if (this.resolved) return;
        this.resolved = true;
        this.done(p);
        this.close();
    }

    onClose() {
        if (!this.resolved) { this.resolved = true; this.done(null); }
        this.contentEl.empty();
    }
}

export interface PdfModalOptions {
    /** Whether saving to a folder on the computer is possible (desktop version). */
    canDisk: boolean;
    /** Suggested folder on the computer. */
    diskFolder: string;
    /** Which target is selected initially. */
    startKind: 'vault' | 'disk';
}

/** Dialog choosing where to save the PDF: a folder in the vault or a folder on the computer. */
export class PdfTargetModal extends Modal {
    private resolved = false;
    constructor(app: App, private defName: string, private defFolder: string, private folders: string[], private opts: PdfModalOptions,
        private pages: PdfPagesInfo, private done: (r: { target: PdfTarget; pages: number[] } | null) => void) { super(app); }
    private getPages: () => number[] | null = () => null;

    onOpen() {
        const { contentEl } = this;
        contentEl.empty();
        contentEl.addClass('hw-pdf-modal');
        this.titleEl.setText('Export to PDF');
        const { canDisk } = this.opts;
        let kind: 'vault' | 'disk' = canDisk && this.opts.startKind === 'disk' ? 'disk' : 'vault';

        const nameRow = contentEl.createDiv({ cls: 'hw-pdf-row' });
        nameRow.createEl('label', { text: 'File name' });
        const nameIn = nameRow.createEl('input', { type: 'text' });
        nameIn.value = this.defName.replace(/\.pdf$/i, '');

        this.getPages = buildPagesChoice(contentEl, this.pages, () => save());

        const tabs = contentEl.createDiv({ cls: 'hw-pdf-tabs' });
        const tVault = tabs.createEl('button', { text: 'Folder in the vault' });
        const tDisk = tabs.createEl('button', { text: 'Folder on this computer' });
        if (!canDisk) tDisk.hide();

        const vaultRow = contentEl.createDiv({ cls: 'hw-pdf-row' });
        vaultRow.createEl('label', { text: 'Folder in the vault (empty = vault root)' });
        const folderIn = vaultRow.createEl('input', { type: 'text' });
        folderIn.value = this.defFolder;
        const listId = 'hw-pdf-folders-' + Math.random().toString(36).slice(2, 8);
        folderIn.setAttribute('list', listId);
        const dl = vaultRow.createEl('datalist');
        dl.id = listId;
        this.folders.forEach(f => dl.createEl('option', { value: f }));

        const diskRow = contentEl.createDiv({ cls: 'hw-pdf-row' });
        diskRow.createEl('label', { text: 'Folder on this computer (full path)' });
        const diskLine = diskRow.createDiv({ cls: 'hw-pdf-diskline' });
        const diskIn = diskLine.createEl('input', { type: 'text' });
        diskIn.value = this.opts.diskFolder;
        diskIn.placeholder = 'C:\\Users\\You\\Documents';
        const browse = diskLine.createEl('button', { text: 'Browse…' });
        browse.onclick = async () => {
            const picked = await pickDiskFolder(diskIn.value);
            if (picked) diskIn.value = picked;
            else new Notice('The folder picker is not available here: type the path instead.');
        };

        const btns = contentEl.createDiv({ cls: 'hw-pdf-buttons' });
        const bCancel = btns.createEl('button', { text: 'Cancel' });
        const bElse = btns.createEl('button', { text: 'Save as…' });
        const bSave = btns.createEl('button', { cls: 'mod-cta' });

        const refreshKind = () => {
            vaultRow.toggle(kind === 'vault');
            diskRow.toggle(kind === 'disk');
            tVault.toggleClass('is-active', kind === 'vault');
            tDisk.toggleClass('is-active', kind === 'disk');
            bSave.setText(kind === 'vault' ? 'Save in vault' : 'Save to computer');
        };
        tVault.onclick = () => { kind = 'vault'; refreshKind(); };
        tDisk.onclick = () => { kind = 'disk'; refreshKind(); };
        refreshKind();

        const save = () => {
            const name = cleanFileName(nameIn.value);
            if (kind === 'vault') {
                this.finish({ kind: 'vault', path: joinPath(folderIn.value.trim(), name) });
            } else {
                const folder = diskIn.value.trim();
                if (!folder) { new Notice('Choose a folder on this computer first.'); return; }
                this.finish({ kind: 'disk', folder, name });
            }
        };
        bSave.onclick = save;
        bCancel.onclick = () => this.finish(null);
        bElse.onclick = async () => {
            if (!this.getPages()) return;   // check the pages before the system dialog opens
            const name = cleanFileName(nameIn.value);
            const picker = (window as unknown as { showSaveFilePicker?: SaveFilePicker }).showSaveFilePicker;
            if (typeof picker === 'function') {
                try {
                    // We get the handle right away (user gesture); saving happens after the pages are rendered.
                    const handle = await picker({ suggestedName: name, types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] });
                    this.finish({ kind: 'handle', handle });
                } catch { /* selection canceled */ }
            } else {
                this.finish({ kind: 'download', name });
            }
        };
        for (const el of [nameIn, folderIn, diskIn]) el.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
        window.setTimeout(() => { nameIn.focus(); nameIn.select(); }, 30);
    }

    private finish(t: PdfTarget | null) {
        if (this.resolved) return;
        const pages = t ? this.getPages() : null;
        if (t && !pages) return;
        this.resolved = true;
        this.done(t && pages ? { target: t, pages } : null);
        this.close();
    }

    onClose() {
        if (!this.resolved) { this.resolved = true; this.done(null); }
        this.contentEl.empty();
    }
}
