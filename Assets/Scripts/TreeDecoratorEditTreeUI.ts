// TreeDecoratorEditTreeUI.ts — small, subtle "Edit Tree" capsule shown near the tree base
// after the finale. Passive view: renders what it is told, reports intent via onEditTree.
//
// UIKit 4.0.0 / InteractionKit 4.0.0 / LS 5.25.1.26112106 — composed with the project-local
// helper (./UIKitHelpers). Attached by bootstrap to the scene-authored root "EditTreeUI".

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {
  BUTTON_Z_LIFT,
  COLORS,
  VisibilityGroup,
  addButton,
  contentHost,
  ensureCanvas,
  makeRect,
  obj,
  runTween
} from "./UIKitHelpers"

const DIST = 50 // viewing distance (cm)
const BTN_W = 10
const BTN_H = 3.5
const HIT_W = 16
const HIT_H = 8
const ICON_CM = 1.8
const FADE_S = 0.25

@component
export class TreeDecoratorEditTreeUI extends BaseScriptComponent {
  /** Optional: when wired, setWorldPose yaw-faces the root toward this camera (level). */
  @input
  @allowUndefined
  cameraObject: SceneObject

  private _onEditTree = new Event<void>()
  public readonly onEditTree: PublicApi<void> = this._onEditTree.publicApi()

  private root!: SceneObject
  private panel!: SceneObject
  private vg: VisibilityGroup | null = null
  private cancelFade: (() => void) | null = null
  private visible: boolean = false
  private visibilityExplicitlySet: boolean = false

  onAwake(): void {
    this.root = this.getSceneObject()

    // The ONE host toggled for show/hide.
    this.panel = obj(this.root, "Panel")
    ensureCanvas(this.panel, new vec2(HIT_W, HIT_H))

    // Faint soft glow behind the button (z = 0). Normal blend so its low alpha is honored.
    const glowSo = obj(this.panel, "Glow")
    const glow = makeRect(glowSo, BTN_W + 1, BTN_H + 1, {cornerRadius: 2.2, color: COLORS.card})
    glow.blendMode = RoundedRectBlendMode.Normal

    // Content host (+Z in front of the glow), created after it.
    const content = contentHost(this.panel)

    let editIcon: Texture | undefined = undefined
    try {
      editIcon = requireAsset("../Icons/edit.png") as Texture
    } catch (e) {
      print("[TreeDecoratorEditTreeUI] edit.png failed to load, text-only fallback: " + e)
      editIcon = undefined
    }

    addButton(content, "Edit Tree", BTN_W, BTN_H, () => this._onEditTree.invoke(), {
      variant: {shape: "Capsule", style: "Secondary"},
      role: "Button",
      distanceCm: DIST,
      leadingIcon: editIcon,
      iconSizeCM: editIcon ? ICON_CM : undefined,
      textColor: COLORS.text,
      hitW: HIT_W,
      hitH: HIT_H,
      asFlexItem: false,
      zLift: BUTTON_Z_LIFT,
      name: "EditTreeButton"
    })

    // Initial state (HIDDEN) applied once on the first late update, unless show/hide came first.
    const ev = this.createEvent("LateUpdateEvent")
    ev.bind(() => {
      this.removeEvent(ev)
      if (!this.visibilityExplicitlySet) {
        this.visible = false
        this.panel.enabled = false
      }
    })

    print("[TreeDecoratorEditTreeUI] built")
  }

  public show(): void {
    this.visibilityExplicitlySet = true
    this.visible = true
    this.stopFade()
    this.panel.enabled = true
    if (this.vg === null) this.vg = new VisibilityGroup(this.panel)
    const vg = this.vg
    vg.setOpacity(0)
    this.cancelFade = runTween(
      this,
      FADE_S,
      (t: number) => vg.setOpacity(t),
      () => {
        vg.setOpacity(1)
        this.cancelFade = null
      }
    )
  }

  public hide(): void {
    this.visibilityExplicitlySet = true
    this.visible = false
    this.stopFade()
    if (this.vg !== null) this.vg.setOpacity(1)
    this.panel.enabled = false
  }

  public isVisible(): boolean {
    return this.visible
  }

  /** Sets the ROOT's world position and uniform local scale (scale <= 0 -> 1). */
  public setWorldPose(position: vec3, scale: number): void {
    const s = scale > 0 ? scale : 1
    const tr = this.getSceneObject().getTransform()
    tr.setWorldPosition(position)
    tr.setLocalScale(new vec3(s, s, s))
    if (this.cameraObject) {
      const camPos = this.cameraObject.getTransform().getWorldPosition()
      const dir = new vec3(camPos.x - position.x, 0, camPos.z - position.z)
      if (dir.length > 0.001) {
        tr.setWorldRotation(quat.lookAt(dir.normalize(), vec3.up()))
      }
    }
  }

  private stopFade(): void {
    if (this.cancelFade !== null) {
      this.cancelFade()
      this.cancelFade = null
    }
  }
}
