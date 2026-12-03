import { defineMixin } from './mixin';
import { Notice, TFile, TFolder } from 'obsidian';
import { IMAGE_MAX_SIDE } from '../constants';
import { ImageItem, PageData } from '../types';
import { mimeFromPath, extFromMime, canvasToBlob, newId, blobToDataUrl } from '../utils';
import { VaultAdapter, isSafeRef, isSafeDataUrl, DATA_SUFFIX, LOCAL_PREFIX, dataDirFor, resolveRef, isLocalRef, historyAttachPath, ensureDir, writeDataMeta, readDataMeta, copyLocalRef } from '../dataFolder';

/** File types the "move images into the hidden folder" command may move. */
const MOVABLE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif', 'pdf']);
/** File types that can be embedded in the note (as data:image URLs). */
const EMBEDDABLE_EXT = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'svg', 'avif']);

/** The bytes of a data:image URL and its file extension. */
function dataUrlBytes(url: string): { data: ArrayBuffer; ext: string } | null {
    const m = /^data:(image\/[a-z0-9.+-]+);base64,(.*)$/is.exec(url);
    if (!m) return null;
    try {
        const bin = atob(m[2]);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return { data: out.buffer, ext: extFromMime(m[1].toLowerCase()) };
    } catch {
        return null;
    }
}

/** Image and attachment files of the note (hidden data folder, image URLs). */
export const assetsMixin = defineMixin({
    // --- IMAGE FILES IN THE VAULT ---
    // Images go to the attachment folder configured in Obsidian, into a subfolder named after the note.
    // Attachment folder per Obsidian settings for a note at the given path (no side effects); null = cannot be determined.
    attachmentBaseDir(notePath: string): string | null {
        // Vault.getConfig is not in the public API typings (it exists in every Obsidian version).
        const vault = this.app.vault as unknown as { getConfig?: (key: string) => unknown };
        const cfg = vault.getConfig?.('attachmentFolderPath');
        if (typeof cfg !== 'string') return null;
        const noteDir = notePath.includes('/') ? notePath.slice(0, notePath.lastIndexOf('/')) : '';
        const join = (a: string, b: string) => a && b ? `${a}/${b}` : (a || b);
        const p = cfg.trim();
        if (p === '' || p === '/') return '';
        if (p === '.' || p === './') return noteDir;
        if (p.startsWith('./')) return join(noteDir, p.slice(2).replace(/^\/+|\/+$/g, ''));
        return p.replace(/^\/+|\/+$/g, '');
    },

    adapterA(): VaultAdapter { return this.app.vault.adapter; },

    // By default images go to the hidden data folder next to the note (.<name>.hnote-data/attachments)
    // and are stored in the note as a relative path "@/attachments/…". Optionally: Obsidian's attachment folder.
    async getAssetDir(): Promise<string> {
        const note = this.file;
        const name = note?.basename ?? 'note';
        let attDir: string | null = note ? this.attachmentBaseDir(note.path) : null;
        if (attDir === null) {
            // Fallback: Obsidian's official attachment path query
            attDir = '';
            try {
                const fm = this.app.fileManager;
                if (note && typeof fm.getAvailablePathForAttachment === 'function') {
                    const probe = await fm.getAvailablePathForAttachment('handwriting-probe.png', note.path);
                    const i = probe.lastIndexOf('/');
                    attDir = i >= 0 ? probe.slice(0, i) : '';
                } else {
                    attDir = note?.parent?.path ?? '';
                }
            } catch {
                attDir = note?.parent?.path ?? '';
            }
        }
        if (attDir === '/') attDir = '';
        return `${attDir ? attDir + '/' : ''}${name}`;
    },

    // After renaming / moving a note, moves its image folder along and fixes the stored paths,
    // so old paths don't point to a missing folder (and new images don't land somewhere else).
    async onNoteRenamed(oldPath: string) {
        const note = this.file;
        if (!note) return;
        const oldBase = this.attachmentBaseDir(oldPath);
        const newBase = this.attachmentBaseDir(note.path);
        if (oldBase === null || newBase === null) return;
        const oldName = oldPath.slice(oldPath.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '');
        const oldDir = oldBase ? `${oldBase}/${oldName}` : oldName;
        const newDir = newBase ? `${newBase}/${note.basename}` : note.basename;
        if (oldDir === newDir) return;
        // Another note with the same name may share this folder – then we leave it alone.
        if (this.app.vault.getFiles().some(f => f.extension === 'hnote' && f !== note && f.basename === oldName)) return;
        const folder = this.app.vault.getAbstractFileByPath(oldDir);
        if (!(folder instanceof TFolder) || this.app.vault.getAbstractFileByPath(newDir)) return;
        try {
            const parent = newDir.includes('/') ? newDir.slice(0, newDir.lastIndexOf('/')) : '';
            if (parent) await this.ensureFolder(parent);
            await this.app.fileManager.renameFile(folder, newDir);
        } catch (e) {
            console.error('Handwriting: could not move the attachments folder', e);
            return;
        }
        const fix = (p?: string) => (p && p.startsWith(oldDir + '/')) ? newDir + p.slice(oldDir.length) : p;
        for (const page of this.noteData.pages) {
            page.bgPath = fix(page.bgPath);
            for (const im of page.images ?? []) im.path = fix(im.path);
        }
        this.assetUrls.forEach(url => URL.revokeObjectURL(url));
        this.assetUrls.clear();
        this.requestSave();
    },

    /**
     * Moves this note's images and PDF pages (saved earlier in a regular folder) into its hidden data folder.
     * The originals go to the trash only when no other note uses them.
     */
    async moveAttachmentsToHidden() {
        if (!this.canEdit() || !this.file) return;
        const notePath = this.file.path;
        const old = new Set<string>();
        let embedded = 0;
        for (const p of this.noteData.pages) {
            if (p.bgPath && !isLocalRef(p.bgPath)) old.add(p.bgPath);
            if (!p.bgPath && isSafeDataUrl(p.bgImage)) embedded++;
            for (const im of p.images ?? []) {
                if (im.path && !isLocalRef(im.path)) old.add(im.path);
                if (!im.path && isSafeDataUrl(im.data)) embedded++;
            }
        }
        if (old.size === 0 && embedded === 0) { new Notice('All images of this note are already in its hidden folder.'); return; }
        const notice = new Notice('Moving images…', 0);
        await this.snapshotNow('manual');
        const a = this.adapterA();
        const dir = `${dataDirFor(notePath)}/attachments`;
        await ensureDir(a, dir);
        // Images embedded in the note file become files in the hidden folder (the same image only once).
        const fromData = new Map<string, string>();
        const extract = async (url: string): Promise<string | null> => {
            const known = fromData.get(url);
            if (known) return known;
            const bytes = dataUrlBytes(url);
            if (!bytes) return null;
            const name = `${newId()}.${bytes.ext}`;
            await a.writeBinary(`${dir}/${name}`, bytes.data);
            const ref = `${LOCAL_PREFIX}attachments/${name}`;
            fromData.set(url, ref);
            return ref;
        };
        for (const p of this.noteData.pages) {
            if (!p.bgPath && p.bgImage && isSafeDataUrl(p.bgImage)) {
                const ref = await extract(p.bgImage);
                if (ref) { p.bgPath = ref; delete p.bgImage; }
            }
            for (const im of p.images ?? []) {
                if (im.path || !im.data || !isSafeDataUrl(im.data)) continue;
                const ref = await extract(im.data);
                if (ref) { im.path = ref; delete im.data; }
            }
        }
        const map = new Map<string, string>();
        for (const p of old) {
            const f = this.app.vault.getAbstractFileByPath(p);
            // Only image / PDF files are moved – a crafted note can't make this command move other notes.
            if (!(f instanceof TFile) || !MOVABLE_EXT.has(f.extension.toLowerCase())) continue;
            let name = f.name;
            if (await a.exists(`${dir}/${name}`)) name = `${newId()}.${f.extension}`;
            await a.writeBinary(`${dir}/${name}`, await this.app.vault.readBinary(f));
            map.set(p, `${LOCAL_PREFIX}attachments/${name}`);
        }
        for (const p of this.noteData.pages) {
            if (p.bgPath && map.has(p.bgPath)) p.bgPath = map.get(p.bgPath);
            for (const im of p.images ?? []) if (im.path && map.has(im.path)) im.path = map.get(im.path);
        }
        await writeDataMeta(a, notePath, this.noteData.id);
        this.requestSave();
        await this.save();
        const trashed = await this.trashUnusedOriginals([...map.keys()]);
        notice.hide();
        const n = map.size + fromData.size;
        new Notice(`Moved ${n} image${n === 1 ? '' : 's'} to the note's hidden folder${trashed < map.size ? ` (${map.size - trashed} original${map.size - trashed === 1 ? ' is' : 's are'} still used by other notes and stayed in place)` : ''}.`, 8000);
    },

    /**
     * Moves the vault files at `paths` to the trash – only those no other note uses (and folders left empty).
     * Returns how many were trashed.
     */
    async trashUnusedOriginals(paths: string[]): Promise<number> {
        if (paths.length === 0) return 0;
        const others = this.app.vault.getFiles().filter(f => f.extension === 'hnote' && f !== this.file);
        const texts = await Promise.all(others.map(f => this.app.vault.cachedRead(f).catch(() => '')));
        let trashed = 0;
        const parents = new Set<TFolder>();
        for (const p of paths) {
            if (texts.some(t => t.includes(JSON.stringify(p).slice(1, -1)))) continue;
            const f = this.app.vault.getAbstractFileByPath(p);
            if (!(f instanceof TFile)) continue;
            if (f.parent) parents.add(f.parent);
            try { await this.app.fileManager.trashFile(f); trashed++; } catch { /* stays */ }
        }
        for (const folder of parents) {
            if (folder.children.length === 0 && folder.path !== '/') { try { await this.app.fileManager.trashFile(folder); } catch { /* stays */ } }
        }
        return trashed;
    },

    /**
     * Puts this note's images and PDF pages into the note file itself (data: URLs), so the one .hnote file holds
     * everything. Files in the hidden folder are cleaned up by the usual attachment housekeeping (older versions
     * still find them); files in the vault go to the trash when no other note uses them.
     */
    async embedAttachments() {
        if (!this.canEdit() || !this.file) return;
        const file = this.file, note = this.noteData;
        const same = () => this.file === file && this.noteData === note;
        const refs = new Set<string>();
        for (const p of note.pages) {
            if (p.bgPath) refs.add(p.bgPath);
            for (const im of p.images ?? []) if (im.path) refs.add(im.path);
        }
        if (refs.size === 0) { new Notice('All images of this note are already inside the note file.'); return; }
        const notice = new Notice('Embedding images…', 0);
        try {
            await this.snapshotNow('manual');
            const map = new Map<string, string>();
            let failed = 0;
            for (const ref of refs) {
                const ext = (ref.split('.').pop() ?? '').toLowerCase();
                const bytes = EMBEDDABLE_EXT.has(ext) ? await this.readAssetBytes(ref) : null;
                if (!same()) return;
                if (!bytes) { failed++; continue; }
                map.set(ref, await blobToDataUrl(new Blob([bytes], { type: mimeFromPath(ref) })));
            }
            if (!same()) return;
            for (const p of note.pages) {
                const bg = p.bgPath ? map.get(p.bgPath) : undefined;
                if (bg) { p.bgImage = bg; delete p.bgPath; }
                for (const im of p.images ?? []) {
                    const d = im.path ? map.get(im.path) : undefined;
                    if (d) { im.data = d; delete im.path; }
                }
            }
            if (map.size === 0) { new Notice('The images of this note could not be read – nothing was embedded.'); return; }
            this.requestSave();
            await this.save();
            const vaultFiles = [...map.keys()].filter(r => !isLocalRef(r));
            await this.trashUnusedOriginals(vaultFiles);
            this.scheduleAttachSync();
            new Notice(`Embedded ${map.size} image${map.size === 1 ? '' : 's'} into the note file${failed ? ` (${failed} could not be read and stayed as files)` : ''}.`, 8000);
        } finally {
            notice.hide();
        }
    },

    /**
     * A note copied with "Make a copy" doesn't have its own data folder yet. We look next to it for a folder
     * with the same note id and copy the attachments from it (not the history – the copy starts its own).
     */
    async repairDataFolder() {
        const file = this.file;
        if (!file || this.readOnly) return;
        const note = this.noteData;
        // After every wait: the view may show another note by now – then nothing here may touch it.
        const same = () => this.file === file && this.noteData === note;
        const refs = new Set<string>();
        for (const p of this.noteData.pages) {
            if (isLocalRef(p.bgPath)) refs.add(p.bgPath);
            for (const im of p.images ?? []) if (isLocalRef(im.path)) refs.add(im.path);
        }
        if (refs.size === 0) return;
        const a = this.adapterA();
        const own = dataDirFor(file.path);
        if (await a.exists(own) || !same()) return;
        const parent = file.parent?.path && file.parent.path !== '/' ? file.parent.path : '';
        let listing: { folders: string[] };
        try { listing = await a.list(parent || '/'); } catch { return; }
        for (const dir of listing.folders) {
            const name = dir.slice(dir.lastIndexOf('/') + 1);
            if (!name.startsWith('.') || !name.endsWith(DATA_SUFFIX)) continue;
            const meta = await readDataMeta(a, dir);
            if (!same()) return;
            if (!meta?.id || meta.id !== note.id) continue;
            const srcNote = `${parent ? parent + '/' : ''}${name.slice(1, -DATA_SUFFIX.length)}.hnote`;
            if (srcNote === file.path) continue;
            for (const ref of refs) { try { await copyLocalRef(a, srcNote, file.path, ref); } catch { /* missing file */ } }
            if (!same()) return;
            // The copy gets its own id (so the next copy doesn't confuse the source).
            note.id = newId();
            await writeDataMeta(a, file.path, note.id);
            if (!same()) return;
            this.requestSave();
            this.releaseAssets();
            this.pageViews.forEach((v, i) => { v.imgEls.forEach(el => { el.removeAttribute('src'); delete el.dataset.src; }); if (v.active) { this.redrawPage(i, false); void this.loadBg(i); } });
            return;
        }
    },

    async ensureFolder(path: string) {
        let cur = '';
        for (const part of path.split('/')) {
            if (!part) continue;
            cur = cur ? `${cur}/${part}` : part;
            if (!this.app.vault.getAbstractFileByPath(cur)) {
                try { await this.app.vault.createFolder(cur); } catch { /* may have been created in parallel */ }
            }
        }
    },

    /** Saves an image file and returns the path to store in the note ("@/attachments/…" or a vault path). */
    async saveAsset(data: ArrayBuffer, ext: string): Promise<string | null> {
        // Inside the note file: no file at all – the callers store the image as a data: URL in the note.
        if (this.plugin.settings.attachmentLocation === 'embedded') return null;
        try {
            const name = `${newId()}.${ext}`;
            if (this.plugin.settings.attachmentLocation === 'hidden' && this.file) {
                const a = this.adapterA();
                const dir = `${dataDirFor(this.file.path)}/attachments`;
                await ensureDir(a, dir);
                await a.writeBinary(`${dir}/${name}`, data);
                await writeDataMeta(a, this.file.path, this.noteData.id);
                return `${LOCAL_PREFIX}attachments/${name}`;
            }
            const dir = await this.getAssetDir();
            await this.ensureFolder(dir);
            const path = `${dir}/${name}`;
            await this.app.vault.createBinary(path, data);
            return path;
        } catch (e) {
            console.error('Handwriting: could not save asset', e);
            return null;
        }
    },

    /** Image URL to display. The cache is keyed by the stored path, so it survives renaming the note. */
    async getAssetUrl(ref: string): Promise<string | null> {
        const cached = this.assetUrls.get(ref);
        if (cached) return cached;
        let pending = this.assetLoading.get(ref);
        if (!pending) {
            const gen = this.assetGen;
            const job: Promise<string | null> = (async () => {
                try {
                    const buf = await this.readAssetBytes(ref);
                    if (!buf) return null;
                    if (gen !== this.assetGen) return null;   // another note is in the view now
                    const url = URL.createObjectURL(new Blob([buf], { type: mimeFromPath(ref) }));
                    this.assetUrls.set(ref, url);
                    return url;
                } catch {
                    return null;
                }
            })().then(url => { if (this.assetLoading.get(ref) === job) this.assetLoading.delete(ref); return url; });
            pending = job;
            this.assetLoading.set(ref, pending);
        }
        return pending;
    },

    /** The bytes of an image file the note refers to (vault path or "@/…"), null when it can't be found. */
    async readAssetBytes(ref: string): Promise<ArrayBuffer | null> {
        try {
            if (!isSafeRef(ref)) return null;
            const path = this.file ? resolveRef(this.file.path, ref) : ref;
            const f = this.app.vault.getAbstractFileByPath(path);
            const alt = this.file ? historyAttachPath(this.file.path, ref) : null;
            if (f instanceof TFile) return await this.app.vault.readBinary(f);
            if (await this.app.vault.adapter.exists(path)) return await this.app.vault.adapter.readBinary(path);   // hidden folder
            if (alt && await this.app.vault.adapter.exists(alt)) return await this.app.vault.adapter.readBinary(alt);   // set-aside image (undone removal, older version)
            return null;
        } catch {
            return null;
        }
    },

    async getPageBgUrl(page: PageData): Promise<string | null> {
        if (page.bgPath) return this.getAssetUrl(page.bgPath);
        return page.bgImage ?? null;
    },

    async getImageUrl(img: ImageItem): Promise<string | null> {
        if (img.path) return this.getAssetUrl(img.path);
        return img.data ?? null;
    },

    // Scales down images that are too large; returns bytes ready to save.
    async prepareImage(blob: Blob): Promise<{ data: ArrayBuffer; ext: string; w: number; h: number; type: string } | null> {
        try {
            const bmp = await createImageBitmap(blob);
            const w = bmp.width, h = bmp.height;
            const maxSide = Math.max(w, h);
            if (maxSide <= IMAGE_MAX_SIDE) {
                bmp.close();
                const type = blob.type || 'image/png';
                return { data: await blob.arrayBuffer(), ext: extFromMime(type), w, h, type };
            }
            const k = IMAGE_MAX_SIDE / maxSide;
            const cw = Math.max(1, Math.round(w * k)), ch = Math.max(1, Math.round(h * k));
            const canvas = createEl('canvas');
            canvas.width = cw;
            canvas.height = ch;
            canvas.getContext('2d')!.drawImage(bmp, 0, 0, cw, ch);
            bmp.close();
            const keepAlpha = blob.type === 'image/png' || blob.type === 'image/webp' || blob.type === 'image/gif';
            const type = keepAlpha ? 'image/png' : 'image/jpeg';
            const out = await canvasToBlob(canvas, type, 0.92);
            canvas.width = 0;
            if (!out) return null;
            return { data: await out.arrayBuffer(), ext: extFromMime(type), w: cw, h: ch, type };
        } catch {
            return null;
        }
    },
});
export type AssetsMethods = typeof assetsMixin;
