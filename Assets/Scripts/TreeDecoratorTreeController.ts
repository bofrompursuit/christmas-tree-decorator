/**
 * TreeDecoratorTreeController.ts — tree + star spawn, sizing, table toggle, attach points.
 *
 * Owns: TreeScaleRoot (tree GLB, StarWrapper + star GLB, AttachPoints, Decorations holders),
 *       per-size placement/scale of TreeRoot, VirtualTable visibility + floor placement,
 *       cone attach-point generation, snapping queries, and attached-decoration bookkeeping.
 * Expects: attached to authored "TreeRoot" (scene root, unit scale); @input virtualTable wired
 *          to the authored "VirtualTable" root. Main / DecorationController call the public API
 *          only after OnStart.
 * Must not: create UI, Text components, audio, or call into sibling ScriptComponents.
 *           Never setLocalScale on a prefab instance (only on wrapper SceneObjects).
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation";
import {
    SIZE_TABLE,
    isValidSize,
    TABLE_HEIGHT_CM,
    TREE_HEIGHT_CM,
    TREE_BASE_RADIUS_CM,
    STAR_LOCAL_Y,
    STAR_AABB_CM,
    SNAP_RADIUS_SCALE_CAP,
    DECORATION_SCALE_CAP,
    BANNER_POSES,
    NearestPoint,
    Pose,
    v3str,
} from "./TreeDecoratorSceneContracts";

const TREE_PREFAB = requireAsset("../GeneratedMeshes/ChristmasTree.glb") as ObjectPrefab;
const STAR_PREFAB = requireAsset("../GeneratedMeshes/CrystalStar.glb") as ObjectPrefab;
const TABLE_PREFAB = requireAsset("../GeneratedMeshes/VirtualTable.glb") as ObjectPrefab;

const SURFACE_OFFSET_CM = 4;   // +0.04 m off the foliage surface
const DECOR_POP_SCALE = 1.3;   // hung decorations 1.3x so they pop

@component
export class TreeDecoratorTreeController extends BaseScriptComponent {
    @input
    @allowUndefined
    @hint("Authored VirtualTable root")
    virtualTable: SceneObject;

    @input
    @hint("World Y of the floor (cm)")
    floorY: number = -160;

    @input
    @hint("Show the virtual table stand-in; when off, the Tabletop tree stands on the floor")
    useVirtualTable: boolean = false;

    @input
    @hint("Tabletop tree distance in front of the user (cm)")
    tabletopDistanceCm: number = 70;

    @input
    @hint("S and M floor tree distance (cm)")
    floorTreeDistanceCm: number = 100;

    @input
    @hint("L floor tree distance (cm)")
    largeTreeDistanceCm: number = 110;

    @input
    @hint("Base snap radius (cm), scaled by min(treeScale, cap)")
    snapRadiusCm: number = 12;

    @input
    @hint("Tree-unit cm between attach points along rings and between tiers")
    attachSpacingCm: number = 4;

    private scaleRoot: SceneObject | null = null;
    private starWrapper: SceneObject | null = null;
    private attachHolder: SceneObject | null = null;
    private decorationsHolder: SceneObject | null = null;

    private points: vec3[] = [];
    private used: boolean[] = [];
    private attached: SceneObject[] = [];

    private spawned: boolean = false;
    private size: string | null = null;
    private treeScale: number = 1;
    private onTable: boolean = true;

    onAwake(): void {
        const root = this.getSceneObject();

        // The skeleton step authored static proxy meshes (ChristmasTree / CrystalStar) under
        // TreeRoot for an early layout preview. This controller owns the live tree, so hide
        // any authored children to avoid a duplicate, unscaled tree.
        for (let i = 0; i < root.getChildrenCount(); i++) {
            const child = root.getChild(i);
            child.enabled = false;
            print("[TreeController] hid authored placeholder child '" + child.name + "'");
        }

        this.scaleRoot = this.makeChild(root, "TreeScaleRoot");
        if (TREE_PREFAB) {
            const tree = TREE_PREFAB.instantiate(this.scaleRoot);
            tree.getTransform().setLocalPosition(vec3.zero());
        } else {
            print("[TreeController] ERROR: tree prefab missing");
        }

        this.starWrapper = this.makeChild(this.scaleRoot, "StarWrapper");
        this.starWrapper.getTransform().setLocalPosition(new vec3(0, STAR_LOCAL_Y, 0));
        this.starWrapper.getTransform().setLocalRotation(quat.fromEulerAngles(0, Math.PI, 0));
        if (STAR_PREFAB) {
            const star = STAR_PREFAB.instantiate(this.starWrapper);
            star.getTransform().setLocalPosition(vec3.zero());
        } else {
            print("[TreeController] ERROR: star prefab missing");
        }

        this.attachHolder = this.makeChild(this.scaleRoot, "AttachPoints");
        this.decorationsHolder = this.makeChild(this.scaleRoot, "Decorations");
        this.scaleRoot.enabled = false;

        if (this.hasTable()) {
            if (!this.hasRenderMesh(this.virtualTable) && TABLE_PREFAB) {
                const table = TABLE_PREFAB.instantiate(this.virtualTable);
                table.getTransform().setLocalPosition(vec3.zero());
            }
            this.virtualTable.enabled = true;
        } else if (this.virtualTable && !isNull(this.virtualTable)) {
            this.virtualTable.enabled = false;
        }

        this.generatePoints();
        this.createEvent("OnStartEvent").bind(() => this.onStart());
    }

    private onStart(): void {
        if (this.hasTable()) {
            const t = this.virtualTable.getTransform();
            const p = t.getWorldPosition();
            t.setWorldPosition(new vec3(p.x, this.floorY, p.z));
        }
    }

    // ---------- Spawn / clear ----------
    spawnTree(size: string): boolean {
        if (!isValidSize(size)) {
            print("[TreeController] invalid size: " + size);
            return false;
        }
        this.clearAttachments();
        const spec = SIZE_TABLE[size];
        this.size = size;
        this.treeScale = spec.scale;
        this.onTable = spec.onTable && this.hasTable();

        let base: vec3;
        if (size === "Tabletop" && !this.hasTable()) {
            base = new vec3(0, this.floorY, -this.floorTreeDistanceCm);
        } else if (size === "Tabletop") {
            base = new vec3(0, this.floorY + TABLE_HEIGHT_CM, -this.tabletopDistanceCm);
        } else if (size === "L") {
            base = new vec3(0, this.floorY, -this.largeTreeDistanceCm);
        } else {
            base = new vec3(0, this.floorY, -this.floorTreeDistanceCm);
        }
        const rt = this.getSceneObject().getTransform();
        rt.setWorldPosition(base);
        rt.setWorldRotation(quat.quatIdentity());
        this.ensureDrag(spec.scale);

        if (this.hasTable()) this.virtualTable.enabled = spec.onTable;

        if (this.scaleRoot) {
            const st = this.scaleRoot.getTransform();
            st.setLocalPosition(vec3.zero());
            st.setLocalRotation(quat.quatIdentity());
            st.setLocalScale(new vec3(spec.scale, spec.scale, spec.scale));
            this.scaleRoot.enabled = true;
        }
        this.generatePoints();
        this.spawned = true;
        print("[TreeController] spawned " + size + " scale=" + spec.scale + " base=" + v3str(base) +
            " height=" + this.getTreeHeightCm());
        return true;
    }

    clearTree(): void {
        this.clearAttachments();
        if (this.scaleRoot) this.scaleRoot.enabled = false;
        if (this.hasTable()) this.virtualTable.enabled = true;
        this.spawned = false;
    }

    private clearAttachments(): void {
        for (const obj of this.attached) {
            if (obj && !isNull(obj)) obj.destroy();
        }
        this.attached = [];
        for (let i = 0; i < this.used.length; i++) this.used[i] = false;
    }

    // ---------- Tree drag: grab the tree and drop it on the table or floor ----------
    private dragCollider: ColliderComponent | null = null;
    private dragManip: InteractableManipulation | null = null;

    private ensureDrag(scale: number): void {
        const so = this.getSceneObject();
        if (!this.dragCollider) {
            this.dragCollider = so.createComponent("Physics.ColliderComponent") as ColliderComponent;
            this.dragCollider.fitVisual = false;
            const interactable = so.createComponent(Interactable.getTypeName()) as Interactable;
            this.dragManip = so.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation;
            this.dragManip.setNewInteractable(interactable);
            this.dragManip.setCanScale(false);
            this.dragManip.setCanRotate(false);
            this.dragManip.onManipulationEnd.add(() => this.dropOnSurface());
        }
        // box around the trunk/lower branches, in TreeRoot local space (cm)
        const box = Shape.createBoxShape();
        box.size = new vec3(20 * scale, 50 * scale, 20 * scale); // centred on the base; lower half sits under the surface
        this.dragCollider.shape = box;
        this.setDragEnabled(true);
    }

    setDragEnabled(on: boolean): void {
        if (this.dragCollider) this.dragCollider.enabled = on;
        if (this.dragManip) this.dragManip.enabled = on;
    }

    private dropOnSurface(): void {
        const t = this.getSceneObject().getTransform();
        const p = t.getWorldPosition();
        let y = this.floorY;
        if (this.onTable && this.hasTable()) {
            const tp = this.virtualTable.getTransform().getWorldPosition();
            if (Math.abs(p.x - tp.x) <= 40 && Math.abs(p.z - tp.z) <= 30) y = this.floorY + TABLE_HEIGHT_CM;
        }
        t.setWorldPosition(new vec3(p.x, y, p.z));
        t.setWorldRotation(quat.quatIdentity());
        print("[TreeController] tree dropped at " + v3str(t.getWorldPosition()) + (y > this.floorY ? " (table)" : " (floor)"));
    }

    // ---------- State queries ----------
    isSpawned(): boolean { return this.spawned; }
    getSize(): string | null { return this.size; }
    getTreeScale(): number { return this.treeScale; }
    getTreeHeightCm(): number { return TREE_HEIGHT_CM * this.treeScale; }
    getBaseWorldPos(): vec3 { return this.getSceneObject().getTransform().getWorldPosition(); }
    isOnTable(): boolean { return this.onTable; }
    isTableVisible(): boolean { return this.hasTable() ? this.virtualTable.enabled : false; }
    getLightsParent(): SceneObject { return this.scaleRoot as SceneObject; }

    getStarLocalPos(): vec3 { return new vec3(0, STAR_LOCAL_Y + STAR_AABB_CM.y / 2, 0); }
    getStarWorldPos(): vec3 { return this.localToWorld(this.getStarLocalPos()); }
    getStarTopWorldPos(): vec3 { return this.localToWorld(new vec3(0, STAR_LOCAL_Y + STAR_AABB_CM.y, 0)); }

    // ---------- Attach points ----------
    private generatePoints(): void {
        this.points = [];
        this.used = [];
        const spacing = Math.max(0.5, this.attachSpacingCm);
        const hMin = TREE_HEIGHT_CM * 0.15;
        const hMax = TREE_HEIGHT_CM * 0.85;
        let tier = 0;
        for (let h = hMin; h <= hMax + 1e-4; h += spacing) {
            const r = TREE_BASE_RADIUS_CM * (1 - h / TREE_HEIGHT_CM) * 0.95;
            const count = Math.max(3, Math.floor((2 * Math.PI * r) / spacing));
            const step = (2 * Math.PI) / count;
            const offset = (tier % 2) * step * 0.5;
            for (let i = 0; i < count; i++) {
                const a = offset + i * step;
                this.points.push(new vec3(Math.sin(a) * r, h, Math.cos(a) * r));
                this.used.push(false);
            }
            tier++;
        }
    }

    getAttachPointCount(): number { return this.points.length; }

    getAttachPointWorld(index: number): vec3 {
        if (index < 0 || index >= this.points.length) return vec3.zero();
        return this.localToWorld(this.points[index]);
    }

    isPointFree(index: number): boolean {
        if (index < 0 || index >= this.points.length) return false;
        return !this.used[index];
    }

    getNearestAttachPoint(worldPos: vec3): NearestPoint {
        const none: NearestPoint = { index: -1, worldPos: vec3.zero(), distance: 1e9 };
        if (!this.spawned || !worldPos) return none;
        const m = this.scaleRootMatrix();
        if (!m) return none;
        let best = none;
        for (let i = 0; i < this.points.length; i++) {
            if (this.used[i]) continue;
            const w = m.multiplyPoint(this.points[i]);
            const d = w.distance(worldPos);
            if (d < best.distance) best = { index: i, worldPos: w, distance: d };
        }
        return best;
    }

    findSnapPoint(worldPos: vec3): NearestPoint | null {
        const n = this.getNearestAttachPoint(worldPos);
        if (n.index < 0) return null;
        return n.distance <= this.getEffectiveSnapRadiusCm() ? n : null;
    }

    /** Nearest free attach point to a view ray (far pinch drops items at palette depth, not tree depth). */
    findSnapPointOnRay(origin: vec3, dir: vec3): NearestPoint | null {
        if (!this.spawned) return null;
        const d = dir.normalize();
        // generous: any release pointed at the tree (within ~its radius) hangs on the nearest free branch
        const limit = Math.max(this.getEffectiveSnapRadiusCm(), TREE_BASE_RADIUS_CM * this.treeScale * 0.8);
        let best: NearestPoint | null = null;
        for (let i = 0; i < this.points.length; i++) {
            if (this.used[i]) continue;
            const w = this.getAttachPointWorld(i);
            const rel = w.sub(origin);
            const along = rel.dot(d);
            if (along <= 0) continue;
            const dist = rel.sub(d.uniformScale(along)).length;
            if (dist <= limit && (!best || dist < best.distance)) best = { index: i, worldPos: w, distance: dist };
        }
        return best;
    }

    getEffectiveSnapRadiusCm(): number {
        return this.snapRadiusCm * Math.min(this.treeScale, SNAP_RADIUS_SCALE_CAP);
    }

    getDecorationScale(): number {
        return Math.min(this.treeScale, DECORATION_SCALE_CAP);
    }

    attachDecoration(obj: SceneObject, index: number, hangHeightCm: number = 0): vec3 {
        if (!obj || isNull(obj) || index < 0 || index >= this.points.length || !this.decorationsHolder) {
            print("[TreeController] attachDecoration rejected index=" + index);
            return obj && !isNull(obj) ? obj.getTransform().getWorldPosition() : vec3.zero();
        }
        const local = this.points[index];
        let dir = new vec3(local.x, 0, local.z);
        if (dir.length < 1e-4) dir = new vec3(0, 0, 1);
        dir = dir.normalize();
        // outward cone-surface normal (radial + slope), offset 4 cm plus clearance for the
        // cone widening under a hanging decoration, so nothing sinks into the foliage
        const slope = TREE_BASE_RADIUS_CM / TREE_HEIGHT_CM;
        const normal = dir.add(vec3.up().uniformScale(slope)).normalize();
        const ts = Math.max(1e-4, this.treeScale);
        const worldScale = this.getDecorationScale() * DECOR_POP_SCALE;
        const clearanceCm = SURFACE_OFFSET_CM + slope * hangHeightCm * worldScale;
        const pos = local.add(normal.uniformScale(clearanceCm / ts));
        const s = worldScale / ts;

        obj.setParent(this.decorationsHolder);
        const t = obj.getTransform();
        t.setLocalPosition(pos);
        t.setLocalScale(new vec3(s, s, s));
        t.setLocalRotation(quat.fromEulerAngles(0, Math.atan2(dir.x, dir.z), 0));

        this.used[index] = true;
        if (this.attached.indexOf(obj) < 0) this.attached.push(obj);
        const w = t.getWorldPosition();
        print("[TreeController] attached " + obj.name + " at #" + index + " " + v3str(w));
        return w;
    }

    getAttachedCount(): number { return this.attached.length; }

    // ---------- UI poses ----------
    getEditButtonPose(): Pose {
        const base = this.getBaseWorldPos();
        if (this.size === null || this.size === "Tabletop") {
            return { position: new vec3(14, base.y + 2, base.z + TREE_BASE_RADIUS_CM + 4), scale: 1 };
        }
        return {
            position: new vec3(25, this.floorY + 15, base.z + TREE_BASE_RADIUS_CM * this.treeScale + 6),
            scale: 1.6,
        };
    }

    getBannerPose(): Pose {
        const size = this.spawned && this.size ? this.size : "Tabletop";
        const b = BANNER_POSES[size];
        const yOff = this.floorY + 160;
        let z = b.z;
        if (size === "Tabletop") {
            z = this.spawned ? this.getBaseWorldPos().z : -this.tabletopDistanceCm;
        } else if (size === "S") {
            z = this.getBaseWorldPos().z;
        } else if (size === "M") {
            z = b.z - (this.floorTreeDistanceCm - SIZE_TABLE.M.distanceCm);
        } else if (size === "L") {
            z = b.z - (this.largeTreeDistanceCm - SIZE_TABLE.L.distanceCm);
        }
        if (this.spawned && size !== "L") {
            // banner floats just above the star, wherever the tree was placed
            const star = this.getStarWorldPos();
            return { position: new vec3(star.x, star.y + 12 * b.scale, star.z), scale: b.scale };
        }
        if (this.spawned) {
            // L: star is far above the view; keep chest level, in front of the placed tree
            const base = this.getBaseWorldPos();
            return { position: new vec3(base.x, b.y + yOff, base.z + 50), scale: b.scale };
        }
        return { position: new vec3(b.x, b.y + yOff, z), scale: b.scale };
    }

    // ---------- Helpers ----------
    private makeChild(parent: SceneObject, name: string): SceneObject {
        const o = global.scene.createSceneObject(name);
        o.setParent(parent);
        const t = o.getTransform();
        t.setLocalPosition(vec3.zero());
        t.setLocalRotation(quat.quatIdentity());
        t.setLocalScale(vec3.one());
        return o;
    }

    private hasTable(): boolean {
        return this.useVirtualTable && !!this.virtualTable && !isNull(this.virtualTable);
    }

    private hasRenderMesh(obj: SceneObject): boolean {
        if (obj.getComponent("Component.RenderMeshVisual")) return true;
        for (let i = 0; i < obj.getChildrenCount(); i++) {
            if (this.hasRenderMesh(obj.getChild(i))) return true;
        }
        return false;
    }

    private scaleRootMatrix(): mat4 | null {
        if (!this.scaleRoot) return null;
        return this.scaleRoot.getTransform().getWorldTransform();
    }

    private localToWorld(local: vec3): vec3 {
        const m = this.scaleRootMatrix();
        return m ? m.multiplyPoint(local) : local;
    }
}
