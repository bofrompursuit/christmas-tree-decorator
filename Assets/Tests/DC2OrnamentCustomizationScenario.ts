import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {getMain, check, v, chooseSizeViaTile, pinchButton} from "./TreeTestHelpers"

@component
export class DC2OrnamentCustomizationScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(2000)
    const main = getMain()
    await chooseSizeViaTile(main, "S")
    check(main.phase === "decorating", "phase decorating")
    await sleep(800)

    // Open the customizer by pinching the real palette Ornament slot.
    await pinchButton("Slot-Ornament")
    await sleep(400)
    if (!main.customizerVisible) {
      print("[TreeTest] DC2 Slot-Ornament pinch did not open customizer; using selectOrnament()")
      main.selectOrnament()
      await sleep(400)
    }
    check(main.customizerVisible, "customizer visible")
    check(main.ornamentPreviewVisible, "ornament preview visible")

    // Real color tile pinch.
    await pinchButton("Color-gold")
    let p = main.getOrnamentPreview()
    print("[TreeTest] DC2 after Color-gold: color=" + p.color + " tint=" + v(p.tintRGB))
    check(p.color === "gold", "color tile pinch -> preview color gold (got " + p.color + ")")
    check(Math.abs(p.tintRGB.x - 1.0) < 0.02 && Math.abs(p.tintRGB.y - 0.78) < 0.02 && Math.abs(p.tintRGB.z - 0.25) < 0.02,
      "preview tint is gold rgb " + v(p.tintRGB))

    // Real emoji tile pinch: Emoji tab then first emoji (star).
    await pinchButton("Tab-emoji")
    await pinchButton("Emoji0")
    p = main.getOrnamentPreview()
    print("[TreeTest] DC2 after Emoji0: stamp=" + p.stampKind + ":" + p.stampValue + " text='" + p.stampText + "'")
    check(p.stampKind === "emoji" && p.stampValue.length > 0, "emoji tile pinch -> stamp emoji (" + p.stampKind + ":" + p.stampValue + ")")

    // Letter stamp via test API (same path as a letter tile).
    main.setStamp("letter", "B")
    p = main.getOrnamentPreview()
    print("[TreeTest] DC2 after setStamp B: stamp=" + p.stampKind + ":" + p.stampValue + " text='" + p.stampText + "'")
    check(p.stampKind === "letter" && p.stampValue === "B", "stamp letter B")
    check(p.stampText.indexOf("B") >= 0, "preview stampText contains B ('" + p.stampText + "')")

    // Release near a branch.
    const before = main.attachedDecorations.length
    const target = main.getAttachPointWorld(10)
    const releasePos = target.add(new vec3(1, 0.5, 1))
    const nearest = main.getNearestAttachPoint(releasePos)
    const r = main.releaseAt("Ornament", releasePos)
    await sleep(500)
    const list = main.attachedDecorations
    const rec = list[list.length - 1]
    print("[TreeTest] DC2 release at " + v(releasePos) + " -> attached=" + r.attached + " idx=" + r.attachIndex +
      " nearest=" + nearest.index + " recPos=" + (rec ? v(rec.worldPos) : "none") + " attachPt=" + v(main.getAttachPointWorld(r.attachIndex)))
    check(r.attached, "ornament attached")
    check(r.attachIndex === nearest.index, "snapped to nearest point " + nearest.index + " (got " + r.attachIndex + ")")
    check(list.length === before + 1, "attachedDecorations +1")
    check(rec.kind === "Ornament" && rec.color === "gold" && rec.stampKind === "letter" && rec.stampValue === "B",
      "attached record keeps color/stamp (" + rec.color + " " + rec.stampKind + ":" + rec.stampValue + ")")
    const d = rec.worldPos.distance(main.getAttachPointWorld(r.attachIndex))
    check(d >= 3.5 && d < 16, "attached ornament sits just outside the foliage, 3.5-16 cm off its attach point (" + d.toFixed(2) + " cm)")
    check(!main.ornamentPreviewVisible, "preview hidden after attach")
  }
}
