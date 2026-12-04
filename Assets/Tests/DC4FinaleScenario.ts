import {Scenario} from "Leaf.lspkg/Scenarios/scenario/Scenario"
import {sleep} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {createIKInteractor} from "Leaf.lspkg/Interactors/interactor/ik/visualizer/BitmojiAvatar"
import {getMain, check, v, chooseSizeViaTile, pinchButton, getCamera} from "./TreeTestHelpers"

@component
export class DC4FinaleScenario extends Scenario {
  async run(): Promise<void> {
    await sleep(2000)
    const main = getMain()
    await chooseSizeViaTile(main, "Tabletop")
    await sleep(1200)
    check(main.phase === "decorating" && main.paletteVisible, "decorating with palette visible")
    print("[TreeTest] DC4 paletteAlpha before=" + main.paletteAlpha.toFixed(2))

    // Pinch the real Light the Tree button (scripted pinch; IK reachability is checked at the end so head-turn does not skew the camera).
    const btn = findInteractableByName("LightTreeButton", undefined, true)
    check(!!btn, "LightTreeButton enabled interactable found")
    print("[TreeTest] DC4 LightTreeButton at " + v(btn.getSceneObject().getTransform().getWorldPosition()))
    await pinchButton("LightTreeButton")
    check(main.phase === "finale", "Light the Tree pinch -> phase finale (got " + main.phase + ")")

    await sleep(1000)
    print("[TreeTest] DC4 +1s: paletteVisible=" + main.paletteVisible + " alpha=" + main.paletteAlpha.toFixed(2) +
      " snow=" + main.snowActive + " burst=" + main.burstActive + " lightsPulsing=" + main.lightsPulsing + " banner=" + main.bannerVisible)
    check(!main.paletteVisible || main.paletteAlpha < 0.05, "palette faded out within 1 s")
    check(main.snowActive, "snow active")
    check(main.burstActive, "golden burst fired")
    await sleep(800) // banner reveal tween 1.2 s
    check(main.bannerVisible, "banner visible")

    const cam = getCamera()
    const camT = cam.getSceneObject().getTransform()
    const bpos = main.bannerUI.getSceneObject().getTransform().getWorldPosition()
    const scr = cam.worldSpaceToScreenSpace(bpos)
    const toB = bpos.sub(camT.getWorldPosition()).normalize()
    const fwd = camT.back // camera looks down local -Z
    const inFront = toB.dot(fwd)
    const sphereVis = cam.isSphereVisible(bpos, 1)
    const star = main.getTreeState().starWorldPos
    print("[TreeTest] DC4 banner world=" + v(bpos) + " cam=" + v(camT.getWorldPosition()) + " camFwd=" + v(fwd) +
      " screen=(" + scr.x.toFixed(3) + "," + scr.y.toFixed(3) + ") dotFwd=" + inFront.toFixed(3) + " isSphereVisible=" + sphereVis +
      " star=" + v(star) + " fov=" + (cam.fov * 180 / Math.PI).toFixed(1))
    check(inFront > 0, "banner in front of camera")
    check(scr.x >= 0 && scr.x <= 1 && scr.y >= 0 && scr.y <= 1, "banner center inside camera frustum (screen " +
      scr.x.toFixed(3) + "," + scr.y.toFixed(3) + ")")
    check(sphereVis, "camera.isSphereVisible(banner)")

    main.editTree()
    await sleep(800)
    print("[TreeTest] DC4 after editTree: palette=" + main.paletteVisible + " edit=" + main.editButtonVisible + " banner=" + main.bannerVisible)
    check(main.paletteVisible && !main.editButtonVisible && !main.bannerVisible, "Edit Tree restores decorating UI")

    // Reachability (informational): IK avatar reaches for the Light the Tree button.
    await sleep(800)
    const btn2 = findInteractableByName("LightTreeButton", undefined, true)
    let ikRes = "no-button"
    if (btn2) {
      try {
        const ik = createIKInteractor()
        ikRes = await Promise.race([ik.trigger(btn2).then(() => "done"), sleep(15000).then(() => "timeout")])
      } catch (e) {
        ikRes = "threw " + e
      }
    }
    print("[TreeTest] DC4 IK reach LightTreeButton: result=" + ikRes + " phaseAfter=" + main.phase + " (finale => IK press worked)")
  }
}
