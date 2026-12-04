import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {getMain, check, v, chooseSizeViaTile} from "./TreeTestHelpers"

// Far-pinch / mouse drag: the item is released at palette depth while pointing at a branch.
// It must hang on the tree and stay there.
@component
export class DC5PointAndHangScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(2000)
    const main = getMain()
    await chooseSizeViaTile(main, "S")
    check(main.phase === "decorating", "phase decorating")
    await sleep(1000)

    const cam = findCameraPos()
    const before = main.attachedDecorations.length
    const picks: [string, number][] = [["Ornament", 6], ["CandyCane", 12], ["WhiteDove", 18], ["Tinsel", 27]]
    for (const [kind, idx] of picks) {
      const target = main.getAttachPointWorld(idx)
      const dir = target.sub(cam).normalize()
      // release ~65 cm from the eye (palette depth), aimed 4 cm off the branch
      const release = cam.add(dir.uniformScale(65)).add(new vec3(1.5, 1.5, 0))
      const r = main.releaseAt(kind, release)
      print("[TreeTest] DC5 " + kind + " release " + v(release) + " -> attached=" + r.attached + " idx=" + r.attachIndex)
      check(r.attached, kind + " hangs on the tree when released pointing at it")
      await sleep(300)
    }
    check(main.attachedDecorations.length === before + picks.length, "4 decorations attached (multiple decor)")

    const tc: any = main.treeController
    const objs: SceneObject[] = (tc.attached || []).slice()
    const p0 = objs.map((o) => o.getTransform().getWorldPosition())
    await sleep(2000)
    let stayed = objs.length >= picks.length
    for (let i = 0; i < objs.length; i++) {
      const moved = objs[i].getTransform().getWorldPosition().distance(p0[i])
      if (isNull(objs[i]) || !objs[i].isEnabledInHierarchy || moved > 0.5) stayed = false
    }
    check(stayed, "all hung decorations still on the tree after 2 s (" + objs.length + " objects)")
  }
}

function findCameraPos(): vec3 {
  const walk = (so: SceneObject): vec3 | null => {
    if (so.getComponent("Component.Camera")) return so.getTransform().getWorldPosition()
    for (let i = 0; i < so.getChildrenCount(); i++) {
      const r = walk(so.getChild(i))
      if (r) return r
    }
    return null
  }
  for (let i = 0; i < global.scene.getRootObjectsCount(); i++) {
    const r = walk(global.scene.getRootObject(i))
    if (r) return r
  }
  return vec3.zero()
}
