// UIKitHelpers.ts — project-local UIKit composition helpers for the Tree Decorator UI.
//
// Authored for this project against the INSTALLED declarations: UIKit 4.0.0 /
// InteractionKit 4.0.0 / Lens Studio 5.25.1.26112106. (The checked-in skill snapshot was
// NOT copied: its header stamps "LS 5.25", not the exact active LS build.)
//
// Non-component module. Doctrine:
//   * Theme: System3 only. Button variants via setVariant({theme, shape, style}) BEFORE init.
//   * Layout: FlexLayout/FlexItem only. Every FlexLayout gets autoDiscoverItemsOnStart = false
//     BEFORE addItems (addItems throws pre-init otherwise); every child is registered via
//     parentFlex.addItems([item]).
//   * Depth: each screen root gets a Canvas (ensureCanvas) and each stacked coplanar layer
//     begins with ONE absolute +Z (contentHost / Z constants). Canvas sorts by Hierarchy.
//   * Additive display: no dark plates. Backings are luminous translucent tints; text is light.
//   * Panels are RoundedRectangle backings (fixed panels; follow is script-driven), not Frame.

import {FlexLayout} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexLayout"
import {FlexItem} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexItem"
import {FlexAlign, FlexAlignSelf, FlexDirection, FlexJustify} from "UIKit.lspkg/Scripts/Components/Layout2D/Flex/FlexTypes"
import {Button} from "UIKit.lspkg/Scripts/Components/Button/Button"
import {ElementContent, TextAlignment} from "UIKit.lspkg/Scripts/Components/Content/ElementContent"
import {addContentToElement} from "UIKit.lspkg/Scripts/Components/Content/ElementContentFactory"
import {RoundedRectangle, RoundedRectBlendMode} from "UIKit.lspkg/Scripts/Visuals/RoundedRectangle/RoundedRectangle"
import {CanvasController} from "UIKit.lspkg/Scripts/Utility/CanvasController"
import {VisibilityGroup} from "UIKit.lspkg/Scripts/Utility/VisibilityGroup"
import {createChildSceneObjectWithParentLayer} from "UIKit.lspkg/Scripts/Utility/SceneUtilities"

// ─── Theme ──────────────────────────────────────────────────────────────────
export const UI_THEME = "System3"
export interface ButtonVariant {
  shape?: string // Rectangle | Capsule | Round
  style?: string // Prism | PrismGhost | Primary | Secondary | Ghost
}

// Luminous festive palette (additive display: bright = visible, dark = transparent).
export const COLORS = {
  panel: new vec4(0.08, 0.26, 0.15, 0.88), // deep evergreen, near-opaque for contrast in bright rooms
  panelBorder: new vec4(1.0, 0.85, 0.45, 0.9), // warm gold rim
  card: new vec4(0.85, 0.95, 0.88, 0.18), // frosted light slot
  gold: new vec4(1.0, 0.78, 0.3, 1.0),
  goldGlow: new vec4(1.0, 0.72, 0.25, 0.6),
  highlight: new vec4(1.0, 0.9, 0.55, 0.95), // selection halo
  text: new vec4(1.0, 1.0, 1.0, 1.0), // pure white for maximum contrast
  textWarm: new vec4(1.0, 0.86, 0.55, 1.0), // warm gold text
  red: new vec4(0.95, 0.22, 0.25, 1.0),
  silver: new vec4(0.86, 0.88, 0.92, 1.0),
  green: new vec4(0.25, 0.85, 0.4, 1.0)
}

// ─── Z lifts (depth tie-breakers, cm) ───────────────────────────────────────
/** Content host in front of its backing plate. */
export const PANEL_CONTENT_Z_LIFT = 0.6
/** A Button sitting in front of a halo/card inside the same cell. */
export const BUTTON_Z_LIFT = 0.15
/** Raw Text directly on a surface. */
export const DYNAMIC_TEXT_Z_OFFSET = 0.15

// ─── Typography ─────────────────────────────────────────────────────────────
export type TextRole = "Title1" | "Title2" | "HeadlineXL" | "Headline1" | "Headline2" | "Subheadline" | "Button" | "Body" | "Caption"
export const TYPE_SCALE: Record<TextRole, number> = {
  Title1: 105,
  Title2: 93,
  HeadlineXL: 62,
  Headline1: 54,
  Headline2: 48,
  Subheadline: 41,
  Button: 39,
  Body: 39,
  Caption: 38
}
/** Font size for a role at a viewing distance (cm). Calibrated at 110 cm. Floors at 16 for legibility. */
export function roleSize(role: TextRole, distanceCm: number = 110): number {
  return Math.max(16, TYPE_SCALE[role] * (distanceCm / 110))
}

// ─── SceneObject helpers ───────────────────────────────────────────────────
export function obj(parent: SceneObject, name: string, position?: vec3): SceneObject {
  const so = createChildSceneObjectWithParentLayer(name, parent)
  if (position) so.getTransform().setLocalPosition(position)
  return so
}

/** Recursive name search (SceneObject has no findChild). */
export function findChildByName(root: SceneObject, name: string): SceneObject | null {
  const n = root.getChildrenCount()
  for (let i = 0; i < n; i++) {
    const c = root.getChild(i)
    if (c.name === name) return c
    const deep = findChildByName(c, name)
    if (deep) return deep
  }
  return null
}

/** Canvas on the screen root (World units, Hierarchy sorting). Call once in onAwake. */
export function ensureCanvas(root: SceneObject, size: vec2): CanvasController {
  const cc = new CanvasController(root)
  cc.ensure(size)
  return cc
}

/** Child host pushed +Z in front of the backing. Create it AFTER the backing. */
export function contentHost(parent: SceneObject, name: string = "Content"): SceneObject {
  return obj(parent, name, new vec3(0, 0, PANEL_CONTENT_Z_LIFT))
}

// ─── Surfaces ──────────────────────────────────────────────────────────────
export function makeRect(
  host: SceneObject,
  width: number,
  height: number,
  opts?: {cornerRadius?: number; color?: vec4; borderColor?: vec4; borderSize?: number}
): RoundedRectangle {
  const rr = host.createComponent(RoundedRectangle.getTypeName()) as RoundedRectangle
  rr.size = new vec2(width, height)
  rr.cornerRadius = opts?.cornerRadius ?? 1.2
  rr.gradient = false
  const fill = opts?.color ?? COLORS.panel
  rr.backgroundColor = fill
  // Default blend mode (Disabled) ignores alpha; translucent fills need Normal blending.
  if (fill.w < 1) rr.blendMode = RoundedRectBlendMode.Normal
  if (opts?.borderColor) {
    rr.border = true
    rr.borderSize = opts.borderSize ?? 0.15
    rr.borderColor = opts.borderColor
  } else {
    rr.border = false
  }
  return rr
}

/** Panel backing on its own child (z = 0) of the screen root. */
export function panelBacking(root: SceneObject, width: number, height: number, color?: vec4): RoundedRectangle {
  const so = obj(root, "Backing")
  return makeRect(so, width, height, {cornerRadius: 1.6, color: color ?? COLORS.panel, borderColor: COLORS.panelBorder})
}

// ─── Flex composition ──────────────────────────────────────────────────────
export interface FlexOpts {
  gap?: number
  padX?: number
  padY?: number
  justify?: FlexJustify
  align?: FlexAlign
  name?: string
}

/** Root flex column directly on a host (host IS the layout root, not an item). */
export function rootFlex(host: SceneObject, direction: FlexDirection, width: number, height: number, opts?: FlexOpts): FlexLayout {
  const flex = host.createComponent(FlexLayout.getTypeName()) as FlexLayout
  flex.autoDiscoverItemsOnStart = false
  configFlex(flex, direction, width, height, opts)
  return flex
}

function configFlex(flex: FlexLayout, direction: FlexDirection, width: number, height: number, opts?: FlexOpts): void {
  flex.direction = direction
  flex.width = width > 0 ? width : -1
  flex.height = height > 0 ? height : -1
  if (direction === FlexDirection.Row) flex.columnGap = opts?.gap ?? 0
  else flex.rowGap = opts?.gap ?? 0
  flex.paddingTop = opts?.padY ?? 0
  flex.paddingBottom = opts?.padY ?? 0
  flex.paddingLeft = opts?.padX ?? 0
  flex.paddingRight = opts?.padX ?? 0
  flex.justifyContent = opts?.justify ?? FlexJustify.Start
  flex.alignItems = opts?.align ?? FlexAlign.Stretch
}

function register(parent: SceneObject, item: FlexItem): void {
  const parentFlex = parent.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
  if (parentFlex) parentFlex.addItems([item])
}

/** Nested flex container that is itself an item of the parent's FlexLayout. */
export function makeFlex(parent: SceneObject, direction: FlexDirection, width: number, height: number, opts?: FlexOpts): SceneObject {
  const container = obj(parent, opts?.name ?? (direction === FlexDirection.Row ? "Row" : "Column"))
  const flex = container.createComponent(FlexLayout.getTypeName()) as FlexLayout
  flex.autoDiscoverItemsOnStart = false
  configFlex(flex, direction, width, height, opts)
  const item = container.createComponent(FlexItem.getTypeName()) as FlexItem
  if (width > 0) item.overrideWidth = width
  if (height > 0) item.overrideHeight = height
  item.flexShrink = 0
  register(parent, item)
  return container
}
export function flexRow(parent: SceneObject, width: number, height: number, opts?: FlexOpts): SceneObject {
  return makeFlex(parent, FlexDirection.Row, width, height, opts)
}
export function flexColumn(parent: SceneObject, width: number, height: number, opts?: FlexOpts): SceneObject {
  return makeFlex(parent, FlexDirection.Column, width, height, opts)
}

/**
 * Fixed-size laid-out cell (bare wrapper). grow/shrink pinned to 0 so the naked-item
 * fallback writes scale 1. Never put grow > 0 on a cell that holds text.
 */
export function flexCell(parent: SceneObject, w: number, h: number, name: string = "Cell"): SceneObject {
  const cell = obj(parent, name)
  const item = cell.createComponent(FlexItem.getTypeName()) as FlexItem
  item.overrideWidth = w
  item.overrideHeight = h
  item.flexGrow = 0
  item.flexShrink = 0
  register(parent, item)
  return cell
}

/** Call after all children are added to a layout root (and nested layouts). */
export function refreshFlex(host: SceneObject): void {
  const flex = host.getComponent(FlexLayout.getTypeName()) as FlexLayout | null
  if (flex) flex.refreshChildren()
}

// ─── Text ──────────────────────────────────────────────────────────────────
/**
 * Standalone ElementContent label as a laid-out item. The FlexItem lives on the SAME
 * SceneObject as the ElementContent (StandaloneContentHandler writes x/y only, never scale).
 * sizeOverride is required (non-zero) in standalone mode.
 */
export function addLabel(
  parent: SceneObject,
  value: string,
  role: TextRole,
  widthCM: number,
  heightCM: number,
  opts?: {distanceCm?: number; align?: TextAlignment; color?: vec4; leadingIcon?: Texture; iconSizeCM?: number}
): ElementContent {
  const host = obj(parent, "Label")
  const ec = addContentToElement(host, {
    text: value,
    textSize: roleSize(role, opts?.distanceCm ?? 110),
    sizeOverride: new vec2(widthCM, heightCM),
    textAlignment: opts?.align ?? TextAlignment.Center,
    leadingIcon: opts?.leadingIcon
  })
  if (opts?.iconSizeCM !== undefined) ec.leadingIconSize = opts.iconSizeCM
  ec.useTextColorOverride = true
  ec.textColorOverride = opts?.color ?? COLORS.text
  const item = host.createComponent(FlexItem.getTypeName()) as FlexItem
  item.overrideWidth = widthCM
  item.overrideHeight = heightCM
  item.flexShrink = 0
  register(parent, item)
  return ec
}

/**
 * Raw Component.Text (explicit color/font, live-updating values). Not a flex item unless
 * `asFlexItem` (default true) and the parent has a FlexLayout.
 */
export function dynamicText(
  parent: SceneObject,
  value: string,
  role: TextRole,
  widthCM: number,
  heightCM: number,
  opts?: {distanceCm?: number; color?: vec4; font?: Font; asFlexItem?: boolean}
): Text {
  const so = obj(parent, "DynamicText", new vec3(0, 0, DYNAMIC_TEXT_Z_OFFSET))
  const t = so.createComponent("Component.Text") as Text
  t.text = value
  t.depthTest = true
  t.size = roleSize(role, opts?.distanceCm ?? 110)
  if (opts?.font) t.font = opts.font
  t.horizontalAlignment = HorizontalAlignment.Center
  t.verticalAlignment = VerticalAlignment.Center
  t.horizontalOverflow = HorizontalOverflow.Overflow
  t.verticalOverflow = VerticalOverflow.Overflow
  t.textFill.color = opts?.color ?? COLORS.text
  t.layoutRect = Rect.create(-widthCM / 2, widthCM / 2, -heightCM / 2, heightCM / 2)
  if (opts?.asFlexItem !== false) {
    const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = widthCM
    item.overrideHeight = heightCM
    item.flexShrink = 0
    register(parent, item)
  }
  return t
}

// ─── Buttons ───────────────────────────────────────────────────────────────
export const BUTTON_COLLIDER_DEPTH_CM = 1.0

/**
 * Pin an Element's collider: colliderFitElement=false FIRST, then size/center. Pushed
 * fully behind the plate so nothing protrudes toward the user. hitW/hitH may exceed the
 * visible size (generous hit area).
 */
export function fitCollider(btn: Button, hitW: number, hitH: number, depthCM: number = BUTTON_COLLIDER_DEPTH_CM): void {
  btn.colliderFitElement = false
  btn.colliderSize = new vec3(hitW, hitH, depthCM)
  btn.colliderCenter = new vec3(0, 0, -depthCM / 2)
}

export interface ButtonOpts {
  variant?: ButtonVariant
  role?: TextRole
  distanceCm?: number
  leadingIcon?: Texture
  iconSizeCM?: number
  iconLayout?: string // "left" | "right" | "top" | "bottom"
  textColor?: vec4
  hitW?: number
  hitH?: number
  /** Register as a FlexItem of `parent` (default true). Set false when parent is a fixed cell. */
  asFlexItem?: boolean
  zLift?: number
  name?: string
}

/**
 * Button with a companion ElementContent label (sibling component on the Button object).
 * Order: setVariant -> size -> collider -> initialize() -> wire onTriggerUp right after.
 */
export function addButton(parent: SceneObject, label: string, w: number, h: number, onClick: () => void, opts?: ButtonOpts): {button: Button; content: ElementContent; sceneObject: SceneObject} {
  const so = obj(parent, opts?.name ?? `Btn-${label}`, opts?.zLift !== undefined ? new vec3(0, 0, opts.zLift) : undefined)
  const btn = so.createComponent(Button.getTypeName()) as Button
  btn.setVariant({theme: UI_THEME, shape: opts?.variant?.shape ?? "Rectangle", style: opts?.variant?.style ?? "Secondary"})
  btn.size = new vec3(w, h, 1)
  fitCollider(btn, opts?.hitW ?? w, opts?.hitH ?? h)
  btn.onInitialized.add(() => {
    btn.size = new vec3(w, h, 1)
    fitCollider(btn, opts?.hitW ?? w, opts?.hitH ?? h)
  })

  const content = addContentToElement(so, {
    text: label.length > 0 ? label : undefined,
    textSize: roleSize(opts?.role ?? "Button", opts?.distanceCm ?? 110),
    textAlignment: TextAlignment.Center,
    leadingIcon: opts?.leadingIcon,
    iconLayout: opts?.iconLayout
  })
  if (opts?.iconSizeCM !== undefined) content.leadingIconSize = opts.iconSizeCM
  if (opts?.textColor) {
    content.useTextColorOverride = true
    content.textColorOverride = opts.textColor
  }

  if (opts?.asFlexItem !== false) {
    const item = so.createComponent(FlexItem.getTypeName()) as FlexItem
    item.overrideWidth = w
    item.overrideHeight = h
    item.flexShrink = 0
    register(parent, item)
  }

  btn.initialize()
  btn.onTriggerUp.add(() => onClick())
  return {button: btn, content: content, sceneObject: so}
}

/**
 * Selectable tile: fixed cell holding a halo RoundedRectangle (z=0, disabled until selected)
 * and a Button in front (+BUTTON_Z_LIFT). Hover highlight is the Button's built-in state.
 */
export function addTile(
  parent: SceneObject,
  label: string,
  w: number,
  h: number,
  onClick: () => void,
  opts?: ButtonOpts
): {cell: SceneObject; halo: SceneObject; button: Button; content: ElementContent} {
  const cell = flexCell(parent, w, h, opts?.name ? `${opts.name}Cell` : `Tile-${label}`)
  const halo = obj(cell, "Halo")
  makeRect(halo, w + 0.6, h + 0.6, {cornerRadius: 1.0, color: COLORS.goldGlow, borderColor: COLORS.highlight, borderSize: 0.25})
  halo.enabled = false
  const b = addButton(cell, label, w, h, onClick, Object.assign({}, opts, {asFlexItem: false, zLift: BUTTON_Z_LIFT}))
  return {cell: cell, halo: halo, button: b.button, content: b.content}
}

// ─── Fades / tweens ────────────────────────────────────────────────────────
export function easeOutCubic(t: number): number {
  const u = 1 - Math.min(1, Math.max(0, t))
  return 1 - u * u * u
}

/**
 * Bounded tween driver: runs `step(eased01)` each frame for `durationS`, then `done()`.
 * Uses one UpdateEvent that is removed on completion. Returns a cancel function.
 */
export function runTween(script: BaseScriptComponent, durationS: number, step: (t: number) => void, done?: () => void): () => void {
  let elapsed = 0
  let finished = false
  const ev = script.createEvent("UpdateEvent")
  const finish = () => {
    if (finished) return
    finished = true
    script.removeEvent(ev)
  }
  ev.bind(() => {
    elapsed += getDeltaTime()
    const t = durationS <= 0 ? 1 : Math.min(1, elapsed / durationS)
    step(easeOutCubic(t))
    if (t >= 1) {
      finish()
      if (done) done()
    }
  })
  return finish
}

export {
  FlexAlign,
  FlexAlignSelf,
  FlexDirection,
  FlexJustify,
  FlexItem,
  FlexLayout,
  Button,
  ElementContent,
  TextAlignment,
  addContentToElement,
  RoundedRectangle,
  VisibilityGroup,
  CanvasController
}
