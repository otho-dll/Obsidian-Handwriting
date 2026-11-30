import type { ProjectionKind, V3 } from './types';

/**
 * A projection: screen point (x right, y DOWN – like SVG and the page) and a depth (larger = farther away).
 * `key` grows with the depth and is linear on the screen over a flat triangle, so it can be interpolated in the depth
 * buffer; `keyDepth` turns it back (the same for parallel views).
 * `viewDir(p)`: direction from the eye through p (for outlines: where the surface normal is perpendicular to it).
 */
export interface Projector {
    project(p: V3): { x: number; y: number; key: number; depth: number };
    keyDepth(key: number): number;
    viewDir(p: V3): V3;
}

const D2R = Math.PI / 180;
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Camera axes for a view from yaw ψ (around z; 0 = from the front, -y) and pitch θ (up from the horizon), degrees. */
export function cameraAxes(yawDeg: number, pitchDeg: number): { right: V3; up: V3; fwd: V3 } {
    const y = yawDeg * D2R, t = pitchDeg * D2R;
    const fwd: V3 = [-Math.sin(y) * Math.cos(t), Math.cos(y) * Math.cos(t), -Math.sin(t)];   // from the eye into the scene
    const right: V3 = [Math.cos(y), Math.sin(y), 0];
    const up: V3 = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]];
    return { right, up, fwd };
}

/** Parallel (orthographic) view. */
export function orthoView(yawDeg: number, pitchDeg: number): Projector {
    const { right, up, fwd } = cameraAxes(yawDeg, pitchDeg);
    return {
        project: (p) => { const d = dot(p, fwd); return { x: dot(p, right), y: -dot(p, up), key: d, depth: d }; },
        keyDepth: (k) => k,
        viewDir: () => fwd,
    };
}

/** Fixed angles of the isometric view (yaw, pitch). */
export const VIEW_ANGLES = {
    iso: { yaw: 45, pitch: 35.264 },
};

/** The projector of a view: isometric, or free (any angle). */
export function projector(kind: ProjectionKind, yaw: number, pitch: number): Projector {
    return kind === 'iso' ? orthoView(VIEW_ANGLES.iso.yaw, VIEW_ANGLES.iso.pitch) : orthoView(yaw, pitch);
}
