/**
 * TreeDecoratorPaletteFollow.ts — yaw-only, leveled, lagged camera follow for "PaletteRoot",
 * plus a palette alpha value (fade tween) that UI modules consume via onAlphaChanged.
 *
 * Owns: PaletteRoot world pose while following; palette alpha (0..1) and its fade tween.
 * Expects: attached to the authored "PaletteRoot" scene root; cameraObject optional
 *          (falls back to findCameraObject() at OnStart).
 * Must not: import UI modules, touch Text components, or call into other scripts.
 *
 * Produces: setFollowing, setHeld, snapToTarget, fadeIn, fadeOut, setAlphaImmediate,
 *           getAlpha, isShown, getTargetWorldPos, onAlphaChanged: PublicApi<number>.
 */
import Event, { PublicApi } from "InteractionKit.lspkg/Utils/Event";
import { findCameraObject, v3str } from "./TreeDecoratorSceneContracts";

@component
export class TreeDecoratorPaletteFollow extends BaseScriptComponent {
  @input
  @allowUndefined
  cameraObject: SceneObject;

  @input
  @hint("Offset in camera yaw frame: +x right, +y up, -z forward (cm)")
  followOffset: vec3 = new vec3(14, -10, -38);

  @input
  @widget(new SliderWidget(0.5, 15, 0.5))
  followSmoothing: number = 4;

  @input
  fadeDurationSec: number = 0.4;

  private alphaEvent = new Event<number>();
  public readonly onAlphaChanged: PublicApi<number> = this.alphaEvent.publicApi();

  private camT: Transform | null = null;
  private myT: Transform | null = null;
  private following = true;
  private held = false;
  private warnedNoCamera = false;

  private alpha = 0;
  private alphaFrom = 0;
  private alphaTo = 0;
  private fadeElapsed = 0;
  private fading = false;

  onAwake(): void {
    this.myT = this.getSceneObject().getTransform();
    this.createEvent("OnStartEvent").bind(() => this.onStart());
    this.createEvent("UpdateEvent").bind(() => this.onUpdate());
  }

  private onStart(): void {
    const cam = this.cameraObject ? this.cameraObject : findCameraObject();
    if (cam) {
      this.camT = cam.getTransform();
    } else {
      this.warnNoCamera();
    }
  }

  private warnNoCamera(): void {
    if (this.warnedNoCamera) return;
    this.warnedNoCamera = true;
    print("[PaletteFollow] No camera found; follow disabled.");
  }

  // ---------- Public API ----------
  public setFollowing(on: boolean): void {
    this.following = on;
  }

  public setHeld(held: boolean): void {
    this.held = held;
    print("[PaletteFollow] setHeld(" + held + ")");
  }

  public snapToTarget(): void {
    if (!this.camT || !this.myT) return;
    const pos = this.getTargetWorldPos();
    this.myT.setWorldPosition(pos);
    this.myT.setWorldRotation(this.yawToward(pos));
  }

  public fadeIn(): void {
    print("[PaletteFollow] fadeIn at " + (this.myT ? v3str(this.myT.getWorldPosition()) : "?"));
    this.startFade(1);
  }

  public fadeOut(): void {
    print("[PaletteFollow] fadeOut");
    this.startFade(0);
  }

  public setAlphaImmediate(a: number): void {
    const v = Math.max(0, Math.min(1, a));
    this.fading = false;
    this.alpha = v;
    this.alphaFrom = v;
    this.alphaTo = v;
    this.alphaEvent.invoke(v);
  }

  public getAlpha(): number {
    return this.alpha;
  }

  public isShown(): boolean {
    return this.alphaTo === 1;
  }

  public getTargetWorldPos(): vec3 {
    if (!this.camT) {
      return this.myT ? this.myT.getWorldPosition() : vec3.zero();
    }
    const c = this.camT.getWorldPosition();
    const q = this.camT.getWorldRotation();
    const raw = q.multiplyVec3(new vec3(0, 0, -1));
    let f = new vec3(raw.x, 0, raw.z);
    f = f.length > 1e-4 ? f.normalize() : new vec3(0, 0, -1);
    const r = f.cross(vec3.up()).normalize();
    const o = this.followOffset;
    return c
      .add(r.uniformScale(o.x))
      .add(vec3.up().uniformScale(o.y))
      .add(f.uniformScale(-o.z));
  }

  // ---------- Internals ----------
  private yawToward(pos: vec3): quat {
    const c = this.camT ? this.camT.getWorldPosition() : pos.add(new vec3(0, 0, 1));
    let d = new vec3(c.x - pos.x, 0, c.z - pos.z);
    d = d.length > 1e-4 ? d.normalize() : new vec3(0, 0, 1);
    return quat.fromEulerAngles(0, Math.atan2(d.x, d.z), 0);
  }

  private startFade(to: number): void {
    this.alphaFrom = this.alpha;
    this.alphaTo = to;
    this.fadeElapsed = 0;
    this.fading = true;
    if (this.fadeDurationSec <= 0) this.finishFade();
  }

  private finishFade(): void {
    this.fading = false;
    this.alpha = this.alphaTo;
    this.alphaEvent.invoke(this.alpha);
  }

  private onUpdate(): void {
    const dt = getDeltaTime();

    if (this.fading) {
      this.fadeElapsed += dt;
      const u = Math.min(1, this.fadeElapsed / Math.max(1e-4, this.fadeDurationSec));
      if (u >= 1) {
        this.finishFade();
      } else {
        const s = u * u * (3 - 2 * u);
        this.alpha = this.alphaFrom + (this.alphaTo - this.alphaFrom) * s;
        this.alphaEvent.invoke(this.alpha);
      }
    }

    if (!this.following || this.held || !this.myT) return;
    if (!this.camT) {
      this.warnNoCamera();
      return;
    }
    const t = 1 - Math.exp(-this.followSmoothing * dt);
    const target = this.getTargetWorldPos();
    const pos = vec3.lerp(this.myT.getWorldPosition(), target, t);
    this.myT.setWorldPosition(pos);
    const rot = quat.slerp(this.myT.getWorldRotation(), this.yawToward(pos), t);
    this.myT.setWorldRotation(rot);
  }
}
