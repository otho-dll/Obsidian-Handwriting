import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeSnapshot, readSnapshot, readSnapshotRaw, listSnapshots, BLOB_DIR, BLOB_REF_RE } from '../src/versionStore';
import type { VaultAdapter } from '../src/dataFolder';

/** An in-memory vault adapter. */
function memAdapter() {
    const files = new Map<string, string | ArrayBuffer>();
    const dirs = new Set<string>(['']);
    const parent = (p: string) => p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '';
    const a: VaultAdapter = {
        exists: async (p) => files.has(p) || dirs.has(p),
        mkdir: async (p) => { let cur = ''; for (const part of p.split('/')) { cur = cur ? `${cur}/${part}` : part; dirs.add(cur); } },
        list: async (p) => ({ files: [...files.keys()].filter(f => parent(f) === p), folders: [...dirs].filter(d => d && parent(d) === p) }),
        read: async (p) => { const v = files.get(p); if (typeof v !== 'string') throw new Error('missing ' + p); return v; },
        write: async (p, d) => { files.set(p, d); },
        readBinary: async (p) => { const v = files.get(p); if (!(v instanceof ArrayBuffer)) throw new Error('missing ' + p); return v; },
        writeBinary: async (p, d) => { files.set(p, d); },
        remove: async (p) => { files.delete(p); },
        rename: async (f, t) => { const v = files.get(f); if (v === undefined) throw new Error('missing'); files.delete(f); files.set(t, v); },
        stat: async (p) => files.has(p) ? { size: 1, mtime: 0 } : null,
    };
    return { a, files };
}

const bigImage = (c: string) => 'data:image/jpeg;base64,' + c.repeat(4000);
const note = (strokes: number, img: string) => JSON.stringify({ v: 3, id: 'n1', pages: [{ strokes: Array(strokes).fill({ points: [[0, 0], [1, 1]], color: '#000000', width: 2, isHighlighter: false }), bgImage: img, images: [{ id: 'i', x: 0, y: 0, w: 1, h: 1, data: img }] }] });

test('embedded images are kept once in history/blobs and put back when a version is read', async () => {
    const { a, files } = memAdapter();
    const dir = 'n/.x.hnote-data/history';
    const img = bigImage('QUJD');
    const t1 = note(1, img), t2 = note(2, img);
    await writeSnapshot(a, dir, t1, 'auto', Date.UTC(2026, 0, 1));
    await writeSnapshot(a, dir, t2, 'auto', Date.UTC(2026, 0, 2));
    const blobs = [...files.keys()].filter(f => f.startsWith(`${dir}/${BLOB_DIR}/`));
    assert.equal(blobs.length, 1, 'the same image is stored once');
    const list = await listSnapshots(a, dir);
    assert.equal(list.length, 2);
    for (const v of list) {
        const raw = await readSnapshotRaw(a, v.path);
        assert.ok(!raw.includes('data:image'), 'the stored snapshot holds no image data');
        assert.equal([...raw.matchAll(BLOB_REF_RE)].length, 2);
    }
    const texts = await Promise.all(list.map(v => readSnapshot(a, v.path)));
    assert.deepEqual(new Set(texts), new Set([t1, t2]));
});

test('small images stay inside the snapshot', async () => {
    const { a, files } = memAdapter();
    const dir = 'h';
    const t = note(1, 'data:image/png;base64,QUJD');
    await writeSnapshot(a, dir, t, 'auto');
    assert.equal([...files.keys()].filter(f => f.includes(`/${BLOB_DIR}/`)).length, 0);
    const [v] = await listSnapshots(a, dir);
    assert.equal(await readSnapshot(a, v.path), t);
});
