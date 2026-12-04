// TreeDecoratorSizeSelectorUI — passive tree-size picker (Tabletop / S / M / L).
// Renders what is pushed (visibility, highlighted tile) and reports intent (onSizeSelected).
// Holds no domain state beyond the visual halo highlight.

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {
  COLORS,
  FlexAlign,
  FlexDirection,
  FlexJustify,
  addLabel,
  addTile,
  contentHost,
  ensureCanvas,
  flexRow,
  obj,
  panelBacking,
  refreshFlex,
  rootFlex
} from "./UIKitHelpers"

const DIST = 60
const PANEL_W = 26
const PANEL_H = 30
const PAD_X = 1.2
const PAD_Y = 1.2
const GAP = 1
const TITLE_W = 23
const TITLE_H = 3
const TILE_W = 11
const TILE_H = 10.5
const ROW_W = TILE_W * 2 + GAP
const ICON_CM = 3.5

interface TileSpec {
  size: string
  label: string
  iconFile: string
}

const TILE_SPECS: TileSpec[] = [
  {size: "Tabletop", label: "Tabletop\n50 cm", iconFile: "table_restaurant"},
  {size: "S", label: "Small\n1.2 m", iconFile: "park"},
  {size: "M", label: "Medium\n1.65 m", iconFile: "park"},
  {size: "L", label: "Large\n2.1 m", iconFile: "park"}
]

@component
export class TreeDecoratorSizeSelectorUI extends BaseScriptComponent {
  private _onSizeSelected = new Event<{size: string}>()
  public readonly onSizeSelected: PublicApi<{size: string}> = this._onSizeSelected.publicApi()

  private panel!: SceneObject
  private halos: Map<string, SceneObject> = new Map<string, SceneObject>()
  private visible: boolean = true
  private visibilityExplicitlySet: boolean = false

  onAwake(): void {
    const root = this.getSceneObject()
    this.panel = obj(root, "Panel")
    ensureCanvas(this.panel, new vec2(PANEL_W, PANEL_H))
    panelBacking(this.panel, PANEL_W, PANEL_H)
    const content = contentHost(this.panel)
    rootFlex(content, FlexDirection.Column, PANEL_W, PANEL_H, {
      padX: PAD_X,
      padY: PAD_Y,
      gap: GAP,
      align: FlexAlign.Center,
      justify: FlexJustify.Center
    })

    addLabel(content, "Choose your tree size", "Headline1", TITLE_W, TITLE_H, {distanceCm: DIST, color: COLORS.text})

    // Icons loaded in onAwake only; failures fall back to text-only tiles.
    const icons: Map<string, Texture | undefined> = new Map<string, Texture | undefined>()
    const loadIcon = (file: string): Texture | undefined => {
      if (icons.has(file)) return icons.get(file)
      let tex: Texture | undefined = undefined
      try {
        if (file === "table_restaurant") tex = requireAsset("../Icons/table_restaurant.png") as Texture
        else if (file === "park") tex = requireAsset("../Icons/park.png") as Texture
      } catch (e) {
        print("[TreeDecoratorSizeSelectorUI] icon load failed (" + file + "): " + e + " — text-only fallback")
        tex = undefined
      }
      icons.set(file, tex)
      return tex
    }

    const rows: SceneObject[] = []
    for (let r = 0; r < 2; r++) {
      const row = flexRow(content, ROW_W, TILE_H, {
        gap: GAP,
        justify: FlexJustify.Center,
        align: FlexAlign.Center,
        name: "TileRow" + r
      })
      rows.push(row)
      for (let c = 0; c < 2; c++) {
        const spec = TILE_SPECS[r * 2 + c]
        const size = spec.size
        const tile = addTile(row, spec.label, TILE_W, TILE_H, () => this.handleTap(size), {
          variant: {shape: "Rectangle", style: "Secondary"},
          role: "Headline2",
          distanceCm: DIST,
          leadingIcon: loadIcon(spec.iconFile),
          iconSizeCM: ICON_CM,
          iconLayout: "top",
          textColor: COLORS.text,
          name: "Tile" + size
        })
        this.halos.set(size, tile.halo)
      }
    }

    for (const row of rows) refreshFlex(row)
    refreshFlex(content)

    // One-shot initial state after FlexLayouts have initialized and laid out.
    const ev = this.createEvent("LateUpdateEvent")
    ev.bind(() => {
      this.removeEvent(ev)
      if (!this.visibilityExplicitlySet) this.applyVisible(true) // initial state: VISIBLE
    })

    print("[TreeDecoratorSizeSelectorUI] built")
  }

  public show(): void {
    this.visibilityExplicitlySet = true
    this.applyVisible(true)
  }

  public hide(): void {
    this.visibilityExplicitlySet = true
    this.applyVisible(false)
  }

  public isVisible(): boolean {
    return this.visible
  }

  public setHighlighted(size: string | null): void {
    if (size !== null && !this.halos.has(size)) {
      print("[TreeDecoratorSizeSelectorUI] setHighlighted: unknown size '" + size + "'")
      return
    }
    this.halos.forEach((halo: SceneObject, key: string) => {
      halo.enabled = size !== null && key === size
    })
  }

  private handleTap(size: string): void {
    this.setHighlighted(size)
    this._onSizeSelected.invoke({size: size})
  }

  private applyVisible(v: boolean): void {
    this.visible = v
    if (this.panel) this.panel.enabled = v
  }
}
