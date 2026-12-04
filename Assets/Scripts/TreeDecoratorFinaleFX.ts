/**
 * TreeDecoratorFinaleFX.ts — runtime-built glow FX for the tree (on authored "TreeDecoratorRoot").
 *
 * Owns: one shared MeshBuilder octahedron, warm fairy-light points on the tree cone + a star halo
 *       (gentle twinkle), and the finale: pulsing lights, pooled falling snow around the user, and a
 *       golden sparkle burst from the star. Additive display: bright colors only (black = clear).
 * Expects: buildLights(parent, treeScale, starLocalPos) from the tree owner (parent is the tree's
 *          scale root, coords in tree-unit cm); startFinale/stopFinale from the main controller.
 * Must not: create UI / Text components, call into other ScriptComponents, or touch other files' objects
 *           beyond the "FairyLights" child it creates under the given parent.
 * onAwake: input validation, mesh build, own FinaleFXRoot creation, UpdateEvent bind only.
 * size reason: one cohesive FX owner (lights + halo + snow pool + burst pool + shared mesh/materials) driven by a single UpdateEvent; splitting would add cross-file state.
 */
import {
    TREE_HEIGHT_CM,
    TREE_BASE_RADIUS_CM,
    TREE_TRUNK_CM,
    findCameraObject,
} from "./TreeDecoratorSceneContracts";

interface Flake { obj: SceneObject; size: number; speed: number; phase: number; pos: vec3; }
interface Spark { obj: SceneObject; dir: vec3; size: number; }

@component
export class TreeDecoratorFinaleFX extends BaseScriptComponent {
    @input
    @allowUndefined
    @hint("Preferably an Unlit additive material. Fallback: clone of the tree GLB material.")
    glowMaterial: Material;

    @input fairyLightCount: number = 40;

    @input
    @widget(new ColorWidget())
    lightColor: vec4 = new vec4(1.0, 0.82, 0.45, 1);

    @input pulseBoost: number = 2.0;
    @input snowCount: number = 150;
    @input burstCount: number = 60;
    @input burstRadiusCm: number = 30;

    @input
    @allowUndefined
    @hint("Used to centre the snow on the user. Fallback: findCameraObject().")
    cameraObject: SceneObject;

    private mesh: RenderMesh | null = null;
    private fxRoot: SceneObject | null = null;
    private baseMat: Material | null = null;
    private lightMat: Material | null = null;
    private haloMat: Material | null = null;
    private snowMat: Material | null = null;
    private burstMat: Material | null = null;

    private lightsRoot: SceneObject | null = null;
    private lights: SceneObject[] = [];
    private lightBaseScale: number[] = [];
    private lightPhase: number[] = [];
    private halo: SceneObject | null = null;
    private haloBaseScale = 1;

    private flakes: Flake[] = [];
    private sparks: Spark[] = [];
    private snowActive = false;
    private burstActive = false;
    private burstFired = false;
    private lightsPulsing = false;
    private burstT = 0;
    private burstOrigin: vec3 = vec3.zero();
    private burstRadius = 30;
    private time = 0;

    onAwake(): void {
        this.mesh = this.buildOctahedron();
        this.fxRoot = global.scene.createSceneObject("FinaleFXRoot");
        this.fxRoot.setParent(this.getSceneObject());
        this.createEvent("UpdateEvent").bind(() => this.onUpdate());
    }

    // ---------------- Public API ----------------

    buildLights(parent: SceneObject, treeScale: number, starLocalPos: vec3): void {
        this.clearLights();
        if (!parent || !this.mesh) {
            print("[FinaleFX] buildLights: missing parent or mesh");
            return;
        }
        this.ensureMaterials(parent);
        const s = Math.max(0.01, treeScale || 1);
        const counter = Math.min(s, 1.8) / s;

        this.lightsRoot = global.scene.createSceneObject("FairyLights");
        this.lightsRoot.setParent(parent);
        this.lightsRoot.getTransform().setLocalPosition(vec3.zero());
        this.lightsRoot.getTransform().setLocalRotation(quat.quatIdentity());
        this.lightsRoot.getTransform().setLocalScale(vec3.one());

        const n = Math.max(0, Math.floor(this.fairyLightCount));
        const hMin = TREE_TRUNK_CM + 2;
        const hMax = TREE_HEIGHT_CM * 0.92;
        const turns = 7;
        for (let i = 0; i < n; i++) {
            const f = n > 1 ? i / (n - 1) : 0.5;
            const h = hMin + (hMax - hMin) * f + (Math.random() - 0.5) * 1.2;
            const ang = f * turns * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
            const r = TREE_BASE_RADIUS_CM * (1 - h / TREE_HEIGHT_CM) * 1.0 + 0.5;
            const pos = new vec3(Math.cos(ang) * r, h, Math.sin(ang) * r);
            const size = 0.9 * counter;
            const o = this.makePoint("FairyLight_" + i, this.lightsRoot, this.lightMat);
            o.getTransform().setLocalPosition(pos);
            o.getTransform().setLocalScale(vec3.one().uniformScale(size));
            this.lights.push(o);
            this.lightBaseScale.push(size);
            this.lightPhase.push(Math.random() * Math.PI * 2);
        }

        this.haloBaseScale = 3.5 * counter;
        this.halo = this.makePoint("StarHalo", this.lightsRoot, this.haloMat);
        this.halo.getTransform().setLocalPosition(starLocalPos || new vec3(0, TREE_HEIGHT_CM, 0));
        this.halo.getTransform().setLocalScale(vec3.one().uniformScale(this.haloBaseScale));

        this.applyLightBrightness(1);
        print("[FinaleFX] built " + this.lights.length + " fairy lights");
    }

    clearLights(): void {
        if (this.lightsRoot) {
            this.lightsRoot.destroy();
        }
        this.lightsRoot = null;
        this.lights = [];
        this.lightBaseScale = [];
        this.lightPhase = [];
        this.halo = null;
    }

    getFairyLightCount(): number {
        return this.lights.length;
    }

    startFinale(starWorldPos: vec3, treeScale: number): void {
        this.ensureMaterials(this.lightsRoot ? this.lightsRoot : this.getSceneObject());
        this.ensurePools();
        this.lightsPulsing = true;

        // Snow
        const cam = this.getCameraPos();
        for (const fl of this.flakes) {
            fl.pos = new vec3(
                cam.x + (Math.random() - 0.5) * 300,
                cam.y - 170 + Math.random() * 270,
                cam.z + (Math.random() - 0.5) * 300
            );
            fl.obj.getTransform().setWorldPosition(fl.pos);
            fl.obj.enabled = true;
        }
        this.snowActive = true;

        // Burst
        this.burstOrigin = starWorldPos ? starWorldPos : vec3.zero();
        this.burstRadius = this.burstRadiusCm * Math.min(Math.max(0.01, treeScale || 1), 2.5);
        this.burstT = 0;
        for (const sp of this.sparks) {
            sp.dir = this.randomDir();
            sp.size = 0.6 + Math.random() * 0.8;
            sp.obj.getTransform().setWorldPosition(this.burstOrigin);
            sp.obj.getTransform().setLocalScale(vec3.one().uniformScale(sp.size));
            sp.obj.enabled = true;
        }
        this.setMatColor(this.burstMat, new vec4(1, 0.85, 0.35, 1), 1);
        this.burstActive = true;
        this.burstFired = true;
        print("[FinaleFX] finale started");
    }

    stopFinale(): void {
        this.lightsPulsing = false;
        this.applyLightBrightness(1);
        for (let i = 0; i < this.lights.length; i++) {
            this.lights[i].getTransform().setLocalScale(vec3.one().uniformScale(this.lightBaseScale[i]));
        }
        this.snowActive = false;
        for (const fl of this.flakes) fl.obj.enabled = false;
        this.burstActive = false;
        for (const sp of this.sparks) sp.obj.enabled = false;
        this.burstFired = false;
        print("[FinaleFX] finale stopped");
    }

    isSnowActive(): boolean { return this.snowActive; }
    isBurstActive(): boolean { return this.burstActive; }
    hasBurstFired(): boolean { return this.burstFired; }
    isLightsPulsing(): boolean { return this.lightsPulsing; }

    getSnowVisibleCount(): number {
        let c = 0;
        for (const fl of this.flakes) if (fl.obj.enabled) c++;
        return c;
    }

    // ---------------- Update ----------------

    private onUpdate(): void {
        const dt = Math.min(getDeltaTime(), 0.1);
        this.time += dt;
        const t = this.time;

        // Twinkle / pulse
        let bright = 1;
        if (this.lightsPulsing) {
            const w = 0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.2);
            bright = 1 + (this.pulseBoost - 1) * w;
        }
        if (this.lights.length > 0) {
            this.applyLightBrightness(bright);
            for (let i = 0; i < this.lights.length; i++) {
                const ph = this.lightPhase[i];
                let k = 0.85 + 0.15 * Math.sin(t * 2.3 + ph);
                if (this.lightsPulsing) {
                    k *= 1 + 0.35 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.2 + i * 0.35));
                }
                this.lights[i].getTransform().setLocalScale(vec3.one().uniformScale(this.lightBaseScale[i] * k));
            }
        }
        if (this.halo) {
            const b = 1 + 0.12 * Math.sin(t * 1.3) + (this.lightsPulsing ? 0.15 : 0);
            this.halo.getTransform().setLocalScale(vec3.one().uniformScale(this.haloBaseScale * b));
        }

        // Snow
        if (this.snowActive && this.flakes.length > 0) {
            const cam = this.getCameraPos();
            for (const fl of this.flakes) {
                const drift = Math.sin(t * 0.6 + fl.phase) * 6;
                let p = new vec3(
                    fl.pos.x + drift * dt,
                    fl.pos.y - fl.speed * dt,
                    fl.pos.z + Math.cos(t * 0.45 + fl.phase) * 4 * dt
                );
                if (p.y < cam.y - 170) {
                    p = new vec3(
                        cam.x + (Math.random() - 0.5) * 300,
                        cam.y + 100 - Math.random() * 10,
                        cam.z + (Math.random() - 0.5) * 300
                    );
                }
                fl.pos = p;
                fl.obj.getTransform().setWorldPosition(p);
            }
        }

        // Burst
        if (this.burstActive) {
            this.burstT += dt;
            const dur = 1.4;
            const u = Math.min(this.burstT / dur, 1);
            const ease = 1 - Math.pow(1 - u, 3);
            const fade = 1 - u;
            for (const sp of this.sparks) {
                if (!sp.obj.enabled) continue;
                const p = this.burstOrigin.add(sp.dir.uniformScale(this.burstRadius * ease));
                sp.obj.getTransform().setWorldPosition(p);
                sp.obj.getTransform().setLocalScale(vec3.one().uniformScale(Math.max(0.001, sp.size * fade)));
                if (u >= 1) sp.obj.enabled = false;
            }
            this.setMatColor(this.burstMat, new vec4(1, 0.85, 0.35, 1), Math.max(0, fade));
            if (this.burstT >= 2.5) {
                this.burstActive = false;
                for (const sp of this.sparks) sp.obj.enabled = false;
            }
        }
    }

    // ---------------- Helpers ----------------

    private buildOctahedron(): RenderMesh | null {
        const mb = new MeshBuilder([
            { name: "position", components: 3 },
            { name: "normal", components: 3, normalized: true },
        ]);
        mb.topology = MeshTopology.Triangles;
        mb.indexType = MeshIndexType.UInt16;
        const v = [
            new vec3(1, 0, 0), new vec3(-1, 0, 0),
            new vec3(0, 1, 0), new vec3(0, -1, 0),
            new vec3(0, 0, 1), new vec3(0, 0, -1),
        ];
        // CCW faces viewed from outside
        const faces = [
            [2, 4, 0], [2, 0, 5], [2, 5, 1], [2, 1, 4],
            [3, 0, 4], [3, 5, 0], [3, 1, 5], [3, 4, 1],
        ];
        const data: number[] = [];
        const idx: number[] = [];
        let k = 0;
        for (const f of faces) {
            const a = v[f[0]], b = v[f[1]], c = v[f[2]];
            const n = a.add(b).add(c).normalize();
            for (const p of [a, b, c]) {
                data.push(p.x, p.y, p.z, n.x, n.y, n.z);
            }
            idx.push(k, k + 1, k + 2);
            k += 3;
        }
        mb.appendVerticesInterleaved(data);
        mb.appendIndices(idx);
        if (!mb.isValid()) {
            print("[FinaleFX] octahedron mesh invalid");
            return null;
        }
        mb.updateMesh();
        return mb.getMesh();
    }

    private ensureMaterials(searchRoot: SceneObject): void {
        if (this.lightMat) return;
        if (this.glowMaterial) {
            this.baseMat = this.glowMaterial;
            print("[FinaleFX] using glowMaterial input");
        } else {
            const rmv = this.findRmv(searchRoot);
            if (rmv && rmv.mainMaterial) {
                this.baseMat = rmv.mainMaterial;
                print("[FinaleFX] glowMaterial unset; cloning material from " + rmv.getSceneObject().name);
            } else {
                print("[FinaleFX] WARNING no glowMaterial and no RenderMeshVisual found; points use default material");
                return;
            }
        }
        this.lightMat = this.baseMat.clone();
        this.haloMat = this.baseMat.clone();
        this.snowMat = this.baseMat.clone();
        this.burstMat = this.baseMat.clone();
        this.setMatColor(this.lightMat, this.lightColor, 1);
        this.setMatColor(this.haloMat, new vec4(1, 0.88, 0.5, 1), 0.8);
        this.setMatColor(this.snowMat, new vec4(0.95, 0.97, 1, 1), 1);
        this.setMatColor(this.burstMat, new vec4(1, 0.85, 0.35, 1), 1);
    }

    private findRmv(obj: SceneObject): RenderMeshVisual | null {
        if (!obj) return null;
        const r = obj.getComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        if (r && obj !== this.lightsRoot) return r;
        for (let i = 0; i < obj.getChildrenCount(); i++) {
            const f = this.findRmv(obj.getChild(i));
            if (f) return f;
        }
        return null;
    }

    private setMatColor(mat: Material | null, c: vec4, brightness: number): void {
        if (!mat) return;
        try {
            mat.mainPass.baseColor = new vec4(c.x * brightness, c.y * brightness, c.z * brightness, c.w);
        } catch (e) {
            // material has no baseColor; leave as is
        }
    }

    private applyLightBrightness(b: number): void {
        this.setMatColor(this.lightMat, this.lightColor, b);
    }

    private makePoint(name: string, parent: SceneObject, mat: Material | null): SceneObject {
        const o = global.scene.createSceneObject(name);
        o.setParent(parent);
        const rmv = o.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
        if (this.mesh) rmv.mesh = this.mesh;
        if (mat) rmv.mainMaterial = mat;
        return o;
    }

    private ensurePools(): void {
        if (!this.fxRoot) return;
        if (this.flakes.length === 0) {
            const n = Math.max(0, Math.floor(this.snowCount));
            for (let i = 0; i < n; i++) {
                const o = this.makePoint("Snow_" + i, this.fxRoot, this.snowMat);
                const size = 0.6 + Math.random() * 0.6;
                o.getTransform().setLocalScale(vec3.one().uniformScale(size));
                o.enabled = false;
                this.flakes.push({ obj: o, size: size, speed: 12 + Math.random() * 13, phase: Math.random() * 6.283, pos: vec3.zero() });
            }
        }
        if (this.sparks.length === 0) {
            const n = Math.max(0, Math.floor(this.burstCount));
            for (let i = 0; i < n; i++) {
                const o = this.makePoint("Sparkle_" + i, this.fxRoot, this.burstMat);
                o.enabled = false;
                this.sparks.push({ obj: o, dir: this.randomDir(), size: 1 });
            }
        }
    }

    private getCameraPos(): vec3 {
        if (!this.cameraObject) {
            const c = findCameraObject();
            if (c) this.cameraObject = c;
        }
        return this.cameraObject ? this.cameraObject.getTransform().getWorldPosition() : vec3.zero();
    }

    private randomDir(): vec3 {
        const z = Math.random() * 2 - 1;
        const a = Math.random() * Math.PI * 2;
        const r = Math.sqrt(1 - z * z);
        return new vec3(r * Math.cos(a), z, r * Math.sin(a));
    }
}
