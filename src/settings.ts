import { PageTemplate } from './templates';
import { DEFAULT_QUICK_ACTIONS } from './quickActions';

export interface HandwritingSettings {
    /** How many folder levels (counting from the nearest) go into the name of a new note. */
    folderLevels: 1 | 2 | 3;
    /** 'abbr' = abbreviation (initials or 3 letters), 'full' = full folder name. */
    folderStyle: 'abbr' | 'full';
    /** Separator between folder names and between the name and the date. */
    separator: string;
    /** What the name of a new note consists of. */
    nameMode: 'folderDate' | 'folder' | 'date';
    /** Date separator (the format is always DD-MM-YYYY; "/" is not allowed in file names). */
    dateSeparator: '-' | '.' | '_' | ' ';
    /** 'dmy' = day, month, year; 'dm' = day and month only. */
    dateParts: 'dmy' | 'dm';
    /** A new note continues a numbered series of the folder (ćw1, ćw2 → ćw3) instead of using the name scheme. */
    continueSeries: boolean;
    /** Old date format setting (migration only). */
    dateFormat?: string;
    /** Selection mode last picked in the toolbar (lasso or rectangle); no longer a setting of its own (3.22). */
    selectMode: 'lasso' | 'rect';

    /** Pen pressure sensitivity (stroke width depends on pressure). */
    pressureEnabled: boolean;
    pressureSensitivity: number;   // 0..1

    /** Palm rejection: 'off', 'auto' (a finger is ignored when the pen is near or the touch is large), 'strict' (fingers never scroll). */
    palmRejection: 'off' | 'auto' | 'strict';
    palmPenTimeout: number;        // ms after the last pen activity during which touch is ignored
    palmContactSize: number;       // px; touches wider than this are treated as a palm (0 = don't check)
    /** Two-finger zoom (can be turned off if a hand zooms the view by accident). */
    pinchZoom: boolean;
    /** Dragging with the middle mouse button moves the page. */
    middleMousePan: boolean;
    /** Key (KeyboardEvent.code) held while dragging with the left mouse button moves the page ('' = off). */
    panKey: string;
    /** Key that opens the radial menu at the mouse pointer, e.g. "KeyQ" or "Ctrl+Shift+KeyR" ('' = none). */
    radialKey: string;
    /** The Hand tool was put into the ⋯ menu once (it is off the toolbar by default). */
    handToolIntro?: boolean;
    /**
     * Options of the active tool: popups (tap the tool again), a floating dock under the toolbar, or the same dock
     * upright at the edge opposite the pages handle, following the height the pen writes at ('side').
     */
    toolOptionsLayout: 'popup' | 'dock' | 'side';

    /** Thin / medium / thick widths (page pixels) of the pen, the highlighter and shapes. */
    penSizes: number[];
    highSizes: number[];
    shapeSizes: number[];

    /** Pen and highlighter colors (5 each). */
    penPalette: string[];
    highlighterPalette: string[];

    /** Side of the pages panel. */
    pagesPanelSide: 'right' | 'left';
    /** A small handle at the edge of the view that opens the pages panel (tap, drag, or a finger swipe from that edge). */
    pagesPanelHandle: boolean;
    /** Thumbnail columns in the pages panel. */
    pagesPanelColumns: 1 | 2 | 3;
    /** Two pages side by side: never, automatically when a pair fits the view width, or always. */
    twoPageMode: 'off' | 'auto' | 'always';
    /** Two-page view with an odd number of pages: the last page sits alone (1-2, 3-4, 5) or the first one (1 | 2-3 | 4-5). */
    twoPageAlone: 'last' | 'first';
    /** Pages other than the current one are slightly dimmed (with 2+ pages). */
    dimInactivePages: boolean;
    /** The pages panel button was added to the toolbar (one-time, 3.15). */
    pagesPanelIntro?: boolean;
    circuitIntro?: boolean;
    /** Options of the circuit editor (⚙: numbering, junction dots, + on all branches, ask for a label). */
    circuitLook?: { autoNum: boolean; dots: boolean; allPlus: boolean; askLabel: boolean };
    /** The pages panel button left the toolbar once the handle came (one-time, 3.22). */
    pagesHandleIntro?: boolean;

    /** Default page pattern and paper color (for notes without their own settings). */
    defaultTemplate: PageTemplate;
    defaultPaper: string;
    /** New notes: 'light' (as before) or 'dark' – black paper saved in the note and a white pen. */
    newNoteStyle: 'light' | 'dark';

    /** PDF export resolution (multiplier relative to the on-screen size). */
    pdfScale: 2 | 3 | 4;
    /** Where to save PDFs: 'ask' = ask every time, 'folder' = default folder, 'note' = next to the note. */
    pdfExportMode: 'ask' | 'folder' | 'disk' | 'note';
    pdfExportFolder: string;
    pdfLastFolder: string;
    /** Folder on the computer (outside the vault) – desktop only. */
    pdfExportDiskFolder: string;
    /** Last target used in the export dialog: 'vault' or 'disk'. */
    pdfLastKind: 'vault' | 'disk';
    pdfLastDisk: string;

    /**
     * Pen side button. 'swap': a click switches between the current and the previous tool; 'hold': strokes drawn
     * with the button held use `penHoldTool`; 'radial': a ring of tools, colors and undo around the pen.
     */
    penButtonAction: 'none' | 'snip' | 'menu' | 'undo' | 'redo' | 'swap' | 'hold' | 'radial';
    /** Radial menu: the tools / actions on the outer ring (in order, clockwise from the top) and its own colors inside (0–4). */
    radialItems: string[];
    radialColors: string[];
    /** Radial menu colors shown while the highlighter is the active tool (0–4; by default the highlighter palette). */
    radialHighlighterColors: string[];
    /** Function plots go into the note as ink (pen strokes) rather than an image – the last choice in the plot dialog. */
    plotAsInk: boolean;
    /** Radial menu size (rings and fields). */
    radialSize: 'compact' | 'normal' | 'large';
    /** Colors added with "+" in the Insert solid dialog (its own list – the pen palette is separate). */
    solidColors: string[];
    /** Tool used while the side button is held ('hold'). */
    penHoldTool: 'pen' | 'lasso' | 'eraser' | 'highlighter';
    /** Eraser vs highlighter: 'off' = never erased, 'whole' = removes the whole stroke at a touch, 'partial' = cuts pieces out. */
    highlighterErase: 'off' | 'whole' | 'partial';
    /** Menu on a long finger press on the page. */
    longPressMenu: boolean;
    /** Finger hold time (ms) needed to open the menu. */
    longPressMs: number;
    /** Toolbar shortcuts (action ids from quickActions.ts). */
    quickActions: string[];
    /** Toolbar buttons moved to the "More" menu (ids from TOOLBAR_ITEMS). */
    toolbarHidden: string[];
    /** Favorite zoom levels (up to 4) and the zoom notes open at (0 = the last zoom used in the note). */
    zoomPresets: number[];
    openZoom: number;
    /** OLED care: dark paper on screen, fading toolbar while writing, pixel shift, dimming when idle. */
    oledDarkPaper: boolean;
    oledDimToolbar: boolean;
    oledPixelShift: boolean;
    oledIdleDim: boolean;
    /** After how many minutes without input the note view dims. */
    oledIdleMinutes: number;
    /** Diagnostic log in the developer console (position memory, page thumbnails). */
    debugLog: boolean;
    /** Canvas resolution: fewer pixels = smoother writing at high zoom, but less sharp strokes. */
    canvasQuality: 'high' | 'balanced' | 'fast';
    /** The pen stroke being written is drawn on a separate low-latency screen layer (cost independent of zoom). */
    lowLatencyInk: boolean;
    /** Small overlay with frame times and long tasks (diagnostics). */
    perfOverlay: boolean;
    /** Eraser vs shapes (and pieces of partly erased shapes): 'off' = never erased, 'whole' = removes the whole shape, 'partial' = cuts a piece out. */
    shapeErase: 'off' | 'whole' | 'partial';

    /**
     * Where pasted images and PDF pages are stored: the plugin's hidden folder, Obsidian's attachment folder, or
     * inside the note file itself (as data: URLs – one self-contained file, but a bigger one).
     */
    attachmentLocation: 'hidden' | 'vault' | 'embedded';

    /** Version history: automatic note snapshots in the note's hidden folder. */
    historyEnabled: boolean;
    /** How often (at most, in minutes) a snapshot is made while working. */
    historyInterval: number;
    /** After how many days snapshots are deleted. */
    historyKeepDays: number;
    /** Space limit for the history of one note (MB). */
    historyMaxMB: number;

    /** Remembered tool settings (thickness, colors). */
    memory: ToolMemory;

    /** Last view position in each note (to return where you stopped). */
    lastPositions: Record<string, LastPosition>;
}

export interface LastPosition { page: number; off: number; zoom: number; t: number; }

export interface ToolMemory {
    sizes: { pen: number; highlighter: number; eraser: number; shape: number };
    penColor: string;
    highlighterColor: string;
    customPen: string[];
    customHigh: string[];
    shapeColor: string;
    /** Fill color of new filled shapes ('' = the same as the outline). */
    shapeFillColor: string;
    customShape: string[];
    shapeType: 'line' | 'rect' | 'ellipse' | 'triangle';
    shapeDash: 'solid' | 'dashed' | 'dotted' | 'dashdot';
    /** Shape fill: none, solid color or a light (semi-transparent) fill. */
    shapeFill: 'none' | 'solid' | 'light';
    /** Outline of rectangles / ellipses / triangles (off = only the fill is drawn). */
    shapeOutline: boolean;
    shapeArrow: boolean;
    /** Triangle tool: right triangle (false = isosceles). */
    shapeTriRight: boolean;
    /** Line tool: right-angle path (KiCad-like wires – every lift of the pen makes a 90° corner). */
    shapeOrtho: boolean;
    /** Highlighter: round ends and corners like a felt-tip marker (false = flat, chisel-like ends). */
    highlighterRound: boolean;
    /** Bucket tool: fill color ('' = the first highlighter color), light fill, gap tolerance 0–2. */
    fillColor: string;
    fillLight: boolean;
    fillGap: number;
}

export function defaultMemory(): ToolMemory {
    return { sizes: { pen: 1, highlighter: 1, eraser: 1, shape: 1 }, penColor: '', highlighterColor: '', customPen: [], customHigh: [], shapeColor: '', shapeFillColor: '', customShape: [], shapeType: 'rect', shapeDash: 'solid', shapeFill: 'none', shapeOutline: true, shapeArrow: false, shapeTriRight: false, shapeOrtho: false, highlighterRound: false, fillColor: '', fillLight: true, fillGap: 1 };
}

export const DEFAULT_PEN_SIZES = [0.5, 1, 2];
export const DEFAULT_HIGH_SIZES = [15, 25, 35];
export const DEFAULT_SHAPE_SIZES = [1.5, 3, 5];
/** Allowed range of the thickness values (Settings → Pen → Thickness). */
export const SIZE_LIMITS = { pen: [0.1, 20], high: [2, 80], shape: [0.1, 20] } as const;

/** Three ascending widths within [min, max]; anything else falls back to the defaults. */
export function cleanSizes(v: unknown, def: number[], min: number, max: number): number[] {
    if (!Array.isArray(v) || v.length !== 3 || !v.every(x => typeof x === 'number' && isFinite(x))) return [...def];
    return (v as number[]).map(x => Math.round(Math.max(min, Math.min(max, x)) * 100) / 100).sort((a, b) => a - b);
}

export const DEFAULT_PEN_PALETTE = ['#000000', '#dc2626', '#2563eb', '#16a34a', '#737373'];
export const DEFAULT_HIGHLIGHTER_PALETTE = ['#facc15', '#60a5fa', '#4ade80', '#f472b6', '#fb923c'];

export const DEFAULT_SETTINGS: HandwritingSettings = {
    folderLevels: 1,
    folderStyle: 'abbr',
    separator: '-',
    nameMode: 'date',
    dateSeparator: '.',
    dateParts: 'dm',
    continueSeries: true,
    selectMode: 'lasso',
    pressureEnabled: true,
    pressureSensitivity: 0.5,
    palmRejection: 'auto',
    palmPenTimeout: 450,
    palmContactSize: 40,
    pinchZoom: true,
    middleMousePan: true,
    panKey: 'Space',
    radialKey: 'Shift+KeyR',
    toolOptionsLayout: 'dock',
    penPalette: [...DEFAULT_PEN_PALETTE],
    highlighterPalette: [...DEFAULT_HIGHLIGHTER_PALETTE],
    pagesPanelSide: 'right',
    pagesPanelColumns: 2,
    pagesPanelHandle: true,
    twoPageMode: 'off',
    twoPageAlone: 'last',
    dimInactivePages: false,
    defaultTemplate: 'dots',
    defaultPaper: '#ffffff',
    newNoteStyle: 'light',
    pdfScale: 3,
    pdfExportMode: 'ask',
    pdfExportFolder: '',
    pdfExportDiskFolder: '',
    pdfLastKind: 'vault',
    pdfLastDisk: '',
    pdfLastFolder: '',
    penButtonAction: 'radial',
    radialItems: ['pen', 'highlighter', 'lasso', 'shape', 'minicalc'],
    radialColors: ['#000000', '#dc2626', '#2563eb', '#1fb800'],
    radialHighlighterColors: DEFAULT_HIGHLIGHTER_PALETTE.slice(0, 4),
    plotAsInk: true,
    radialSize: 'compact',
    solidColors: [],
    penHoldTool: 'eraser',
    highlighterErase: 'whole',
    longPressMenu: true,
    longPressMs: 900,
    penSizes: [...DEFAULT_PEN_SIZES],
    highSizes: [...DEFAULT_HIGH_SIZES],
    shapeSizes: [...DEFAULT_SHAPE_SIZES],
    quickActions: [...DEFAULT_QUICK_ACTIONS],
    toolbarHidden: ['hand'],
    debugLog: false,
    zoomPresets: [],
    openZoom: 0,
    oledDarkPaper: false,
    oledDimToolbar: false,
    oledPixelShift: false,
    oledIdleDim: false,
    oledIdleMinutes: 3,
    canvasQuality: 'balanced',
    lowLatencyInk: true,
    perfOverlay: false,
    shapeErase: 'partial',
    attachmentLocation: 'hidden',
    historyEnabled: false,
    historyInterval: 10,
    historyKeepDays: 30,
    historyMaxMB: 50,
    memory: defaultMemory(),
    lastPositions: {},
};
