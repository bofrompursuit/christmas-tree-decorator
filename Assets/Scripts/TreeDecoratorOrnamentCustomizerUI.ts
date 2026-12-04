// TreeDecoratorOrnamentCustomizerUI.ts — passive ornament customizer panel (color, stamp tabs,
// paged A–Z letter grid, emoji grid). Renders what is pushed; reports intent via events.
// UIKit 4.0.0 / InteractionKit 4.0.0 / LS 5.25.1.26112106. Composition via ./UIKitHelpers.

import Event, {PublicApi} from "InteractionKit.lspkg/Utils/Event"
import {
  COLORS,
  roleSize,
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
  FlexDirection,
  FlexAlign,
  FlexJustify,
  ElementContent,
  TextAlignment
} from "./UIKitHelpers"

const DIST = 45
const PANEL_W = 22
const PANEL_H = 34
const PAD_X = 1.0
const PAD_Y = 1.0
// 0.4 (not 0.5): 6 gaps x 0.5 + 29.6 cm of rows + 2 cm padding would be 34.6 cm > 34 cm.
const ROOT_GAP = 0.4
const INNER_W = PANEL_W - 2 * PAD_X // 20

const HEADER_H = 2.8
const PREVIEW_SIZE = 5.5
const COLOR_TILE = 4.0
const COLOR_GAP = 0.6
const TAB_W = 6.2
const TAB_H = 3.0
const BODY_H = 12.5
const CAPTION_H = 1.8

const LETTER_TILE = 3.9
const LETTER_GAP = 0.4
const CHEVRON = 3.2
const LETTERS_PER_PAGE = 9
const LETTER_PAGES = 3
const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

const EMOJI_W = 5.0
const EMOJI_H = 4.5
const EMOJI_GAP = 0.6
const EMOJIS: string[] = ["★", "❄", "♥", "✦", "☃", "♪"]

const COLOR_KEYS: string[] = ["red", "gold", "silver", "green"]
const COLOR_LABELS: Record<string, string> = {red: "Red", gold: "Gold", silver: "Silver", green: "Green"}
const TAB_KEYS: string[] = ["letter", "emoji", "none"]

interface TileRef {
  cell: SceneObject
  halo: SceneObject
  content: ElementContent
}

@component
export class TreeDecoratorOrnamentCustomizerUI extends BaseScriptComponent {
  // ─── Events (contract) ────────────────────────────────────────────────────
  private _onColorSelected = new Event<{color: string}>()
  public readonly onColorSelected: PublicApi<{color: string}> = this._onColorSelected.publicApi()
  private _onStampSelected = new Event<{kind: string; value: string}>()
  public readonly onStampSelected: PublicApi<{kind: string; value: string}> = this._onStampSelected.publicApi()
  private _onClose = new Event<void>()
  public readonly onClose: PublicApi<void> = this._onClose.publicApi()

  // ─── Built objects ────────────────────────────────────────────────────────
  private panel!: SceneObject
  private previewAnchor!: SceneObject
  private colorTiles: Record<string, TileRef> = {}
  private tabTiles: Record<string, TileRef> = {}
  private panes: Record<string, SceneObject> = {}
  private letterTiles: TileRef[] = []
  private emojiTiles: TileRef[] = []
  private pageLabel!: ElementContent

  // ─── Pushed / local view state ───────────────────────────────────────────
  private visible = false
  private visibilityExplicitlySet = false
  private layoutReady = false
  private selectedColor = "red"
  private stampTab = "letter"
  private letterPage = 0
  private selectedStampKind = "none"
  private selectedStampValue = ""

  onAwake(): void {
    const root = this.getSceneObject()
    this.panel = obj(root, "Panel")
    ensureCanvas(this.panel, new vec2(PANEL_W, PANEL_H))
    panelBacking(this.panel, PANEL_W, PANEL_H)
    const content = contentHost(this.panel)
    rootFlex(content, FlexDirection.Column, PANEL_W, PANEL_H, {
      padX: PAD_X,
      padY: PAD_Y,
      gap: ROOT_GAP,
      align: FlexAlign.Center
    })

    // Icons (onAwake only; text fallback on failure).
    const iconLetter = this.loadIcon("text_fields.png")
    const iconEmoji = this.loadIcon("mood.png")
    const iconNone = this.loadIcon("block.png")
    const iconLeft = this.loadIcon("chevron_left_wght700.png")
    const iconRight = this.loadIcon("chevron_right_wght700.png")

    // ─── Header row ─────────────────────────────────────────────────────────
    const header = flexRow(content, INNER_W, HEADER_H, {
      gap: 0.5,
      align: FlexAlign.Center,
      justify: FlexJustify.SpaceBetween,
      name: "HeaderRow"
    })
    addLabel(header, "Customize Ornament", "Headline2", INNER_W - HEADER_H - 0.5, HEADER_H, {
      distanceCm: DIST,
      align: TextAlignment.Left,
      color: COLORS.textWarm
    })
    addButton(header, "X", HEADER_H, HEADER_H, () => this._onClose.invoke(), {
      variant: {shape: "Rectangle", style: "Ghost"},
      role: "Button",
      distanceCm: DIST,
      name: "CloseButton"
    })

    // ─── Preview cell ───────────────────────────────────────────────────────
    const previewCell = flexCell(content, PREVIEW_SIZE, PREVIEW_SIZE, "PreviewCell")
    makeRect(previewCell, PREVIEW_SIZE, PREVIEW_SIZE, {cornerRadius: 1.0, color: COLORS.card})
    this.previewAnchor = obj(previewCell, "PreviewAnchor", new vec3(0, 0, 2.0))

    // ─── Color row ──────────────────────────────────────────────────────────
    const colorRow = flexRow(content, INNER_W, COLOR_TILE, {
      gap: COLOR_GAP,
      align: FlexAlign.Center,
      justify: FlexJustify.Center,
      name: "ColorRow"
    })
    const swatchColors: Record<string, vec4> = {
      red: COLORS.red,
      gold: COLORS.gold,
      silver: COLORS.silver,
      green: COLORS.green
    }
    for (const key of COLOR_KEYS) {
      const t = addTile(colorRow, COLOR_LABELS[key], COLOR_TILE, COLOR_TILE, () => this.handleColorTap(key), {
        variant: {shape: "Rectangle", style: "Ghost"},
        role: "Caption",
        distanceCm: DIST,
        name: `Color-${key}`
      })
      // Swatch between halo (z 0) and button (z +0.15).
      const swatch = obj(t.cell, "Swatch", new vec3(0, 0, 0.07))
      makeRect(swatch, COLOR_TILE - 0.6, COLOR_TILE - 0.6, {cornerRadius: 0.8, color: swatchColors[key]})
      this.colorTiles[key] = {cell: t.cell, halo: t.halo, content: t.content}
    }

    // ─── Tabs row ───────────────────────────────────────────────────────────
    const tabRow = flexRow(content, INNER_W, TAB_H, {
      gap: 0.5,
      align: FlexAlign.Center,
      justify: FlexJustify.Center,
      name: "TabRow"
    })
    const tabDefs: {key: string; label: string; icon: Texture | null}[] = [
      {key: "letter", label: "Letter", icon: iconLetter},
      {key: "emoji", label: "Emoji", icon: iconEmoji},
      {key: "none", label: "None", icon: iconNone}
    ]
    for (const def of tabDefs) {
      const t = addTile(tabRow, def.label, TAB_W, TAB_H, () => this.handleTabTap(def.key), {
        variant: {shape: "Capsule", style: "Secondary"},
        role: "Button",
        distanceCm: DIST,
        leadingIcon: def.icon ?? undefined,
        iconSizeCM: def.icon ? 1.6 : undefined,
        name: `Tab-${def.key}`
      })
      this.tabTiles[def.key] = {cell: t.cell, halo: t.halo, content: t.content}
    }

    // ─── Body (tab-exclusive panes share one cell) ───────────────────────────
    const body = flexCell(content, INNER_W, BODY_H, "Body")

    // Letter pane
    const letterPane = obj(body, "LetterPane")
    rootFlex(letterPane, FlexDirection.Row, INNER_W, BODY_H, {
      gap: 0.5,
      align: FlexAlign.Center,
      justify: FlexJustify.Center
    })
    addButton(letterPane, iconLeft ? "" : "<", CHEVRON, CHEVRON, () => this.handlePageStep(-1), {
      variant: {shape: "Round", style: "Ghost"},
      role: "Button",
      distanceCm: DIST,
      leadingIcon: iconLeft ?? undefined,
      iconSizeCM: iconLeft ? 1.8 : undefined,
      name: "PrevPage"
    })
    const gridW = 3 * LETTER_TILE + 2 * LETTER_GAP
    const grid = flexColumn(letterPane, gridW, gridW, {
      gap: LETTER_GAP,
      align: FlexAlign.Center,
      justify: FlexJustify.Center,
      name: "LetterGrid"
    })
    const letterRows: SceneObject[] = []
    for (let r = 0; r < 3; r++) {
      const row = flexRow(grid, gridW, LETTER_TILE, {
        gap: LETTER_GAP,
        align: FlexAlign.Center,
        justify: FlexJustify.Start,
        name: `LetterRow${r}`
      })
      letterRows.push(row)
      for (let c = 0; c < 3; c++) {
        const slot = r * 3 + c
        const t = addTile(row, ALPHABET.charAt(slot), LETTER_TILE, LETTER_TILE, () => this.handleLetterTap(slot), {
          variant: {shape: "Rectangle", style: "Secondary"},
          role: "Headline1",
          distanceCm: DIST,
          name: `Letter${slot}`
        })
        this.letterTiles.push({cell: t.cell, halo: t.halo, content: t.content})
      }
    }
    addButton(letterPane, iconRight ? "" : ">", CHEVRON, CHEVRON, () => this.handlePageStep(1), {
      variant: {shape: "Round", style: "Ghost"},
      role: "Button",
      distanceCm: DIST,
      leadingIcon: iconRight ?? undefined,
      iconSizeCM: iconRight ? 1.8 : undefined,
      name: "NextPage"
    })
    for (const row of letterRows) refreshFlex(row)
    refreshFlex(grid)
    refreshFlex(letterPane)
    this.panes["letter"] = letterPane

    // Emoji pane
    const emojiPane = obj(body, "EmojiPane")
    rootFlex(emojiPane, FlexDirection.Column, INNER_W, BODY_H, {
      gap: EMOJI_GAP,
      align: FlexAlign.Center,
      justify: FlexJustify.Center
    })
    const emojiRowW = 3 * EMOJI_W + 2 * EMOJI_GAP
    const emojiRows: SceneObject[] = []
    for (let r = 0; r < 2; r++) {
      const row = flexRow(emojiPane, emojiRowW, EMOJI_H, {
        gap: EMOJI_GAP,
        align: FlexAlign.Center,
        justify: FlexJustify.Center,
        name: `EmojiRow${r}`
      })
      emojiRows.push(row)
      for (let c = 0; c < 3; c++) {
        const idx = r * 3 + c
        const glyph = EMOJIS[idx]
        const t = addTile(row, glyph, EMOJI_W, EMOJI_H, () => this.handleEmojiTap(idx), {
          variant: {shape: "Rectangle", style: "Secondary"},
          role: "Headline1",
          distanceCm: DIST,
          name: `Emoji${idx}`
        })
        this.emojiTiles.push({cell: t.cell, halo: t.halo, content: t.content})
      }
    }
    for (const row of emojiRows) refreshFlex(row)
    refreshFlex(emojiPane)
    this.panes["emoji"] = emojiPane

    // None pane
    const nonePane = obj(body, "NonePane")
    rootFlex(nonePane, FlexDirection.Column, INNER_W, BODY_H, {
      align: FlexAlign.Center,
      justify: FlexJustify.Center
    })
    addLabel(nonePane, "No stamp", "Body", INNER_W, 3.0, {distanceCm: DIST, color: COLORS.text})
    refreshFlex(nonePane)
    this.panes["none"] = nonePane

    // ─── Page caption ───────────────────────────────────────────────────────
    this.pageLabel = addLabel(content, this.pageText(), "Caption", INNER_W, CAPTION_H, {
      distanceCm: DIST,
      color: COLORS.text
    })

    refreshFlex(header)
    refreshFlex(colorRow)
    refreshFlex(tabRow)
    refreshFlex(content)

    // Immediate, non-layout visuals (halos, tile texts).
    this.applyLetterTiles()
    this.applyHighlights()

    // One-shot initial state after FlexLayouts have initialized and laid out.
    const ev = this.createEvent("LateUpdateEvent")
    ev.bind(() => {
      this.removeEvent(ev)
      this.layoutReady = true
      this.applyPanes()
      if (!this.visibilityExplicitlySet) {
        this.visible = false
        this.panel.enabled = false
      }
    })

    print("[TreeDecoratorOrnamentCustomizerUI] built (text size " + roleSize("Caption", DIST).toFixed(0) + ")")
  }

  // ─── Public API (contract) ────────────────────────────────────────────────
  public show(): void {
    this.visibilityExplicitlySet = true
    this.visible = true
    this.panel.enabled = true
  }

  public hide(): void {
    this.visibilityExplicitlySet = true
    this.visible = false
    this.panel.enabled = false
  }

  public isVisible(): boolean {
    return this.visible
  }

  public getPreviewAnchor(): SceneObject {
    return this.previewAnchor
  }

  public setSelectedColor(color: string): void {
    if (COLOR_KEYS.indexOf(color) < 0) {
      print("[TreeDecoratorOrnamentCustomizerUI] setSelectedColor: unknown color '" + color + "'")
      return
    }
    this.selectedColor = color
    this.applyHighlights()
  }

  public setStampTab(tab: string): void {
    if (TAB_KEYS.indexOf(tab) < 0) {
      print("[TreeDecoratorOrnamentCustomizerUI] setStampTab: unknown tab '" + tab + "'")
      return
    }
    this.stampTab = tab
    this.applyHighlights()
    this.applyPanes()
    this.pageLabel.text = this.pageText()
  }

  public setSelectedStamp(kind: string, value: string): void {
    if (kind === "letter") {
      const idx = ALPHABET.indexOf(value)
      if (value.length !== 1 || idx < 0) {
        print("[TreeDecoratorOrnamentCustomizerUI] setSelectedStamp: unknown letter '" + value + "'")
        return
      }
      this.selectedStampKind = kind
      this.selectedStampValue = value
      this.setLetterPage(Math.floor(idx / LETTERS_PER_PAGE))
    } else if (kind === "emoji") {
      if (EMOJIS.indexOf(value) < 0) {
        print("[TreeDecoratorOrnamentCustomizerUI] setSelectedStamp: unknown emoji '" + value + "'")
        return
      }
      this.selectedStampKind = kind
      this.selectedStampValue = value
    } else if (kind === "none") {
      this.selectedStampKind = kind
      this.selectedStampValue = ""
    } else {
      print("[TreeDecoratorOrnamentCustomizerUI] setSelectedStamp: unknown kind '" + kind + "'")
      return
    }
    this.applyHighlights()
  }

  public setLetterPage(page: number): void {
    const p = Math.max(0, Math.min(LETTER_PAGES - 1, Math.floor(isNaN(page) ? 0 : page)))
    this.letterPage = p
    this.applyLetterTiles()
    this.applyHighlights()
    this.pageLabel.text = this.pageText()
  }

  public getLetterPage(): number {
    return this.letterPage
  }

  // ─── Local interaction handlers (view-only state + intent events) ───────────
  private handleColorTap(color: string): void {
    this.setSelectedColor(color)
    this._onColorSelected.invoke({color: color})
  }

  private handleTabTap(tab: string): void {
    this.setStampTab(tab)
    if (tab === "none") {
      this.setSelectedStamp("none", "")
      this._onStampSelected.invoke({kind: "none", value: ""})
    }
  }

  private handlePageStep(delta: number): void {
    this.setLetterPage(this.letterPage + delta)
  }

  private handleLetterTap(slot: number): void {
    const idx = this.letterPage * LETTERS_PER_PAGE + slot
    if (idx >= ALPHABET.length) return
    const letter = ALPHABET.charAt(idx)
    this.selectedStampKind = "letter"
    this.selectedStampValue = letter
    this.applyHighlights()
    this._onStampSelected.invoke({kind: "letter", value: letter})
  }

  private handleEmojiTap(idx: number): void {
    const glyph = EMOJIS[idx]
    this.selectedStampKind = "emoji"
    this.selectedStampValue = glyph
    this.applyHighlights()
    this._onStampSelected.invoke({kind: "emoji", value: glyph})
  }

  // ─── Rendering ────────────────────────────────────────────────────────────
  private pageText(): string {
    return this.stampTab === "letter" ? `Page ${this.letterPage + 1} / ${LETTER_PAGES}` : ""
  }

  private applyLetterTiles(): void {
    for (let i = 0; i < this.letterTiles.length; i++) {
      const idx = this.letterPage * LETTERS_PER_PAGE + i
      const tile = this.letterTiles[i]
      if (idx < ALPHABET.length) {
        tile.content.text = ALPHABET.charAt(idx)
        tile.cell.enabled = true
      } else {
        tile.cell.enabled = false
      }
    }
  }

  private applyHighlights(): void {
    for (const key of COLOR_KEYS) {
      const t = this.colorTiles[key]
      if (t) t.halo.enabled = key === this.selectedColor
    }
    for (const key of TAB_KEYS) {
      const t = this.tabTiles[key]
      if (t) t.halo.enabled = key === this.stampTab
    }
    for (let i = 0; i < this.letterTiles.length; i++) {
      const idx = this.letterPage * LETTERS_PER_PAGE + i
      const on =
        this.selectedStampKind === "letter" && idx < ALPHABET.length && ALPHABET.charAt(idx) === this.selectedStampValue
      this.letterTiles[i].halo.enabled = on
    }
    for (let i = 0; i < this.emojiTiles.length; i++) {
      this.emojiTiles[i].halo.enabled = this.selectedStampKind === "emoji" && EMOJIS[i] === this.selectedStampValue
    }
  }

  /** Pane toggling waits for the first-frame layout pass so every pane's FlexLayout initializes. */
  private applyPanes(): void {
    if (!this.layoutReady) return
    for (const key of TAB_KEYS) {
      const pane = this.panes[key]
      if (pane) pane.enabled = key === this.stampTab
    }
  }

  private loadIcon(file: string): Texture | null {
    try {
      // requireAsset needs literal paths so the asset is bundled
      switch (file) {
        case "text_fields.png": return requireAsset("../Icons/text_fields.png") as Texture
        case "mood.png": return requireAsset("../Icons/mood.png") as Texture
        case "block.png": return requireAsset("../Icons/block.png") as Texture
        case "chevron_left_wght700.png": return requireAsset("../Icons/chevron_left_wght700.png") as Texture
        case "chevron_right_wght700.png": return requireAsset("../Icons/chevron_right_wght700.png") as Texture
        default: return null
      }
    } catch (e) {
      print("[TreeDecoratorOrnamentCustomizerUI] icon '" + file + "' failed to load; text-only fallback: " + e)
      return null
    }
  }
}
