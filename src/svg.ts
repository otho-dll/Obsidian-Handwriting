/**
 * Inserts an SVG icon into an element without innerHTML: the SVG text is parsed as XML (DOMParser),
 * so it can't contain scripts or HTML. Used for the plugin icons (constant strings from icons.ts).
 */
const SVG_NS = 'http://www.w3.org/2000/svg';

export function svgElement(svg: string): SVGElement | null {
    const src = svg.includes('xmlns=') ? svg : svg.replace('<svg', `<svg xmlns="${SVG_NS}"`);
    const doc = new DOMParser().parseFromString(src, 'image/svg+xml');
    const root = doc.documentElement;
    if (!root || root.nodeName !== 'svg' || doc.getElementsByTagName('parsererror').length) return null;
    return activeDocument.importNode(root, true) as unknown as SVGElement;
}

/** Replaces the element content with an SVG icon. */
export function setSvg(el: HTMLElement, svg: string) {
    el.empty();
    const node = svgElement(svg);
    if (node) el.appendChild(node);
}

/** Appends an SVG icon at the end of the element (without clearing). */
export function appendSvg(el: HTMLElement, svg: string) {
    const node = svgElement(svg);
    if (node) el.appendChild(node);
}

/** A child SVG element with attributes (for drawings made in code: previews, symbols). */
export function svgEl<K extends keyof SVGElementTagNameMap>(parent: Element, tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
    const e = activeDocument.createElementNS(SVG_NS, tag);
    for (const k in attrs) e.setAttribute(k, String(attrs[k]));
    parent.appendChild(e);
    return e;
}

/** Path data of polylines ([x, y] points), rounded to 0.1. */
export function polylinePath(lines: [number, number][][]): string {
    const f1 = (v: number) => Math.round(v * 10) / 10;
    return lines.map(l => 'M' + l.map(p => f1(p[0]) + ' ' + f1(p[1])).join('L')).join('');
}
