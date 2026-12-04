import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {getMain, check, v, chooseSizeViaTile} from "./TreeTestHelpers"

@component
export class DC3VarietyAndReturnScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(2000)
    const main = getMain()
    await chooseSizeViaTile(main, "S")
    check(main.phase === "decorating", "phase decorating")
    await sleep(1000)

    // Palette slots must be distinct world points.
    const kinds = ["Ornament", "CandyCane", "WhiteDove", "Poinsettia", "Pinecone", "Tinsel"]
    const slots = kinds.map((k) => main.getSlotWorldPosition(k))
    print("[TreeTest] DC3 slots " + kinds.map((k, i) => k + "=" + v(slots[i])).join(" "))
    let minD = 1e9
    for (let i = 0; i < slots.length; i++)
      for (let j = i + 1; j < slots.length; j++) minD = Math.min(minD, slots[i].distance(slots[j]))
    check(minD > 2, "palette slots distinct (min pairwise distance " + minD.toFixed(2) + " cm)")
    for (const k of ["CandyCane", "WhiteDove", "Poinsettia", "Pinecone"]) {
      const ip = main.decorationController.getItemWorldPosition(k)
      const sp = main.getSlotWorldPosition(k)
      print("[TreeTest] DC3 item " + k + " at " + v(ip) + " slot " + v(sp) + " d=" + ip.distance(sp).toFixed(2))
      check(main.decorationController.hasSlotItem(k) && ip.distance(sp) < 3, k + " item sits at its slot")
    }

    const before = main.attachedDecorations.length
    const picks: [string, number][] = [["CandyCane", 4], ["WhiteDove", 14], ["Poinsettia", 24]]
    for (const [kind, idx] of picks) {
      const pt = main.getAttachPointWorld(idx)
      const releasePos = pt.add(new vec3(1, 0.5, 1))
      const nearest = main.getNearestAttachPoint(releasePos)
      const r = main.releaseAt(kind, releasePos)
      await sleep(400)
      const list = main.attachedDecorations
      const rec = list[list.length - 1]
      const d = rec ? rec.worldPos.distance(main.getAttachPointWorld(r.attachIndex)) : -1
      print("[TreeTest] DC3 " + kind + " release " + v(releasePos) + " -> attached=" + r.attached + " idx=" + r.attachIndex +
        " nearest=" + nearest.index + " recPos=" + (rec ? v(rec.worldPos) : "none") + " d=" + d.toFixed(2))
      check(r.attached, kind + " attached")
      check(r.attachIndex === nearest.index, kind + " snapped to nearest point " + nearest.index + " (got " + r.attachIndex + ")")
      check(rec && rec.kind === kind, kind + " recorded")
      check(d >= 3.5 && d < 16, kind + " sits just outside the foliage, 3.5-16 cm off its attach point (" + d.toFixed(2) + ")")
    }
    check(main.attachedDecorations.length === before + 3, "attachedDecorations +3")
    const pos = main.attachedDecorations.slice(-3).map((r) => r.worldPos)
    check(pos[0].distance(pos[1]) > 1 && pos[1].distance(pos[2]) > 1 && pos[0].distance(pos[2]) > 1, "three decorations at distinct points")

    // Mid-air release -> smooth return.
    const base = main.getTreeState().basePos
    const air = base.add(new vec3(70, 60, 30))
    const nearAir = main.getNearestAttachPoint(air)
    const returnsBefore = main.returnsCompleted
    const countBefore = main.attachedDecorations.length
    const r = main.releaseAt("Pinecone", air)
    print("[TreeTest] DC3 Pinecone mid-air " + v(air) + " (nearest pt d=" + nearAir.distance.toFixed(1) + ") -> " + JSON.stringify(r))
    check(!r.attached, "mid-air Pinecone not attached")
    check(r.returning && main.isReturning("Pinecone"), "Pinecone returning")
    await sleep(150)
    const mid = main.decorationController.getItemWorldPosition("Pinecone")
    const slot0 = main.getSlotWorldPosition("Pinecone")
    print("[TreeTest] DC3 mid-return pos " + v(mid) + " (from " + v(air) + " to slot " + v(slot0) + ")")
    check(mid.distance(air) > 0.5 && mid.distance(slot0) > 0.5, "Pinecone in transit (interpolating, not teleported)")
    await sleep(1200)
    const ip = main.decorationController.getItemWorldPosition("Pinecone")
    const sp = main.getSlotWorldPosition("Pinecone")
    print("[TreeTest] DC3 after return: returning=" + main.isReturning("Pinecone") + " item=" + v(ip) + " slot=" + v(sp) +
      " d=" + ip.distance(sp).toFixed(2) + " returnsCompleted " + returnsBefore + "->" + main.returnsCompleted)
    check(!main.isReturning("Pinecone"), "Pinecone return finished")
    check(ip.distance(sp) < 2, "Pinecone back at slot (" + ip.distance(sp).toFixed(2) + " cm)")
    check(main.returnsCompleted === returnsBefore + 1, "returnsCompleted +1")
    check(main.attachedDecorations.length === countBefore, "Pinecone not in attachedDecorations")
  }
}
