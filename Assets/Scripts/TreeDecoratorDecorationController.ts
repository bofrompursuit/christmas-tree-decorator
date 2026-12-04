/**
 * TreeDecoratorDecorationController.ts — palette decoration items (on authored "PaletteRoot").
 *
 * Owns: grabbable decoration items in the palette slot anchors (one per kind, refilled),
 *       the ornament preview item, ornament tint + dot-matrix stamp (script-built glow dots
 *       from stampDots(); NO Text, NO UIKit — Hard Rule 3), grab/release (snap onto the tree
 *       via TreeController or ease back to the live slot), programmatic releaseAt for tests.
 * Expects: setup(provider, tree) from Main's OnStart. Slot/preview anchors are owned by the
 *       UI modules and resolved lazily each frame until they exist.
 * Must not: call tree/provider before setup(); setLocalScale on a prefab instance (only wrappers).
 * Item layout: wrapper "Deco_<kind>" (+Z = display front; collider, Interactable, Manipulation)
 *       > "Visual" (uniform fit scale) > "Pivot" (yaw PI, y = -aabb.y/2) > GLB instance;
 *       Ornament adds "Stamp" under Visual at z = aabb.z/2 + 0.15.
 * size reason: one cohesive item lifecycle (spawn/tint/stamp/grab/return/attach), ~510 lines.
 */
import { Interactable } from "InteractionKit.lspkg/Components/Interaction/Interactable/Interactable";
import { InteractableManipulation } from "InteractionKit.lspkg/Components/Interaction/InteractableManipulation/InteractableManipulation";
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { TreeDecoratorTreeController } from "./TreeDecoratorTreeController";
import {
    DECORATION_KINDS, DECORATION_AABB_CM, decorationMaxDim, SLOT_ITEM_Z, ORNAMENT_COLOR_RGB,
    stampDots, stampTextFor, isValidKind, ReleaseResult, AttachRecord, OrnamentPreviewInfo,
    SlotAnchorProvider, v3str,
} from "./TreeDecoratorSceneContracts";

const PREVIEW_FIT_CM = 7;
const DOT_PITCH_CM = 0.75;
const DOT_SIZE_CM = 0.55;
const TAP_THRESHOLD_CM = 2;
const HOVER_SCALE = 1.12;

interface DecoItem {
    kind: string;
    isPreview: boolean;
    wrapper: SceneObject;
    visual: SceneObject;
    instance: SceneObject | null;
    stamp: SceneObject | null;
    tintMats: Material[];
    baseMat: Material | null;
    interactable: Interactable;
    manip: InteractableManipulation;
    collider: ColliderComponent;
    fit: number;
    hovered: boolean;
    grabbed: boolean;
    attached: boolean;
    returning: boolean;
    retT: number;
    retFrom: vec3;
    retFromRot: quat;
    grabStart: vec3;
}

const POP_SEC = 0.35;
const SPARKLE_SEC = 0.6;
const SPARKLE_COUNT = 12;
const SPARKLE_RADIUS_CM = 9;

@component
export class TreeDecoratorDecorationController extends BaseScriptComponent {
    @input returnDurationSec: number = 0.5;
    @input slotFitCm: number = 5.5;
    @input @widget(new ColorWidget()) ornamentRed: vec4 = new vec4(0.86, 0.1, 0.13, 1);
    @input @widget(new ColorWidget()) ornamentGold: vec4 = new vec4(1.0, 0.78, 0.25, 1);
    @input @widget(new ColorWidget()) ornamentSilver: vec4 = new vec4(0.86, 0.88, 0.93, 1);
    @input @widget(new ColorWidget()) ornamentGreen: vec4 = new vec4(0.18, 0.72, 0.32, 1);
    @input @widget(new ColorWidget()) stampTextColor: vec4 = new vec4(1.0, 0.96, 0.82, 1);
    @input @allowUndefined glowMaterial: Material;

    private grabbedEvent = new Event<{ kind: string }>();
    public readonly onGrabbed: PublicApi<{ kind: string }> = this.grabbedEvent.publicApi();
    private tappedEvent = new Event<{ kind: string }>();
    public readonly onItemTapped: PublicApi<{ kind: string }> = this.tappedEvent.publicApi();
    private attachedEvent = new Event<AttachRecord>();
    public readonly onAttached: PublicApi<AttachRecord> = this.attachedEvent.publicApi();
    private returnStartedEvent = new Event<{ kind: string }>();
    public readonly onReturnStarted: PublicApi<{ kind: string }> = this.returnStartedEvent.publicApi();
    private returnedEvent = new Event<{ kind: string }>();
    public readonly onReturned: PublicApi<{ kind: string }> = this.returnedEvent.publicApi();

    private provider: SlotAnchorProvider | null = null;
    private tree: TreeDecoratorTreeController | null = null;
    private slots: { [kind: string]: DecoItem | null } = {};
    private returningItems: DecoItem[] = [];
    private previewItem: DecoItem | null = null;
    private previewVisible = false;
    private colorName = "red";
    private stampKind = "none";
    private stampValue = "";
    private alpha = 1;
    private interactionOn = true;
    private returnsCompleted = 0;
    private prefabs: { [kind: string]: ObjectPrefab | null } = {};
    private dotMesh: RenderMesh | null = null;
    private stampMat: Material | null = null;

    onAwake(): void {
        for (const k of DECORATION_KINDS) this.slots[k] = null;
        // The skeleton step authored static decoration templates under PaletteRoot/DecorationSlots
        // for an early layout preview; this controller spawns the live grabbable items, so hide them.
        const root = this.getSceneObject();
        for (let i = 0; i < root.getChildrenCount(); i++) {
            const child = root.getChild(i);
            if (child.name === "DecorationSlots") {
                child.enabled = false;
                print("[Decoration] hid authored placeholder 'DecorationSlots'");
            }
        }
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    // ---------------- public API ----------------
    setup(provider: SlotAnchorProvider, tree: TreeDecoratorTreeController): void {
        this.provider = provider;
        this.tree = tree;
        print("[Decoration] setup done");
    }

    releaseAt(kind: string, worldPos: vec3): ReleaseResult {
        if (!isValidKind(kind)) return { attached: false, attachIndex: -1, returning: false };
        const item = (kind === "Ornament" && this.previewVisible && this.previewItem) ? this.previewItem : this.slots[kind];
        if (!item || item.returning || item.attached || isNull(item.wrapper)) {
            return { attached: false, attachIndex: -1, returning: this.isReturning(kind) };
        }
        return this.releaseItem(item, worldPos);
    }

    setOrnamentConfig(color: string, stampKind: string, stampValue: string): void {
        this.colorName = ORNAMENT_COLOR_RGB[color] ? color : "red";
        this.stampKind = stampKind || "none";
        this.stampValue = stampValue || "";
        const targets = [this.slots["Ornament"], this.previewItem];
        for (const it of targets) if (it && !it.attached && !isNull(it.wrapper)) this.applyOrnamentLook(it);
        print("[Decoration] ornament config " + this.colorName + " " + this.stampKind + ":" + this.stampValue);
    }

    showOrnamentPreview(): void {
        this.previewVisible = true;
        this.trySpawnPreview();
    }

    hideOrnamentPreview(): void {
        this.previewVisible = false;
        if (this.previewItem) {
            this.removeReturning(this.previewItem);
            if (!isNull(this.previewItem.wrapper)) this.previewItem.wrapper.destroy();
        }
        this.previewItem = null;
    }

    isOrnamentPreviewVisible(): boolean {
        return this.previewVisible;
    }

    getOrnamentPreviewInfo(): OrnamentPreviewInfo {
        const c = this.colorVec(this.colorName);
        return { visible: this.previewVisible, tintRGB: new vec3(c.r, c.g, c.b), stampText: stampTextFor(this.stampKind, this.stampValue) };
    }

    isReturning(kind: string): boolean {
        for (const it of this.returningItems) if (it.kind === kind) return true;
        return false;
    }

    getSlotWorldPosition(kind: string): vec3 {
        const a = this.provider ? this.provider.getSlotAnchor(kind) : null;
        return this.anchorWorldPos(a);
    }

    getItemWorldPosition(kind: string): vec3 {
        const it = this.slots[kind];
        if (!it || isNull(it.wrapper)) return vec3.zero();
        return it.wrapper.getTransform().getWorldPosition();
    }

    setItemsAlpha(a: number): void {
        this.alpha = Math.max(0, Math.min(1, a));
        for (const it of this.paletteItems()) this.applyAlpha(it);
    }

    setInteractionEnabled(on: boolean): void {
        this.interactionOn = on;
        for (const it of this.paletteItems()) if (!isNull(it.interactable)) it.interactable.enabled = on;
    }

    getReturnsCompleted(): number {
        return this.returnsCompleted;
    }

    hasSlotItem(kind: string): boolean {
        const it = this.slots[kind];
        return !!it && !isNull(it.wrapper);
    }

    // ---------------- per-frame ----------------
    // ---- snap feedback: bouncy pop (0.8 -> 1.15 -> 1.0) + gold sparkle burst ----
    private pops: { obj: SceneObject; t: number }[] = [];
    private sparks: { obj: SceneObject; dir: vec3; origin: vec3; t: number; mat: Material | null }[] = [];

    private stepFeedback(): void {
        const dt = getDeltaTime();
        for (let i = this.pops.length - 1; i >= 0; i--) {
            const p = this.pops[i];
            p.t += dt;
            const u = Math.min(1, p.t / POP_SEC);
            const s = u < 0.45 ? 0.8 + (1.15 - 0.8) * (u / 0.45) : 1.15 + (1.0 - 1.15) * ((u - 0.45) / 0.55);
            if (!isNull(p.obj)) p.obj.getTransform().setLocalScale(new vec3(s, s, s));
            if (u >= 1) this.pops.splice(i, 1);
        }
        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const sp = this.sparks[i];
            sp.t += dt;
            const u = Math.min(1, sp.t / SPARKLE_SEC);
            if (!isNull(sp.obj)) {
                const e = 1 - (1 - u) * (1 - u);
                sp.obj.getTransform().setWorldPosition(sp.origin.add(sp.dir.uniformScale(SPARKLE_RADIUS_CM * e)));
                const k = 1 - u;
                if (sp.mat) sp.mat.mainPass.baseColor = new vec4(1.0 * k, 0.85 * k, 0.35 * k, 1);
            }
            if (u >= 1) {
                if (!isNull(sp.obj)) sp.obj.destroy();
                this.sparks.splice(i, 1);
            }
        }
    }

    private sparkleAt(pos: vec3): void {
        const mesh = this.getDotMesh();
        const src = (this.glowMaterial && !isNull(this.glowMaterial)) ? this.glowMaterial : null;
        if (!mesh || !src) return;
        for (let i = 0; i < SPARKLE_COUNT; i++) {
            const o = global.scene.createSceneObject("SnapSparkle");
            const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
            rmv.mesh = mesh;
            const m = src.clone();
            rmv.mainMaterial = m;
            o.getTransform().setWorldPosition(pos);
            o.getTransform().setWorldScale(vec3.one().uniformScale(1.6));
            let d = new vec3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5);
            d = d.length > 1e-3 ? d.normalize() : vec3.up();
            this.sparks.push({ obj: o, dir: d, origin: pos, t: 0, mat: m });
        }
    }

    private onUpdate(): void {
        this.stepFeedback();
        if (!this.provider) return;
        for (const k of DECORATION_KINDS) {
            const it = this.slots[k];
            if (it && isNull(it.wrapper)) this.slots[k] = null;
            if (!this.slots[k]) this.trySpawnSlot(k);
        }
        if (this.previewVisible && !this.previewItem) this.trySpawnPreview();
        this.stepReturns();
    }

    private stepReturns(): void {
        const dt = getDeltaTime();
        const dur = Math.max(0.01, this.returnDurationSec);
        for (const it of this.returningItems.slice()) {
            if (isNull(it.wrapper)) { this.removeReturning(it); continue; }
            it.retT = Math.min(1, it.retT + dt / dur);
            const e = 1 - Math.pow(1 - it.retT, 3);
            const anchor = this.anchorFor(it);
            const tr = it.wrapper.getTransform();
            if (anchor) {
                tr.setWorldPosition(vec3.lerp(it.retFrom, this.anchorWorldPos(anchor), e));
                tr.setWorldRotation(quat.slerp(it.retFromRot, anchor.getTransform().getWorldRotation(), e));
            }
            if (it.retT >= 1) {
                this.removeReturning(it);
                it.returning = false;
                this.parkInAnchor(it);
                this.returnsCompleted++;
                print("[Decoration] returned " + it.kind + " (" + this.returnsCompleted + ")");
                this.returnedEvent.invoke({ kind: it.kind });
            }
        }
    }

    // ---------------- spawning ----------------
    private trySpawnSlot(kind: string): void {
        if (!this.provider) return;
        const anchor = this.provider.getSlotAnchor(kind);
        if (!anchor || isNull(anchor)) return;
        const it = this.spawnItem(kind, anchor, this.slotFitCm, false);
        if (it) this.slots[kind] = it;
    }

    private trySpawnPreview(): void {
        if (!this.provider || this.previewItem) return;
        const anchor = this.provider.getPreviewAnchor();
        if (!anchor || isNull(anchor)) return;
        this.previewItem = this.spawnItem("Ornament", anchor, PREVIEW_FIT_CM, true);
    }

    private spawnItem(kind: string, anchor: SceneObject, fitCm: number, isPreview: boolean): DecoItem | null {
        const prefab = this.getPrefab(kind);
        if (!prefab) return null;
        const aabb = DECORATION_AABB_CM[kind];
        const wrapper = global.scene.createSceneObject("Deco_" + kind + (isPreview ? "_Preview" : ""));
        wrapper.setParent(anchor);
        const wt = wrapper.getTransform();
        wt.setLocalPosition(new vec3(0, 0, SLOT_ITEM_Z));
        wt.setLocalRotation(quat.quatIdentity());
        wt.setLocalScale(vec3.one());

        const collider = wrapper.createComponent("Physics.ColliderComponent") as ColliderComponent;
        const box = Shape.createBoxShape();
        const side = (fitCm + 1) * 1.25; // +25% grab area for small hands
        box.size = new vec3(side, side, side);
        collider.shape = box;
        collider.fitVisual = false;
        const interactable = wrapper.createComponent(Interactable.getTypeName()) as Interactable;
        const manip = wrapper.createComponent(InteractableManipulation.getTypeName()) as InteractableManipulation;
        manip.setNewInteractable(interactable);
        manip.setCanScale(false);
        manip.setCanRotate(false);

        const visual = global.scene.createSceneObject("Visual");
        visual.setParent(wrapper);
        const pivot = global.scene.createSceneObject("Pivot");
        pivot.setParent(visual);
        pivot.getTransform().setLocalRotation(quat.fromEulerAngles(0, Math.PI, 0));
        pivot.getTransform().setLocalPosition(new vec3(0, -aabb.y / 2, 0));
        const instance = prefab.instantiate(pivot);

        const it: DecoItem = {
            kind, isPreview, wrapper, visual, instance, stamp: null, tintMats: [], baseMat: null,
            interactable, manip, collider, fit: fitCm / decorationMaxDim(kind), hovered: false,
            grabbed: false, attached: false, returning: false, retT: 0,
            retFrom: vec3.zero(), retFromRot: quat.quatIdentity(), grabStart: vec3.zero(),
        };
        this.applyVisualScale(it);
        if (kind === "Ornament") this.applyOrnamentLook(it);

        interactable.onHoverEnter.add(() => { it.hovered = true; this.applyVisualScale(it); });
        interactable.onHoverExit.add(() => { it.hovered = false; this.applyVisualScale(it); });
        manip.onManipulationStart.add(() => this.onGrabStart(it));
        manip.onManipulationEnd.add(() => this.onGrabEnd(it));

        interactable.enabled = this.interactionOn;
        this.applyAlpha(it);
        print("[Decoration] spawned " + wrapper.name + " at " + v3str(wt.getWorldPosition()));
        return it;
    }

    private getPrefab(kind: string): ObjectPrefab | null {
        if (this.prefabs[kind] !== undefined) return this.prefabs[kind];
        let p: ObjectPrefab | null = null;
        try {
            switch (kind) {
                case "Ornament": p = requireAsset("../GeneratedMeshes/Ornament.glb") as ObjectPrefab; break;
                case "CandyCane": p = requireAsset("../GeneratedMeshes/CandyCane.glb") as ObjectPrefab; break;
                case "WhiteDove": p = requireAsset("../GeneratedMeshes/WhiteDove.glb") as ObjectPrefab; break;
                case "Poinsettia": p = requireAsset("../GeneratedMeshes/Poinsettia.glb") as ObjectPrefab; break;
                case "Pinecone": p = requireAsset("../GeneratedMeshes/Pinecone.glb") as ObjectPrefab; break;
                case "Tinsel": p = requireAsset("../GeneratedMeshes/Tinsel.glb") as ObjectPrefab; break;
            }
        } catch (e) {
            print("[Decoration] requireAsset failed for " + kind + ": " + e);
            p = null;
        }
        if (!p) print("[Decoration] missing prefab for " + kind);
        this.prefabs[kind] = p;
        return p;
    }

    // ---------------- grab / release ----------------
    private onGrabStart(it: DecoItem): void {
        if (it.attached || isNull(it.wrapper)) return;
        if (it.returning) { it.returning = false; this.removeReturning(it); }
        it.grabbed = true;
        it.grabStart = it.wrapper.getTransform().getWorldPosition();
        it.wrapper.setParentPreserveWorldTransform(null as SceneObject);
        this.grabbedEvent.invoke({ kind: it.kind });
    }

    private onGrabEnd(it: DecoItem): void {
        if (!it.grabbed || it.attached || isNull(it.wrapper)) return;
        it.grabbed = false;
        const pos = it.wrapper.getTransform().getWorldPosition();
        if (pos.distance(it.grabStart) < TAP_THRESHOLD_CM) {
            this.parkInAnchor(it);
            print("[Decoration] tapped " + it.kind);
            this.tappedEvent.invoke({ kind: it.kind });
            return;
        }
        this.releaseItem(it, pos);
    }

    private releaseItem(it: DecoItem, worldPos: vec3): ReleaseResult {
        it.grabbed = false;
        const tr = it.wrapper.getTransform();
        if (!isNull(it.wrapper.getParent())) it.wrapper.setParentPreserveWorldTransform(null as SceneObject);
        tr.setWorldPosition(worldPos);

        let snap = (this.tree && !isNull(this.tree) && this.tree.isSpawned()) ? this.tree.findSnapPoint(worldPos) : null;
        if (!snap && this.tree && !isNull(this.tree) && this.tree.isSpawned()) {
            // far pinch / mouse drag: hang on the branch the user is pointing at
            const cam = this.findCameraTransform();
            if (cam) {
                const o = cam.getWorldPosition();
                snap = this.tree.findSnapPointOnRay(o, worldPos.sub(o));
            }
        }
        if (snap && snap.index >= 0) {
            it.attached = true;
            it.interactable.enabled = false;
            it.manip.enabled = false;
            it.collider.enabled = false;
            it.hovered = false;
            it.wrapper.enabled = true;
            tr.setLocalScale(vec3.one());
            this.applyVisualScale(it);
            const placed = this.tree!.attachDecoration(it.wrapper, snap.index, DECORATION_AABB_CM[it.kind].y);
            // hang from the top (loop/hook) instead of sitting centred on the branch
            it.visual.getTransform().setLocalPosition(new vec3(0, -DECORATION_AABB_CM[it.kind].y / 2, 0));
            const rec: AttachRecord = { kind: it.kind, attachIndex: snap.index, worldPos: placed };
            if (it.kind === "Ornament") {
                rec.color = this.colorName;
                rec.stampKind = this.stampKind;
                rec.stampValue = this.stampValue;
            }
            if (it.isPreview) {
                this.previewItem = null;
                this.previewVisible = false;
            } else {
                this.slots[it.kind] = null;
                this.trySpawnSlot(it.kind);
            }
            this.pops.push({ obj: it.visual, t: 0 });
            this.sparkleAt(placed);
            print("[Decoration] attached " + it.kind + " #" + snap.index + " at " + v3str(placed));
            this.attachedEvent.invoke(rec);
            return { attached: true, attachIndex: snap.index, returning: false };
        }

        it.returning = true;
        it.retT = 0;
        it.retFrom = worldPos;
        it.retFromRot = tr.getWorldRotation();
        this.returningItems.push(it);
        print("[Decoration] returning " + it.kind + " from " + v3str(worldPos));
        this.returnStartedEvent.invoke({ kind: it.kind });
        return { attached: false, attachIndex: -1, returning: true };
    }

    // ---------------- ornament look ----------------
    private applyOrnamentLook(it: DecoItem): void {
        const c = this.colorVec(this.colorName);
        if (it.tintMats.length === 0 && it.instance && !isNull(it.instance)) {
            this.collectAndCloneMats(it, it.instance);
        }
        for (const m of it.tintMats) m.mainPass.baseColor = c;
        this.rebuildStamp(it);
    }

    private collectAndCloneMats(it: DecoItem, obj: SceneObject): void {
        const rmvs = obj.getComponents("Component.RenderMeshVisual") as RenderMeshVisual[];
        for (const r of rmvs) {
            const src = r.mainMaterial;
            if (!src) continue;
            if (!it.baseMat) it.baseMat = src;
            const m = src.clone();
            r.mainMaterial = m;
            it.tintMats.push(m);
        }
        for (let i = 0; i < obj.getChildrenCount(); i++) this.collectAndCloneMats(it, obj.getChild(i));
    }

    private rebuildStamp(it: DecoItem): void {
        if (it.stamp && !isNull(it.stamp)) it.stamp.destroy();
        it.stamp = null;
        const dots = stampDots(this.stampKind, this.stampValue);
        if (dots.length === 0) return;
        const mesh = this.getDotMesh();
        const mat = this.getStampMat(it);
        if (!mesh || !mat) return;
        const aabb = DECORATION_AABB_CM[it.kind];
        const stamp = global.scene.createSceneObject("Stamp");
        stamp.setParent(it.visual);
        stamp.getTransform().setLocalPosition(new vec3(0, 0, aabb.z / 2 + 0.15));
        for (const d of dots) {
            const dot = global.scene.createSceneObject("Dot");
            dot.setParent(stamp);
            dot.getTransform().setLocalPosition(new vec3(d.x * DOT_PITCH_CM, d.y * DOT_PITCH_CM, 0));
            const rmv = dot.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
            rmv.mesh = mesh;
            rmv.mainMaterial = mat;
        }
        it.stamp = stamp;
    }

    private getStampMat(it: DecoItem): Material | null {
        if (this.stampMat) {
            this.stampMat.mainPass.baseColor = this.stampTextColor;
            return this.stampMat;
        }
        const src = (this.glowMaterial && !isNull(this.glowMaterial)) ? this.glowMaterial : it.baseMat;
        if (!src) return null;
        this.stampMat = src.clone();
        this.stampMat.mainPass.baseColor = this.stampTextColor;
        return this.stampMat;
    }

    private getDotMesh(): RenderMesh | null {
        if (this.dotMesh) return this.dotMesh;
        const h = DOT_SIZE_CM / 2;
        const mb = new MeshBuilder([
            { name: "position", components: 3 },
            { name: "normal", components: 3 },
            { name: "texture0", components: 2 },
        ]);
        mb.topology = MeshTopology.Triangles;
        mb.indexType = MeshIndexType.UInt16;
        mb.appendVerticesInterleaved([
            -h, -h, 0, 0, 0, 1, 0, 0,
            h, -h, 0, 0, 0, 1, 1, 0,
            h, h, 0, 0, 0, 1, 1, 1,
            -h, h, 0, 0, 0, 1, 0, 1,
        ]);
        mb.appendIndices([0, 1, 2, 0, 2, 3, 0, 2, 1, 0, 3, 2]);
        if (!mb.isValid()) { print("[Decoration] dot mesh invalid"); return null; }
        mb.updateMesh();
        this.dotMesh = mb.getMesh();
        return this.dotMesh;
    }

    // ---------------- helpers ----------------
    private colorVec(name: string): vec4 {
        switch (name) {
            case "gold": return this.ornamentGold;
            case "silver": return this.ornamentSilver;
            case "green": return this.ornamentGreen;
            default: return this.ornamentRed;
        }
    }

    private applyVisualScale(it: DecoItem): void {
        if (isNull(it.visual)) return;
        const s = it.attached ? 1 : it.fit * (it.hovered ? HOVER_SCALE : 1);
        it.visual.getTransform().setLocalScale(new vec3(s, s, s));
    }

    private applyAlpha(it: DecoItem): void {
        if (isNull(it.wrapper) || it.attached || it.grabbed || it.returning) return;
        it.wrapper.getTransform().setLocalScale(vec3.one().uniformScale(Math.max(this.alpha, 0.0001)));
        it.wrapper.enabled = this.alpha > 0.01;
    }

    private anchorFor(it: DecoItem): SceneObject | null {
        if (!this.provider) return null;
        const a = it.isPreview ? this.provider.getPreviewAnchor() : this.provider.getSlotAnchor(it.kind);
        return a && !isNull(a) ? a : null;
    }

    private anchorWorldPos(a: SceneObject | null): vec3 {
        if (!a || isNull(a)) return vec3.zero();
        return a.getTransform().getWorldTransform().multiplyPoint(new vec3(0, 0, SLOT_ITEM_Z));
    }

    private parkInAnchor(it: DecoItem): void {
        const anchor = this.anchorFor(it);
        if (!anchor) return;
        it.wrapper.setParent(anchor);
        const t = it.wrapper.getTransform();
        t.setLocalPosition(new vec3(0, 0, SLOT_ITEM_Z));
        t.setLocalRotation(quat.quatIdentity());
        this.applyAlpha(it);
    }

    private removeReturning(it: DecoItem): void {
        const i = this.returningItems.indexOf(it);
        if (i >= 0) this.returningItems.splice(i, 1);
    }

    private camT: Transform | null = null;
    private findCameraTransform(): Transform | null {
        if (this.camT) return this.camT;
        const walk = (so: SceneObject): Transform | null => {
            if (so.getComponent("Component.Camera")) return so.getTransform();
            for (let i = 0; i < so.getChildrenCount(); i++) { const r = walk(so.getChild(i)); if (r) return r; }
            return null;
        };
        for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
            const r = walk(global.scene.getRootObject(i));
            if (r) { this.camT = r; break; }
        }
        return this.camT;
    }

    private paletteItems(): DecoItem[] {
        const out: DecoItem[] = [];
        for (const k of DECORATION_KINDS) {
            const it = this.slots[k];
            if (it && !isNull(it.wrapper)) out.push(it);
        }
        if (this.previewItem && !isNull(this.previewItem.wrapper)) out.push(this.previewItem);
        return out;
    }
}
