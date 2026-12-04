// TreeDecoratorBannerUI.ts — "Season's Greetings" banner revealed over the lit tree.
//
// Passive view: Main pushes reveal(targetWorldPos, scale) / hide(); the module holds no
// domain state and emits no events. Attached by bootstrap to the scene root "BannerUI".
//
// Built against UIKit 4.0.0 / InteractionKit 4.0.0 / Lens Studio 5.25.1.26112106 via the
// project-local helper ./UIKitHelpers (no flex layout here: a single centered text line
// over an optional faint glow plate).

import {
  COLORS,
  RoundedRectangle,
  dynamicText,
  ensureCanvas,
  makeRect,
  obj,
  roleSize,
  runTween
} from "./UIKitHelpers"

// Banner footprint at scale 1 (cm).
const BANNER_W = 30
const BANNER_H = 6
const PLATE_W = 32
const PLATE_H = 7
const PLATE_ALPHA = 0.25

// Text size: the line "Season's Greetings" (18 chars) should be ~28 cm wide at scale 1.
// Em-square in cm ~= size / 43.886; average serif glyph advance ~= 0.5 em, so
// width ~= 18 * 0.5 * size / 43.886 = 28  ->  size ~= 136.5.
// roleSize("Title1", d) = 105 * d / 110  ->  d = 143 gives 136.5.
const TEXT_SIZE_DISTANCE_EQUIV_CM = 143
const BANNER_TEXT = "Season's Greetings"

const RISE_CM = 6
const REVEAL_SECONDS = 1.2
const RIBBON_W = 40
const RIBBON_H = 15
// Ribbon band centre line (flipped art): ends ~(+-14, -1.2), middle ~(0, +1.9) => circle fit
const ARC_RADIUS_CM = 27
const ARC_CENTER_Y_CM = 1.0 - 27
const ARC_TEXT_SPAN_CM = 25
const LETTER_COLOR = new vec4(1.0, 0.95, 0.8, 1)

@component
export class TreeDecoratorBannerUI extends BaseScriptComponent {
  @input
  @allowUndefined
  @hint("Optional warm festive serif font; default font is used when unset")
  font: Font

  @input
  @allowUndefined
  @hint("Optional camera SceneObject for billboarding; auto-discovered when unset")
  cameraObject: SceneObject

  @input
  @allowUndefined
  @hint("Red scroll ribbon art (black background = transparent with the additive material)")
  ribbonTexture: Texture

  @input
  @allowUndefined
  @hint("Additive unlit material for the glowing ribbon")
  ribbonMaterial: Material

  private ribbonMat: Material | null = null
  private curAlpha = 0
  private litT = 0

  private root!: SceneObject
  private panel!: SceneObject
  private letters: Text[] = []
  private plate: RoundedRectangle | null = null
  private cameraTransform: Transform | null = null
  private cancelTween: (() => void) | null = null
  private visible = false
  private warnedNoCamera = false

  onAwake(): void {
    this.root = this.getSceneObject()

    // The ONE host toggled for show/hide.
    this.panel = obj(this.root, "Panel")
    // Canvas (Hierarchy sorting) so the plate and text never z-fight.
    ensureCanvas(this.panel, new vec2(PLATE_W, PLATE_H))

    // Glowing red ribbon behind the text (additive: black art background disappears).
    this.buildRibbon()

    // Faint gold glow plate at z = 0 (created first => sorts behind).
    try {
      const plateSo = obj(this.panel, "GlowPlate")
      this.plate = makeRect(plateSo, PLATE_W, PLATE_H, {
        cornerRadius: 1.6,
        color: this.withAlpha(COLORS.goldGlow, 0)
      })
    } catch (e) {
      print("[TreeDecoratorBannerUI] glow plate unavailable, text only: " + e)
      this.plate = null
    }

    // Raw Text at +DYNAMIC_TEXT_Z_OFFSET (helper applies it), transform scale stays 1.
    // One Text per letter, laid along the ribbon's upward arch.
    this.buildArchedText()

    // Single persistent billboard driver; no-op while hidden or without a camera.
    this.createEvent("UpdateEvent").bind(() => this.billboard())
    this.createEvent("OnStartEvent").bind(() => this.resolveCamera())

    // Initial state: HIDDEN (no flex layout to wait for).
    this.panel.enabled = false
    this.visible = false

    print("[TreeDecoratorBannerUI] built (text size " + roleSize("Title1", TEXT_SIZE_DISTANCE_EQUIV_CM).toFixed(1) + ")")
  }

  // ─── Public API ─────────────────────────────────────────────────────────

  /** Fade in and float up ~6 cm (x scale) over ~1.2 s into targetWorldPos; stays up. */
  public reveal(targetWorldPos: vec3, scale: number): void {
    if (!this.panel || !targetWorldPos) {
      print("[TreeDecoratorBannerUI] reveal ignored (not built or no target)")
      return
    }
    const s = scale > 0 ? scale : 1
    this.stopTween()

    const tr = this.root.getTransform()
    const start = targetWorldPos.sub(new vec3(0, RISE_CM * s, 0))
    tr.setLocalScale(new vec3(s, s, s))
    tr.setWorldPosition(start)
    this.applyAlpha(0)

    this.panel.enabled = true
    this.visible = true
    this.billboard()

    this.cancelTween = runTween(
      this,
      REVEAL_SECONDS,
      (t: number) => {
        tr.setWorldPosition(vec3.lerp(start, targetWorldPos, t))
        this.applyAlpha(t)
      },
      () => {
        tr.setWorldPosition(targetWorldPos)
        this.applyAlpha(1)
        this.cancelTween = null
      }
    )
  }

  public hide(): void {
    this.stopTween()
    if (this.panel) this.panel.enabled = false
    this.visible = false
  }

  public isVisible(): boolean {
    return this.visible
  }

  // ─── Internals ──────────────────────────────────────────────────────────

  private stopTween(): void {
    if (this.cancelTween) {
      this.cancelTween()
      this.cancelTween = null
    }
  }

  /** Letters on a circular arc matching the flipped ribbon band (centre high, ends low). */
  private buildArchedText(): void {
    const widthOf = (c: string): number => {
      if (c === " ") return 0.32
      if ("il'.,j".indexOf(c) >= 0) return 0.26
      if ("mw".indexOf(c) >= 0) return 0.78
      if (c === "G") return 0.74
      if (c >= "A" && c <= "Z") return 0.66
      return 0.52
    }
    const chars = BANNER_TEXT.split("")
    const raw = chars.map(widthOf)
    const total = raw.reduce((x, y) => x + y, 0)
    const k = ARC_TEXT_SPAN_CM / total
    let u = -ARC_TEXT_SPAN_CM / 2
    for (let i = 0; i < chars.length; i++) {
      const w = raw[i] * k
      const mid = u + w / 2
      u += w
      if (chars[i] === " ") continue
      const t = dynamicText(this.panel, chars[i], "Title1", Math.max(w * 2, 2), BANNER_H, {
        distanceCm: TEXT_SIZE_DISTANCE_EQUIV_CM,
        color: this.withAlpha(LETTER_COLOR, 0),
        font: this.font ? this.font : undefined,
        asFlexItem: false
      })
      t.outlineSettings.enabled = true
      t.outlineSettings.size = 0.15
      t.outlineSettings.fill.color = this.outlineColor(0)
      const th = mid / ARC_RADIUS_CM
      const tr = t.getSceneObject().getTransform()
      const z = tr.getLocalPosition().z
      tr.setLocalPosition(new vec3(ARC_RADIUS_CM * Math.sin(th), ARC_CENTER_Y_CM + ARC_RADIUS_CM * Math.cos(th), z))
      tr.setLocalRotation(quat.fromEulerAngles(0, 0, -th))
      this.letters.push(t)
    }
  }

  private buildRibbon(): void {
    if (!this.ribbonTexture || !this.ribbonMaterial) return
    try {
      const so = obj(this.panel, "Ribbon")
      so.getTransform().setLocalPosition(new vec3(0, -1.2, -0.5))
      const w = RIBBON_W / 2, h = RIBBON_H / 2
      const mb = new MeshBuilder([
        { name: "position", components: 3 },
        { name: "normal", components: 3 },
        { name: "texture0", components: 2 }
      ])
      mb.topology = MeshTopology.Triangles
      mb.indexType = MeshIndexType.UInt16
      mb.appendVerticesInterleaved([
        -w, -h, 0, 0, 0, 1, 0, 1,
        w, -h, 0, 0, 0, 1, 1, 1,
        w, h, 0, 0, 0, 1, 1, 0,
        -w, h, 0, 0, 0, 1, 0, 0
      ])
      mb.appendIndices([0, 1, 2, 0, 2, 3])
      mb.updateMesh()
      const rmv = so.createComponent("Component.RenderMeshVisual") as RenderMeshVisual
      rmv.mesh = mb.getMesh()
      this.ribbonMat = this.ribbonMaterial.clone()
      this.ribbonMat.mainPass.baseTex = this.ribbonTexture
      this.ribbonMat.mainPass.baseColor = new vec4(0, 0, 0, 1)
      rmv.mainMaterial = this.ribbonMat
    } catch (e) {
      print("[TreeDecoratorBannerUI] ribbon unavailable: " + e)
      this.ribbonMat = null
    }
  }

  /** Ribbon brightness: fades with alpha, then gently pulses so the banner reads as lit. */
  private applyRibbon(a: number): void {
    if (!this.ribbonMat) return
    const pulse = 1.15 + 0.25 * Math.sin(this.litT * 2.4)
    const k = a * pulse
    this.ribbonMat.mainPass.baseColor = new vec4(k, k, k, 1)
  }

  private applyAlpha(a: number): void {
    this.curAlpha = a
    this.applyRibbon(a)
    for (const t of this.letters) {
      t.textFill.color = this.withAlpha(LETTER_COLOR, a)
      t.outlineSettings.fill.color = this.outlineColor(a)
    }
    if (this.plate) this.plate.backgroundColor = this.withAlpha(COLORS.goldGlow, PLATE_ALPHA * a)
  }

  private outlineColor(a: number): vec4 {
    return new vec4(1.0, 0.62, 0.22, 0.6 * a)
  }

  private withAlpha(c: vec4, a: number): vec4 {
    return new vec4(c.x, c.y, c.z, a)
  }

  private resolveCamera(): void {
    if (this.cameraObject) {
      this.cameraTransform = this.cameraObject.getTransform()
      return
    }
    const count = global.scene.getRootObjectsCount()
    for (let i = 0; i < count; i++) {
      const found = this.findCamera(global.scene.getRootObject(i))
      if (found) {
        this.cameraTransform = found.getTransform()
        return
      }
    }
    if (!this.warnedNoCamera) {
      this.warnedNoCamera = true
      print("[TreeDecoratorBannerUI] no camera found; billboarding disabled")
    }
  }

  private findCamera(so: SceneObject): SceneObject | null {
    if (so.getComponent("Component.Camera")) return so
    const n = so.getChildrenCount()
    for (let i = 0; i < n; i++) {
      const f = this.findCamera(so.getChild(i))
      if (f) return f
    }
    return null
  }

  /** Yaw-only: rotate the root so its +Z (text front) points toward the camera. */
  private billboard(): void {
    if (this.visible) {
      this.litT += getDeltaTime()
      this.applyRibbon(this.curAlpha)
    }
    if (!this.visible || !this.cameraTransform) return
    const tr = this.root.getTransform()
    const camPos = this.cameraTransform.getWorldPosition()
    const pos = tr.getWorldPosition()
    const dx = camPos.x - pos.x
    const dz = camPos.z - pos.z
    if (dx * dx + dz * dz < 1e-4) return
    const yaw = Math.atan2(dx, dz)
    tr.setWorldRotation(quat.fromEulerAngles(0, yaw, 0))
  }
}
