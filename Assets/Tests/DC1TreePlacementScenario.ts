import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {getMain, check, v, worldAabb, chooseSizeViaTile} from "./TreeTestHelpers"

const EXPECTED: {[k: string]: number} = {Tabletop: 50, S: 120, M: 165, L: 210}

@component
export class DC1TreePlacementScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(2000)
    const main = getMain()
    check(main.phase === "choosing", "initial phase choosing (got " + main.phase + ")")
    check(main.sizeSelectorVisible, "size selector visible at start")
    const floorY = main.treeController.floorY
    for (const size of ["Tabletop", "S", "M", "L"]) {
      await chooseSizeViaTile(main, size)
      const ts = main.getTreeState()
      const exp = EXPECTED[size]
      const box = worldAabb(main.treeController.getSceneObject())
      const measured = box ? box.max.y - ts.basePos.y : -1
      print("[TreeTest] DC1 " + size + ": phase=" + main.phase + " size=" + ts.size + " scale=" + ts.scale.toFixed(2) +
        " heightCm=" + ts.heightCm.toFixed(1) + " measuredTop-base=" + measured.toFixed(1) + " base=" + v(ts.basePos) +
        " star=" + v(ts.starWorldPos) + " lights=" + ts.fairyLightCount + " onTable=" + ts.onTable + " tableVisible=" + ts.tableVisible +
        " aabb=" + (box ? v(box.min) + "-" + v(box.max) : "none") + " floorY=" + floorY)
      check(ts.spawned && ts.size === size, size + ": tree spawned via tile pinch (size=" + ts.size + ")")
      check(main.phase === "decorating", size + ": phase decorating")
      check(Math.abs(ts.heightCm - exp) <= exp * 0.05, size + ": reported height " + ts.heightCm.toFixed(1) + " within 5% of " + exp)
      check(measured > 0 && Math.abs(measured - exp) <= exp * 0.2,
        size + ": measured visual height " + measured.toFixed(1) + " within 20% of " + exp)
      if (size === "Tabletop") {
        // virtual table removed: the Tabletop tree stands on the floor like S/M/L
        check(Math.abs(ts.basePos.y - -160) <= 1.5, size + ": base y " + ts.basePos.y.toFixed(1) + " ~ floor -160")
        check(!ts.onTable && !ts.tableVisible, size + ": on floor, no table")
      } else {
        check(Math.abs(ts.basePos.y - floorY) <= 1.5, size + ": base y " + ts.basePos.y.toFixed(1) + " ~ floorY " + floorY)
        check(!ts.onTable && !ts.tableVisible, size + ": on floor, table hidden")
      }
      check(ts.starWorldPos.y > ts.basePos.y + exp * 0.7, size + ": star y " + ts.starWorldPos.y.toFixed(1) + " near tree top")
      check(ts.fairyLightCount > 0, size + ": fairy lights " + ts.fairyLightCount)
      check(!main.sizeSelectorVisible, size + ": size selector hidden")
      await sleep(600)
      check(main.paletteVisible, size + ": palette visible")
    }
  }
}
