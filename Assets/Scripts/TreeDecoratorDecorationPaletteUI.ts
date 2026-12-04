// TreeDecoratorDecorationPaletteUI.ts — passive decoration palette panel.
//
// Renders a 2x3 grid of decoration slots (each slot exposes a 3D anchor SceneObject that
// the controller parents decorations to) plus a glowing "Light the Tree" button.
// Holds no domain state: it renders what is pushed and reports intent via events.
//
// UIKit 4.0.0 / InteractionKit 4.0.0 / LS 5.25.1.26112106 via project-local UIKitHelpers.

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {
  COLORS,
  BUTTON_Z_LIFT,
  obj,
  ensureCanvas,
  contentHost,
  makeRect,
  panelBacking,
  rootFlex,
  flexRow,
  flexColumn,
  flexCell,
  refreshFlex,
  addLabel,
  addButton,
  addTile,
  runTween,
  FlexDirection,
  FlexAlign,
  FlexJustify,
  Button,
  RoundedRectangle,
  VisibilityGroup
} from "./UIKitHelpers"
import {RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"

const DIST = 45
const PANEL_W = 24
const PANEL_H = 34
const PAD_X = 1.2
const PAD_Y = 1.2
const ROOT_GAP = 0.9
const INNER_W = PANEL_W - 2 * PAD_X

const SLOT_SIZE = 6.5
const CAPTION_H = 2.4
const SLOT_CELL_H = SLOT_SIZE + 1.8
const SLOT_GAP = 0.8
const GRID_W = 3 * SLOT_SIZE + 2 * SLOT_GAP
const GRID_H = 2 * SLOT_CELL_H + SLOT_GAP
const ANCHOR_Z = 2.0

const LIGHT_CELL_W = 19.5
const LIGHT_CELL_H = 6.5
const LIGHT_BTN_W = 21
const LIGHT_BTN_H = 6.5

const FADE_S = 0.35
const SCALE_FROM = 0.95
const GLOW_DIM_FACTOR = 0.3

const SLOT_KINDS: string[] = ["Ornament", "CandyCane", "WhiteDove", "Poinsettia", "Pinecone", "Tinsel"]
const SLOT_CAPTIONS: {[kind: string]: string} = {
  Ornament: "Ornament",
  CandyCane: "Candy Cane",
  WhiteDove: "White Dove",
  Poinsettia: "Poinsettia",
  Pinecone: "Pinecone",
  Tinsel: "Tinsel"
}

interface SlotRefs {
  cell: SceneObject
  halo: SceneObject
  button: Button
  anchor: SceneObject
}

@component
export class TreeDecoratorDecorationPaletteUI extends BaseScriptComponent {
  private _onLightTree = new Event<void>()
  public readonly onLightTree: PublicApi<void> = this._onLightTree.publicApi()

  private _onSlotTapped = new Event<{kind: string}>()
  public readonly onSlotTapped: PublicApi<{kind: string}> = this._onSlotTapped.publicApi()

  private panel!: SceneObject
  private slots: {[kind: string]: SlotRefs} = {}
  private lightButton!: Button
  private lightGlow!: RoundedRectangle

  private visGroup: VisibilityGroup | null = null
  private cancelTween: (() => void) | null = null
  private logicalVisible: boolean = false
  private visibilityExplicitlySet: boolean = false
  private lightEnabled: boolean = true

  onAwake(): void {
    const root = this.getSceneObject()

    // Icons (lifecycle-only load; text-only fallback on failure).
    let paletteIcon: Texture | undefined = undefined
    let starsIcon: Texture | undefined = undefined
    try {
      paletteIcon = requireAsset("../Icons/palette_wght700.png") as Texture
    } catch (e) {
      print("[TreeDecoratorDecorationPaletteUI] palette icon failed, text-only header: " + e)
      paletteIcon = undefined
    }
    try {
      starsIcon = requireAsset("../Icons/stars.png") as Texture
    } catch (e) {
      print("[TreeDecoratorDecorationPaletteUI] stars icon failed, text-only button: " + e)
      starsIcon = undefined
    }

    // Panel host (the one object toggled for show/hide).
    this.panel = obj(root, "Panel")
    ensureCanvas(this.panel, new vec2(PANEL_W, PANEL_H))
    const backing = panelBacking(this.panel, PANEL_W, PANEL_H)
    backing.blendMode = RoundedRectBlendMode.Normal
    const content = contentHost(this.panel)
    rootFlex(content, FlexDirection.Column, PANEL_W, PANEL_H, {
      padX: PAD_X,
      padY: PAD_Y,
      gap: ROOT_GAP,
      align: FlexAlign.Center,
      justify: FlexJustify.Start
    })

    // Header.
    const header = flexRow(content, INNER_W, 3.5, {
      align: FlexAlign.Center,
      justify: FlexJustify.Center,
      name: "Header"
    })
    addLabel(header, "Decorations", "Headline1", INNER_W, 3.5, {
      distanceCm: DIST,
      color: COLORS.textWarm,
      leadingIcon: paletteIcon,
      iconSizeCM: paletteIcon ? 2.6 : undefined
    })
    refreshFlex(header)

    // Slot grid: 2 rows x 3 columns.
    const grid = flexColumn(content, GRID_W, GRID_H, {
      gap: SLOT_GAP,
      align: FlexAlign.Center,
      justify: FlexJustify.Start,
      name: "SlotGrid"
    })
    for (let r = 0; r < 2; r++) {
      const row = flexRow(grid, GRID_W, SLOT_CELL_H, {
        gap: SLOT_GAP,
        align: FlexAlign.Center,
        justify: FlexJustify.Center,
        name: "SlotRow" + r
      })
      for (let c = 0; c < 3; c++) {
        const kind = SLOT_KINDS[r * 3 + c]
        this.buildSlot(row, kind)
      }
      refreshFlex(row)
    }
    refreshFlex(grid)

    // Light the Tree: gold glow plate + Primary capsule button in front.
    const lightCell = flexCell(content, LIGHT_CELL_W, LIGHT_CELL_H, "LightCell")
    const glowSO = obj(lightCell, "Glow")
    this.lightGlow = makeRect(glowSO, LIGHT_CELL_W, LIGHT_CELL_H, {
      cornerRadius: 3.2,
      color: COLORS.goldGlow,
      borderColor: COLORS.gold
    })
    this.lightGlow.blendMode = RoundedRectBlendMode.Normal
    const light = addButton(
      lightCell,
      "Light the Tree",
      LIGHT_BTN_W,
      LIGHT_BTN_H,
      () => {
        if (!this.lightEnabled) return
        this._onLightTree.invoke()
      },
      {
        asFlexItem: false,
        zLift: BUTTON_Z_LIFT,
        variant: {shape: "Capsule", style: "Primary"},
        leadingIcon: starsIcon,
        iconSizeCM: starsIcon ? 2.4 : undefined,
        role: "HeadlineXL",
        distanceCm: DIST,
        textColor: new vec4(1, 1, 1, 1),
        name: "LightTreeButton"
      }
    )
    this.lightButton = light.button

    refreshFlex(content)

    // Initial state (HIDDEN) applied one-shot on the first LateUpdate so Flex lays out first.
    const ev = this.createEvent("LateUpdateEvent")
    ev.bind(() => {
      this.removeEvent(ev)
      if (this.visibilityExplicitlySet) return
      this.applyInstant(false)
    })

    print("[TreeDecoratorDecorationPaletteUI] built")
  }

  private buildSlot(row: SceneObject, kind: string): void {
    const slotCol = flexColumn(row, SLOT_SIZE, SLOT_CELL_H, {
      gap: 0.2,
      align: FlexAlign.Center,
      justify: FlexJustify.Start,
      name: "Slot-" + kind
    })
    const tile = addTile(
      slotCol,
      "",
      SLOT_SIZE,
      SLOT_SIZE,
      () => {
        this._onSlotTapped.invoke({kind: kind})
      },
      {
        variant: {shape: "Rectangle", style: "Ghost"},
        distanceCm: DIST,
        name: "Slot-" + kind
      }
    )
    const haloRect = tile.halo.getComponent(RoundedRectangle.getTypeName()) as RoundedRectangle | null
    if (haloRect) haloRect.blendMode = RoundedRectBlendMode.Normal
    addLabel(slotCol, SLOT_CAPTIONS[kind], "Headline1", SLOT_SIZE, CAPTION_H, {
      distanceCm: DIST,
      color: COLORS.text
    })
    refreshFlex(slotCol)

    const anchor = obj(tile.cell, "Anchor-" + kind, new vec3(0, 0, ANCHOR_Z))
    this.slots[kind] = {cell: tile.cell, halo: tile.halo, button: tile.button, anchor: anchor}
  }

  // ─── Public API ───────────────────────────────────────────────────────────

  public show(animate: boolean): void {
    this.visibilityExplicitlySet = true
    this.logicalVisible = true
    this.stopTween()
    if (!this.panel) return
    if (!animate) {
      this.applyInstant(true)
      return
    }
    const vg = this.ensureVisGroup()
    const tr = this.panel.getTransform()
    vg.setOpacity(0)
    tr.setLocalScale(vec3.one().uniformScale(SCALE_FROM))
    this.panel.enabled = true
    this.cancelTween = runTween(
      this,
      FADE_S,
      (t: number) => {
        vg.setOpacity(t)
        tr.setLocalScale(vec3.one().uniformScale(SCALE_FROM + (1 - SCALE_FROM) * t))
      },
      () => {
        this.cancelTween = null
        vg.setOpacity(1)
        tr.setLocalScale(vec3.one())
      }
    )
  }

  public hide(animate: boolean): void {
    this.visibilityExplicitlySet = true
    this.logicalVisible = false
    this.stopTween()
    if (!this.panel) return
    if (!animate || !this.panel.enabled) {
      this.applyInstant(false)
      return
    }
    const vg = this.ensureVisGroup()
    const tr = this.panel.getTransform()
    const startOpacity = vg.opacity
    const startScale = tr.getLocalScale().x
    this.cancelTween = runTween(
      this,
      FADE_S,
      (t: number) => {
        vg.setOpacity(startOpacity * (1 - t))
        tr.setLocalScale(vec3.one().uniformScale(startScale + (SCALE_FROM - startScale) * t))
      },
      () => {
        this.cancelTween = null
        this.panel.enabled = false
        // Restore neutral appearance while hidden so the next show starts clean.
        vg.setOpacity(1)
        tr.setLocalScale(vec3.one())
      }
    )
  }

  public isVisible(): boolean {
    return this.logicalVisible
  }

  public getSlotAnchor(kind: string): SceneObject {
    const s = this.slots[kind]
    if (!s) {
      print("[TreeDecoratorDecorationPaletteUI] getSlotAnchor: unknown kind '" + kind + "'")
      return this.panel ? this.panel : this.getSceneObject()
    }
    return s.anchor
  }

  public getSlotKinds(): string[] {
    return SLOT_KINDS.slice()
  }

  public setSlotHighlighted(kind: string, on: boolean): void {
    const s = this.slots[kind]
    if (!s) {
      print("[TreeDecoratorDecorationPaletteUI] setSlotHighlighted: unknown kind '" + kind + "'")
      return
    }
    s.halo.enabled = on
  }

  public setLightButtonEnabled(enabled: boolean): void {
    this.lightEnabled = enabled
    if (this.lightButton) this.lightButton.inactive = !enabled
    if (this.lightGlow) {
      const g = COLORS.goldGlow
      const b = COLORS.gold
      const f = enabled ? 1 : GLOW_DIM_FACTOR
      this.lightGlow.backgroundColor = new vec4(g.x, g.y, g.z, g.w * f)
      this.lightGlow.borderColor = new vec4(b.x, b.y, b.z, b.w * (enabled ? 1 : 0.4))
      // Rebaseline the fade group so the new tint is not overwritten by the next fade write.
      if (this.visGroup) this.visGroup.refresh()
    }
  }

  // ─── Internals ────────────────────────────────────────────────────────────

  private ensureVisGroup(): VisibilityGroup {
    if (!this.visGroup) {
      this.visGroup = new VisibilityGroup(this.panel)
    } else {
      // Re-discover: decorations may have been parented to / removed from anchors since last fade.
      this.visGroup.refresh()
    }
    return this.visGroup
  }

  private stopTween(): void {
    if (this.cancelTween) {
      this.cancelTween()
      this.cancelTween = null
    }
  }

  private applyInstant(visible: boolean): void {
    if (this.visGroup) this.visGroup.setOpacity(1)
    this.panel.getTransform().setLocalScale(vec3.one())
    this.panel.enabled = visible
  }
}
