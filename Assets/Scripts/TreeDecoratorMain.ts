/**
 * TreeDecoratorMain.ts — entry orchestrator for the Christmas Tree Decorator.
 *
 * Owns: the flow (choose size -> tree + palette -> decorate -> finale -> edit), UI event wiring,
 *       and the public LEAF test API (methods + readable fields below). Domain state lives in
 *       TreeDecoratorState; scene work is delegated to the controllers.
 * Expects (@input, wired by bootstrap): the five controllers and the five UI modules
 *       (typed as their classes). Attached to authored "TreeDecoratorRoot".
 * Must not: create Text/UIKit components (UI modules own them), build authored roots, or call
 *       into any sibling ScriptComponent from onAwake (all cross-component work runs in OnStart).
 */
import { TreeDecoratorState } from "./TreeDecoratorState";
import {
    AttachRecord, NearestPoint, ReleaseResult, TreeStateInfo, LETTERS, LETTERS_PER_PAGE,
    ORNAMENT_COLOR_RGB, isValidSize, stampTextFor, v3str,
} from "./TreeDecoratorSceneContracts";
import { TreeDecoratorTreeController } from "./TreeDecoratorTreeController";
import { TreeDecoratorDecorationController } from "./TreeDecoratorDecorationController";
import { TreeDecoratorPaletteFollow } from "./TreeDecoratorPaletteFollow";
import { TreeDecoratorFinaleFX } from "./TreeDecoratorFinaleFX";
import { TreeDecoratorAudioController } from "./TreeDecoratorAudioController";
import { TreeDecoratorSizeSelectorUI } from "./TreeDecoratorSizeSelectorUI";
import { TreeDecoratorDecorationPaletteUI } from "./TreeDecoratorDecorationPaletteUI";
import { TreeDecoratorOrnamentCustomizerUI } from "./TreeDecoratorOrnamentCustomizerUI";
import { TreeDecoratorEditTreeUI } from "./TreeDecoratorEditTreeUI";
import { TreeDecoratorBannerUI } from "./TreeDecoratorBannerUI";

@component
export class TreeDecoratorMain extends BaseScriptComponent {
    @input
    @hint("Wireframe every collider for hit-zone diagnosis (takes effect on preview restart)")
    debugColliders: boolean = false;

    @input
    @hint("Skip the size selector and spawn a Tabletop tree on start (debug only)")
    debugAutoStart: boolean = false;

    @input
    @hint("Debug/demo: spawn a tree, hang a few decorations and light it automatically")
    debugAutoFinale: boolean = false;

    // ---- Controllers (wired by bootstrap) ----
    @input treeController!: TreeDecoratorTreeController;
    @input decorationController!: TreeDecoratorDecorationController;
    @input paletteFollow!: TreeDecoratorPaletteFollow;
    @input finaleFX!: TreeDecoratorFinaleFX;
    @input audioController!: TreeDecoratorAudioController;

    // ---- UI modules (wired by bootstrap) ----
    @input sizeSelectorUI!: TreeDecoratorSizeSelectorUI;
    @input decorationPaletteUI!: TreeDecoratorDecorationPaletteUI;
    @input ornamentCustomizerUI!: TreeDecoratorOrnamentCustomizerUI;
    @input editTreeUI!: TreeDecoratorEditTreeUI;
    @input bannerUI!: TreeDecoratorBannerUI;

    private state: TreeDecoratorState = new TreeDecoratorState();
    private started: boolean = false;
    private wiredOk: boolean = true;

    // ================= Readable fields (LEAF) =================
    get phase(): string { return this.state.phase; }
    get sizeSelectorVisible(): boolean { return this.safe(() => this.sizeSelectorUI.isVisible(), false); }
    get paletteVisible(): boolean {
        return this.safe(() => this.paletteFollow.isShown() && this.decorationPaletteUI.isVisible(), false);
    }
    get paletteAlpha(): number { return this.safe(() => this.paletteFollow.getAlpha(), 0); }
    get customizerVisible(): boolean { return this.safe(() => this.ornamentCustomizerUI.isVisible(), false); }
    get ornamentPreviewVisible(): boolean {
        return this.safe(() => this.decorationController.isOrnamentPreviewVisible(), false);
    }
    get snowActive(): boolean { return this.safe(() => this.finaleFX.isSnowActive(), false); }
    get burstActive(): boolean { return this.safe(() => this.finaleFX.hasBurstFired(), false); }
    get lightsPulsing(): boolean { return this.safe(() => this.finaleFX.isLightsPulsing(), false); }
    get bannerVisible(): boolean { return this.safe(() => this.bannerUI.isVisible(), false); }
    get editButtonVisible(): boolean { return this.safe(() => this.editTreeUI.isVisible(), false); }
    get attachedDecorations(): AttachRecord[] { return this.state.attached.slice(); }
    get returnsCompleted(): number { return this.state.returnsCompleted; }

    // ================= Lifecycle =================
    onAwake(): void {
        const missing: string[] = [];
        if (!this.treeController) missing.push("treeController");
        if (!this.decorationController) missing.push("decorationController");
        if (!this.paletteFollow) missing.push("paletteFollow");
        if (!this.finaleFX) missing.push("finaleFX");
        if (!this.audioController) missing.push("audioController");
        if (!this.sizeSelectorUI) missing.push("sizeSelectorUI");
        if (!this.decorationPaletteUI) missing.push("decorationPaletteUI");
        if (!this.ornamentCustomizerUI) missing.push("ornamentCustomizerUI");
        if (!this.editTreeUI) missing.push("editTreeUI");
        if (!this.bannerUI) missing.push("bannerUI");
        if (missing.length > 0) {
            print("[TreeDecoratorMain] ERROR: required @input not wired: " + missing.join(", ") + ". Check bootstrap Phase B.");
            this.wiredOk = !!this.treeController && !!this.decorationController;
        }
        // Everything cross-component waits for OnStart (siblings may not have awoken yet).
        this.createEvent("OnStartEvent").bind(() => this.onStart());
    }

    private onStart(): void {
        if (!this.wiredOk) {
            print("[TreeDecoratorMain] ERROR: tree/decoration controllers missing; experience disabled.");
            return;
        }
        this.wireEvents();
        this.decorationController.setup({
            getSlotAnchor: (kind: string) => this.safe(() => this.decorationPaletteUI.getSlotAnchor(kind), null),
            getPreviewAnchor: () => this.safe(() => this.ornamentCustomizerUI.getPreviewAnchor(), null),
        }, this.treeController);
        this.started = true;
        this.paintOpening();
        if (this.debugColliders) {
            this.setColliderDebugAllRoots(true);
            const later = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent;
            later.bind(() => this.setColliderDebugAllRoots(true));
            later.reset(1.0);
        }
        print("[TreeDecoratorMain] started; phase=choosing");
        if (this.debugAutoStart || this.debugAutoFinale) this.selectSize(this.debugAutoFinale ? "S" : "Tabletop");
        if (this.debugAutoFinale) {
            const ev = this.createEvent("DelayedCallbackEvent") as DelayedCallbackEvent;
            ev.bind(() => {
                const kinds = ["Ornament", "CandyCane", "WhiteDove", "Poinsettia", "Pinecone", "Tinsel"];
                const pts = [3, 9, 14, 20, 26, 31];
                for (let i = 0; i < kinds.length; i++) this.placeDecoration(kinds[i], this.getAttachPointWorld(pts[i]));
                this.startFinale();
            });
            ev.reset(1.5);
        }
    }

    private wireEvents(): void {
        this.call("sizeSelector.onSizeSelected", () =>
            this.sizeSelectorUI.onSizeSelected.add((e: { size: string }) => this.selectSize(e.size)));
        this.call("palette.onLightTree", () =>
            this.decorationPaletteUI.onLightTree.add(() => this.startFinale()));
        this.call("palette.onSlotTapped", () =>
            this.decorationPaletteUI.onSlotTapped.add((e: { kind: string }) => this.onSlotTapped(e.kind)));
        this.call("customizer.onColorSelected", () =>
            this.ornamentCustomizerUI.onColorSelected.add((e: { color: string }) => this.selectOrnamentColor(e.color)));
        this.call("customizer.onStampSelected", () =>
            this.ornamentCustomizerUI.onStampSelected.add((e: { kind: string; value: string }) => this.setStamp(e.kind, e.value)));
        this.call("customizer.onClose", () =>
            this.ornamentCustomizerUI.onClose.add(() => this.closeCustomizer()));
        this.call("editTree.onEditTree", () =>
            this.editTreeUI.onEditTree.add(() => this.editTree()));

        this.call("follow.onAlphaChanged", () =>
            this.paletteFollow.onAlphaChanged.add((a: number) => this.decorationController.setItemsAlpha(a)));

        const deco = this.decorationController;
        deco.onGrabbed.add((e: { kind: string }) => {
            this.call("audio.pickup", () => this.audioController.playPickup());
            this.call("follow.hold", () => this.paletteFollow.setHeld(true));
        });
        deco.onItemTapped.add((e: { kind: string }) => {
            this.call("follow.release", () => this.paletteFollow.setHeld(false));
            this.onSlotTapped(e.kind);
        });
        deco.onAttached.add((rec: AttachRecord) => this.onDecorationAttached(rec));
        deco.onReturnStarted.add((e: { kind: string }) => {
            this.call("follow.release", () => this.paletteFollow.setHeld(false));
            this.call("audio.return", () => this.audioController.playReturn());
            print("[TreeDecoratorMain] " + e.kind + " released in mid-air -> returning to palette");
        });
        deco.onReturned.add((e: { kind: string }) => {
            this.state.noteReturnCompleted();
            print("[TreeDecoratorMain] " + e.kind + " back in its slot (returns=" + this.state.returnsCompleted + ")");
        });
    }

    /** Opening presentation: only the size selector is visible. */
    private paintOpening(): void {
        this.call("sizeSelector.show", () => { this.sizeSelectorUI.setHighlighted(null); this.sizeSelectorUI.show(); });
        this.call("palette.hide", () => this.decorationPaletteUI.hide(false));
        this.call("customizer.hide", () => this.ornamentCustomizerUI.hide());
        this.call("editTree.hide", () => this.editTreeUI.hide());
        this.call("banner.hide", () => this.bannerUI.hide());
        this.call("follow.alpha0", () => this.paletteFollow.setAlphaImmediate(0));
        this.decorationController.setItemsAlpha(0);
    }

    // ================= Test API (LEAF) — same paths as the pinch handlers =================
    selectSize(size: string): void {
        if (!this.started) { print("[TreeDecoratorMain] selectSize ignored: not started"); return; }
        if (!isValidSize(size)) { print("[TreeDecoratorMain] selectSize: unknown size '" + size + "'"); return; }
        if (this.state.phase !== "choosing") this.reset();
        this.state.chooseSize(size);
        if (!this.treeController.spawnTree(size)) {
            print("[TreeDecoratorMain] ERROR: spawnTree failed for " + size);
            return;
        }
        this.call("finaleFX.buildLights", () => this.finaleFX.buildLights(
            this.treeController.getLightsParent(), this.treeController.getTreeScale(), this.treeController.getStarLocalPos()));
        this.call("audio.click", () => this.audioController.playClick());
        this.call("sizeSelector.hide", () => { this.sizeSelectorUI.setHighlighted(size); this.sizeSelectorUI.hide(); });
        this.call("palette.show", () => { this.decorationPaletteUI.show(true); this.decorationPaletteUI.setLightButtonEnabled(true); });
        this.call("follow.show", () => { this.paletteFollow.setFollowing(true); this.paletteFollow.snapToTarget(); this.paletteFollow.fadeIn(); });
        this.decorationController.setInteractionEnabled(true);
        this.decorationController.setOrnamentConfig(this.state.ornamentColor, this.state.stampKind, this.state.stampValue);
        print("[TreeDecoratorMain] phase choosing -> decorating; size=" + size +
            " height=" + this.treeController.getTreeHeightCm().toFixed(1) + "cm base=" + v3str(this.treeController.getBaseWorldPos()));
    }

    /** Back to the opening state (size selector), clearing tree, decorations and finale. */
    reset(): void {
        if (!this.started) return;
        this.call("finaleFX.stop", () => { this.finaleFX.stopFinale(); this.finaleFX.clearLights(); });
        this.decorationController.hideOrnamentPreview();
        this.treeController.clearTree();
        this.state.reset();
        this.paintOpening();
        print("[TreeDecoratorMain] reset -> phase=choosing");
    }

    getTreeState(): TreeStateInfo {
        const t = this.treeController;
        return {
            spawned: t.isSpawned(),
            size: t.getSize(),
            scale: t.getTreeScale(),
            heightCm: t.getTreeHeightCm(),
            basePos: t.getBaseWorldPos(),
            onTable: t.isOnTable(),
            starWorldPos: t.getStarWorldPos(),
            fairyLightCount: this.safe(() => this.finaleFX.getFairyLightCount(), 0),
            tableVisible: t.isTableVisible(),
        };
    }

    selectOrnament(): void {
        if (this.state.phase !== "decorating") { print("[TreeDecoratorMain] selectOrnament ignored in phase " + this.state.phase); return; }
        const s = this.state;
        this.call("customizer.show", () => {
            this.ornamentCustomizerUI.show();
            this.ornamentCustomizerUI.setSelectedColor(s.ornamentColor);
            this.ornamentCustomizerUI.setStampTab(s.stampKind);
            this.ornamentCustomizerUI.setSelectedStamp(s.stampKind, s.stampValue);
        });
        this.call("palette.highlight", () => this.decorationPaletteUI.setSlotHighlighted("Ornament", true));
        this.decorationController.setOrnamentConfig(s.ornamentColor, s.stampKind, s.stampValue);
        this.decorationController.showOrnamentPreview();
        this.call("audio.click", () => this.audioController.playClick());
        print("[TreeDecoratorMain] ornament selected -> customizer + preview shown");
    }

    selectOrnamentColor(color: string): void {
        if (!this.state.setOrnamentColor(color)) { print("[TreeDecoratorMain] unknown ornament color '" + color + "'"); return; }
        this.call("customizer.color", () => this.ornamentCustomizerUI.setSelectedColor(this.state.ornamentColor));
        this.applyOrnamentConfig();
        this.call("audio.click", () => this.audioController.playClick());
        print("[TreeDecoratorMain] ornament color -> " + this.state.ornamentColor);
    }

    setStamp(kind: string, value: string): void {
        if (!this.state.setStamp(kind, value)) { print("[TreeDecoratorMain] unknown stamp kind '" + kind + "'"); return; }
        const s = this.state;
        this.call("customizer.stamp", () => {
            this.ornamentCustomizerUI.setStampTab(s.stampKind);
            if (s.stampKind === "letter") {
                const idx = LETTERS.indexOf(s.stampValue);
                if (idx >= 0) this.ornamentCustomizerUI.setLetterPage(Math.floor(idx / LETTERS_PER_PAGE));
            }
            this.ornamentCustomizerUI.setSelectedStamp(s.stampKind, s.stampValue);
        });
        this.applyOrnamentConfig();
        this.call("audio.click", () => this.audioController.playClick());
        print("[TreeDecoratorMain] ornament stamp -> " + s.stampKind + " '" + s.stampValue + "'");
    }

    getOrnamentPreview(): { visible: boolean; color: string; stampKind: string; stampValue: string; tintRGB: vec3; stampText: string } {
        const info = this.decorationController.getOrnamentPreviewInfo();
        const s = this.state;
        return {
            visible: info.visible,
            color: s.ornamentColor,
            stampKind: s.stampKind,
            stampValue: s.stampValue,
            tintRGB: info.tintRGB,
            stampText: info.stampText,
        };
    }

    releaseAt(kind: string, worldPos: vec3): ReleaseResult {
        if (this.state.phase !== "decorating") {
            print("[TreeDecoratorMain] releaseAt ignored in phase " + this.state.phase);
            return { attached: false, attachIndex: -1, returning: false };
        }
        return this.decorationController.releaseAt(kind, worldPos);
    }

    placeDecoration(kind: string, worldPos: vec3): ReleaseResult {
        return this.releaseAt(kind, worldPos);
    }

    getAttachPointWorld(index: number): vec3 { return this.treeController.getAttachPointWorld(index); }
    getNearestAttachPoint(worldPos: vec3): NearestPoint { return this.treeController.getNearestAttachPoint(worldPos); }
    getSlotWorldPosition(kind: string): vec3 { return this.decorationController.getSlotWorldPosition(kind); }
    isReturning(kind: string): boolean { return this.decorationController.isReturning(kind); }

    startFinale(): void {
        if (this.state.phase !== "decorating") { print("[TreeDecoratorMain] startFinale ignored in phase " + this.state.phase); return; }
        this.state.setPhase("finale");
        this.closeCustomizer();
        this.decorationController.setInteractionEnabled(false);
        this.call("tree.dragOff", () => this.treeController.setDragEnabled(false));
        this.call("follow.fadeOut", () => this.paletteFollow.fadeOut());
        this.call("palette.hide", () => this.decorationPaletteUI.hide(true));
        this.call("finaleFX.start", () => this.finaleFX.startFinale(this.treeController.getStarWorldPos(), this.treeController.getTreeScale()));
        const banner = this.treeController.getBannerPose();
        this.call("banner.reveal", () => this.bannerUI.reveal(banner.position, banner.scale));
        const edit = this.treeController.getEditButtonPose();
        this.call("editTree.show", () => { this.editTreeUI.setWorldPose(edit.position, edit.scale); this.editTreeUI.show(); });
        this.call("audio.finale", () => this.audioController.playFinale());
        print("[TreeDecoratorMain] phase decorating -> finale (banner at " + v3str(banner.position) + ")");
    }

    editTree(): void {
        if (this.state.phase !== "finale") { print("[TreeDecoratorMain] editTree ignored in phase " + this.state.phase); return; }
        this.state.setPhase("decorating");
        this.call("tree.dragOn", () => this.treeController.setDragEnabled(true));
        this.call("finaleFX.stop", () => this.finaleFX.stopFinale());
        this.call("banner.hide", () => this.bannerUI.hide());
        this.call("editTree.hide", () => this.editTreeUI.hide());
        this.call("palette.show", () => this.decorationPaletteUI.show(true));
        this.call("follow.fadeIn", () => { this.paletteFollow.setFollowing(true); this.paletteFollow.fadeIn(); });
        this.decorationController.setInteractionEnabled(true);
        this.call("audio.click", () => this.audioController.playClick());
        print("[TreeDecoratorMain] phase finale -> decorating (Edit Tree)");
    }

    // ================= Internal handlers =================
    private onSlotTapped(kind: string): void {
        if (kind === "Ornament") {
            this.selectOrnament();
        } else {
            this.call("audio.click", () => this.audioController.playClick());
        }
    }

    private onDecorationAttached(rec: AttachRecord): void {
        this.state.addAttached(rec);
        this.call("follow.release", () => this.paletteFollow.setHeld(false));
        this.call("audio.snap", () => this.audioController.playSnap());
        if (rec.kind === "Ornament" && !this.decorationController.isOrnamentPreviewVisible()) {
            this.call("customizer.hide", () => this.ornamentCustomizerUI.hide());
            this.call("palette.unhighlight", () => this.decorationPaletteUI.setSlotHighlighted("Ornament", false));
        }
        print("[TreeDecoratorMain] attached " + rec.kind + " at point #" + rec.attachIndex + " " + v3str(rec.worldPos) +
            (rec.kind === "Ornament" ? " color=" + rec.color + " stamp=" + rec.stampKind + ":" + rec.stampValue : "") +
            " (total " + this.state.attached.length + ")");
    }

    private closeCustomizer(): void {
        this.call("customizer.hide", () => this.ornamentCustomizerUI.hide());
        this.call("palette.unhighlight", () => this.decorationPaletteUI.setSlotHighlighted("Ornament", false));
        this.decorationController.hideOrnamentPreview();
    }

    private applyOrnamentConfig(): void {
        const s = this.state;
        this.decorationController.setOrnamentConfig(s.ornamentColor, s.stampKind, s.stampValue);
    }

    /** Debug helper: expected tint for a color name (used in prints / scenarios). */
    colorRGB(color: string): vec3 {
        const c = ORNAMENT_COLOR_RGB[color] || ORNAMENT_COLOR_RGB.red;
        return new vec3(c.r, c.g, c.b);
    }

    /** Debug helper: readable stamp text for current config. */
    currentStampText(): string { return stampTextFor(this.state.stampKind, this.state.stampValue); }

    // ================= Utilities =================
    /** Run a cross-component call, logging (not crashing) when a module is unwired or its API differs. */
    private call(label: string, fn: () => void): void {
        try { fn(); } catch (e) { print("[TreeDecoratorMain] WARN " + label + " failed: " + e); }
    }

    private safe<T>(fn: () => T, fallback: T): T {
        try { const v = fn(); return v === undefined ? fallback : v; } catch (e) { return fallback; }
    }

    private setColliderDebugAllRoots(enable: boolean): void {
        const n = global.scene.getRootObjectsCount();
        for (let i = 0; i < n; i++) this.setColliderDebugAll(global.scene.getRootObject(i), enable);
    }

    // Toggles debugDrawEnabled on every ColliderComponent / BodyComponent under obj (Hard Rule 6.7).
    private setColliderDebugAll(obj: SceneObject, enable: boolean): void {
        const c = obj.getComponent("Physics.ColliderComponent") as ColliderComponent | null;
        if (c) c.debugDrawEnabled = enable;
        const b = obj.getComponent("Physics.BodyComponent") as ColliderComponent | null;
        if (b) b.debugDrawEnabled = enable;
        for (let i = 0; i < obj.getChildrenCount(); i++) this.setColliderDebugAll(obj.getChild(i), enable);
    }
}
