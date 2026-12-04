/**
 * TreeDecoratorSceneContracts.ts — shared constants + types (no components, no scene writes).
 *
 * Owns: authored root names, size table, real mesh AABBs (from mesh-verify), banner poses,
 *       decoration kinds, ornament colors, stamp lists, 5x7 dot-matrix stamp font, shared
 *       result/record types, and the camera-finder helper.
 * Expects: nothing (pure module).
 * Must not: create SceneObjects, hold mutable state, or import any component/UI module.
 *
 * Conventions every file relies on:
 *  - World units cm. Camera starts at origin looking -Z. floorY default -160.
 *  - GLBs are grounded (min-Y = 0) with their baked front on -Z. A "display wrapper" uses
 *    +Z as its display front (toward the viewer); the GLB visual inside it is yawed PI so
 *    the mesh front aligns with the wrapper's +Z.
 *  - Tree-unit cm: coordinates under the tree's scale root (scale 1 == the 50 cm Tabletop tree).
 */

// ---------- Authored root names (bootstrap creates these) ----------
export const ROOT_NAMES = {
    main: "TreeDecoratorRoot",
    table: "VirtualTable",
    tree: "TreeRoot",
    palette: "PaletteRoot",
    sizeSelector: "SizeSelectorUI",
    editTree: "EditTreeUI",
    banner: "BannerUI",
};

// ---------- Sizes ----------
export const SIZE_KEYS: string[] = ["Tabletop", "S", "M", "L"];

export interface SizeSpec {
    scale: number;       // uniform tree scale (1 == 50 cm tall)
    distanceCm: number;  // default distance in front of the user (-Z)
    onTable: boolean;    // true: base on virtual table top; false: base on floorY
    heightCm: number;    // expected displayed height
}

export const SIZE_TABLE: { [size: string]: SizeSpec } = {
    Tabletop: { scale: 1.0, distanceCm: 70, onTable: true, heightCm: 50 },
    S: { scale: 2.4, distanceCm: 100, onTable: false, heightCm: 120 },
    M: { scale: 3.3, distanceCm: 100, onTable: false, heightCm: 165 },
    L: { scale: 4.2, distanceCm: 110, onTable: false, heightCm: 210 },
};

export function isValidSize(size: string): boolean {
    return SIZE_KEYS.indexOf(size) >= 0;
}

// ---------- Floor / table ----------
export const DEFAULT_FLOOR_Y = -160;
export const TABLE_HEIGHT_CM = 75;      // VirtualTable aabb y (real: 80x75x60)
export const TABLE_Z = -65;             // table centre z (world)
export const TABLE_SIZE_CM = { x: 80, y: 75, z: 60 };

// ---------- Real mesh AABBs (mesh-verify, grounded, min-Y = 0) ----------
export const TREE_AABB_CM = { x: 37.8, y: 50.0, z: 33.7 };
export const TREE_HEIGHT_CM = 50.0;          // tree-unit height
export const TREE_BASE_RADIUS_CM = 17.0;     // tree-unit cone base radius (avg of 18.9 / 16.9)
export const TREE_TRUNK_CM = 4.0;            // bare trunk at the bottom (no branches below this)
export const STAR_AABB_CM = { x: 7.3, y: 8.0, z: 2.8 };
export const STAR_LOCAL_Y = 48.5;            // star base in tree-unit cm (slight overlap with tip)

export const DECORATION_KINDS: string[] = ["Ornament", "CandyCane", "WhiteDove", "Poinsettia", "Pinecone", "Tinsel"];

export const DECORATION_AABB_CM: { [kind: string]: { x: number; y: number; z: number } } = {
    Ornament: { x: 6.3, y: 8.0, z: 6.2 },
    CandyCane: { x: 5.1, y: 9.0, z: 1.7 },
    WhiteDove: { x: 6.9, y: 7.9, z: 8.0 },
    Poinsettia: { x: 6.5, y: 8.0, z: 2.3 },
    Pinecone: { x: 4.2, y: 6.0, z: 4.3 },
    Tinsel: { x: 15.0, y: 7.2, z: 5.6 },
};

export function isValidKind(kind: string): boolean {
    return DECORATION_KINDS.indexOf(kind) >= 0;
}

/** Largest AABB dimension of a decoration kind (cm, at default import scale). */
export function decorationMaxDim(kind: string): number {
    const a = DECORATION_AABB_CM[kind];
    if (!a) return 8;
    return Math.max(a.x, a.y, a.z);
}

// ---------- Scaling caps ----------
export const SNAP_RADIUS_SCALE_CAP = 2.5;    // snapRadius * min(treeScale, cap)
export const DECORATION_SCALE_CAP = 2.0;     // attached decoration world scale = min(treeScale, cap)
export const SLOT_ITEM_Z = 1.5;              // item local z in front of its slot anchor (cm)

// ---------- Banner poses (world, authored for floorY = -160; add floorY + 160) ----------
export interface Pose {
    position: vec3;
    scale: number;
}

export const BANNER_POSES: { [size: string]: { x: number; y: number; z: number; scale: number } } = {
    Tabletop: { x: 0, y: -25, z: -90, scale: 1.0 },
    S: { x: 0, y: -12, z: -100, scale: 1.33 },
    M: { x: 0, y: 12, z: -75, scale: 1.33 },
    L: { x: 0, y: 2, z: -60, scale: 1.0 },
};

// ---------- Ornament colors / stamps ----------
export const ORNAMENT_COLORS: string[] = ["red", "gold", "silver", "green"];

/** Default tint per color name (rgb 0..1). DecorationController @inputs may override. */
export const ORNAMENT_COLOR_RGB: { [color: string]: { r: number; g: number; b: number } } = {
    red: { r: 0.86, g: 0.1, b: 0.13 },
    gold: { r: 1.0, g: 0.78, b: 0.25 },
    silver: { r: 0.86, g: 0.88, b: 0.93 },
    green: { r: 0.18, g: 0.72, b: 0.32 },
};

export const STAMP_KINDS: string[] = ["letter", "emoji", "none"];
export const LETTERS: string[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
export const LETTERS_PER_PAGE = 9;

/** Canonical emoji/symbol names. UI may send names or characters; normalizeEmoji maps both. */
// UI emoji grid emits the characters ★ ❄ ♥ ✦ ☃ ♪ (see OrnamentCustomizerUI EMOJIS).
export const EMOJI_LIST: string[] = ["star", "snowflake", "heart", "sparkle", "snowman", "note", "bell", "tree", "gift"];

const EMOJI_ALIASES: { [k: string]: string } = {
    "★": "star", "⭐": "star", "☆": "star", "🌟": "star",
    "♥": "heart", "❤": "heart", "❤️": "heart", "♡": "heart",
    "❄": "snowflake", "❄️": "snowflake", "❆": "snowflake",
    "✦": "sparkle", "✧": "sparkle", "✨": "sparkle",
    "☃": "snowman", "⛄": "snowman",
    "♪": "note", "♫": "note",
    "🔔": "bell", "🎄": "tree", "🎁": "gift",
};

/** Map a UI emoji value (name or character) to a canonical EMOJI_LIST name ("star" fallback). */
export function normalizeEmoji(value: string): string {
    if (!value) return "star";
    const v = value.trim();
    const lower = v.toLowerCase();
    if (EMOJI_LIST.indexOf(lower) >= 0) return lower;
    if (EMOJI_ALIASES[v]) return EMOJI_ALIASES[v];
    for (const name of EMOJI_LIST) {
        if (lower.indexOf(name) >= 0) return name;
    }
    return "star";
}

/** Readable stamp text for test/state reporting: letter -> "B", emoji -> canonical name, none -> "". */
export function stampTextFor(kind: string, value: string): string {
    if (kind === "letter") return (value || "").substring(0, 1).toUpperCase();
    if (kind === "emoji") return normalizeEmoji(value);
    return "";
}

// ---------- Dot-matrix stamp font ----------
// The ornament stamp is script-built geometry (glow dots), NOT a Text component:
// text components live only in *UI.ts modules (Hard Rule 3). '#' = dot.
export const DOT_FONT_5x7: { [ch: string]: string[] } = {
    A: [".###.", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    B: ["####.", "#...#", "#...#", "####.", "#...#", "#...#", "####."],
    C: [".###.", "#...#", "#....", "#....", "#....", "#...#", ".###."],
    D: ["####.", "#...#", "#...#", "#...#", "#...#", "#...#", "####."],
    E: ["#####", "#....", "#....", "####.", "#....", "#....", "#####"],
    F: ["#####", "#....", "#....", "####.", "#....", "#....", "#...."],
    G: [".###.", "#...#", "#....", "#.###", "#...#", "#...#", ".####"],
    H: ["#...#", "#...#", "#...#", "#####", "#...#", "#...#", "#...#"],
    I: [".###.", "..#..", "..#..", "..#..", "..#..", "..#..", ".###."],
    J: ["..###", "...#.", "...#.", "...#.", "...#.", "#..#.", ".##.."],
    K: ["#...#", "#..#.", "#.#..", "##...", "#.#..", "#..#.", "#...#"],
    L: ["#....", "#....", "#....", "#....", "#....", "#....", "#####"],
    M: ["#...#", "##.##", "#.#.#", "#.#.#", "#...#", "#...#", "#...#"],
    N: ["#...#", "#...#", "##..#", "#.#.#", "#..##", "#...#", "#...#"],
    O: [".###.", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    P: ["####.", "#...#", "#...#", "####.", "#....", "#....", "#...."],
    Q: [".###.", "#...#", "#...#", "#...#", "#.#.#", "#..#.", ".##.#"],
    R: ["####.", "#...#", "#...#", "####.", "#.#..", "#..#.", "#...#"],
    S: [".####", "#....", "#....", ".###.", "....#", "....#", "####."],
    T: ["#####", "..#..", "..#..", "..#..", "..#..", "..#..", "..#.."],
    U: ["#...#", "#...#", "#...#", "#...#", "#...#", "#...#", ".###."],
    V: ["#...#", "#...#", "#...#", "#...#", "#...#", ".#.#.", "..#.."],
    W: ["#...#", "#...#", "#...#", "#.#.#", "#.#.#", "#.#.#", ".#.#."],
    X: ["#...#", "#...#", ".#.#.", "..#..", ".#.#.", "#...#", "#...#"],
    Y: ["#...#", "#...#", ".#.#.", "..#..", "..#..", "..#..", "..#.."],
    Z: ["#####", "....#", "...#.", "..#..", ".#...", "#....", "#####"],
};

export const DOT_EMOJI_7x7: { [name: string]: string[] } = {
    star: ["...#...", "...#...", "#######", ".#####.", "..###..", ".##.##.", "##...##"],
    heart: [".##.##.", "#######", "#######", "#######", ".#####.", "..###..", "...#..."],
    snowflake: ["#..#..#", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "#..#..#"],
    sparkle: ["...#...", "...#...", "..###..", "#######", "..###..", "...#...", "...#..."],
    snowman: ["..###..", "..#.#..", "..###..", ".#####.", "#.....#", "#.....#", ".#####."],
    note: ["...####", "...#..#", "...#..#", "...#..#", ".###.##", "####.##", ".##...."],
    bell: ["...#...", "..###..", ".#####.", ".#####.", ".#####.", "#######", "...#..."],
    tree: ["...#...", "..###..", ".#####.", "..###..", ".#####.", "#######", "...#..."],
    gift: ["..#.#..", "...#...", "#######", "#..#..#", "#######", "#..#..#", "#######"],
};

/**
 * Dot positions for a stamp, centred on (0,0) in a unit grid (1.0 = one dot pitch), y up.
 * Returns [] for kind 'none' or unknown glyphs.
 */
export function stampDots(kind: string, value: string): { x: number; y: number }[] {
    let rows: string[] | undefined;
    if (kind === "letter") rows = DOT_FONT_5x7[(value || "").substring(0, 1).toUpperCase()];
    else if (kind === "emoji") rows = DOT_EMOJI_7x7[normalizeEmoji(value)];
    if (!rows) return [];
    const out: { x: number; y: number }[] = [];
    const h = rows.length;
    const w = rows[0].length;
    for (let r = 0; r < h; r++) {
        for (let c = 0; c < w; c++) {
            if (rows[r].charAt(c) === "#") {
                out.push({ x: c - (w - 1) / 2, y: (h - 1) / 2 - r });
            }
        }
    }
    return out;
}

// ---------- Shared result / record types ----------
export interface TreeStateInfo {
    spawned: boolean;
    size: string | null;
    scale: number;
    heightCm: number;
    basePos: vec3;
    onTable: boolean;
    starWorldPos: vec3;
    fairyLightCount: number;
    tableVisible: boolean;
}

export interface NearestPoint {
    index: number;     // -1 when none
    worldPos: vec3;
    distance: number;  // cm; Infinity-like (1e9) when none
}

export interface ReleaseResult {
    attached: boolean;
    attachIndex: number;   // -1 when not attached
    returning: boolean;
}

export interface AttachRecord {
    kind: string;
    color?: string;
    stampKind?: string;
    stampValue?: string;
    attachIndex: number;
    worldPos: vec3;
}

export interface OrnamentPreviewInfo {
    visible: boolean;
    tintRGB: vec3;
    stampText: string;
}

/** Lazily resolves palette anchors owned by the UI modules (may return null until UI is built). */
export interface SlotAnchorProvider {
    getSlotAnchor(kind: string): SceneObject | null;
    getPreviewAnchor(): SceneObject | null;
}

// ---------- Helpers ----------
/** Depth-first search of the scene for the first SceneObject carrying a Camera component. */
export function findCameraObject(): SceneObject | null {
    const count = global.scene.getRootObjectsCount();
    for (let i = 0; i < count; i++) {
        const found = findCameraIn(global.scene.getRootObject(i));
        if (found) return found;
    }
    return null;
}

function findCameraIn(obj: SceneObject): SceneObject | null {
    if (!obj) return null;
    const cam = obj.getComponent("Component.Camera");
    if (cam) return obj;
    for (let i = 0; i < obj.getChildrenCount(); i++) {
        const f = findCameraIn(obj.getChild(i));
        if (f) return f;
    }
    return null;
}

export function v3str(v: vec3): string {
    if (!v) return "(null)";
    return "(" + v.x.toFixed(1) + ", " + v.y.toFixed(1) + ", " + v.z.toFixed(1) + ")";
}
