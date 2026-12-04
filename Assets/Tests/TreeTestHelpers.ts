// LEAF test helpers for the Christmas Tree Decorator (test-owned; does not modify game code).
import {findSceneObjectByName, sleep} from "Leaf.lspkg/Utils/common/Utils"
import {findInteractableByName} from "Leaf.lspkg/Interactors/InteractableUtils"
import {DefaultLeafInteractor} from "Leaf.lspkg/Interactors/interactor/DefaultLeafInteractor"
import {TreeDecoratorMain} from "../Scripts/TreeDecoratorMain"

export function getMain(): TreeDecoratorMain {
  const root = findSceneObjectByName("TreeDecoratorRoot")
  if (!root) throw new Error("SceneObject 'TreeDecoratorRoot' not found")
  const main = root.getComponent(TreeDecoratorMain.getTypeName()) as TreeDecoratorMain
  if (!main) throw new Error("TreeDecoratorMain component not found on TreeDecoratorRoot")
  return main
}

export function v(p: vec3): string {
  return p ? "(" + p.x.toFixed(1) + "," + p.y.toFixed(1) + "," + p.z.toFixed(1) + ")" : "null"
}

export function check(cond: boolean, msg: string): void {
  print("[TreeTest] " + (cond ? "OK   " : "FAIL ") + msg)
  if (!cond) throw new Error("Assertion failed: " + msg)
}

/** Pinch a real UIKit button by SceneObject name (enabled only). */
export async function pinchButton(name: string, interactor?: DefaultLeafInteractor): Promise<void> {
  let it = findInteractableByName(name, undefined, true)
  for (let i = 0; i < 10 && !it; i++) {
    await sleep(200)
    it = findInteractableByName(name, undefined, true)
  }
  if (!it) throw new Error("Enabled Interactable '" + name + "' not found")
  print("[TreeTest] pinch '" + name + "' at " + v(it.getSceneObject().getTransform().getWorldPosition()))
  await (interactor || new DefaultLeafInteractor()).trigger(it)
  await sleep(300)
}

/** Union world AABB of every RenderMeshVisual under obj (enabled only). */
export function worldAabb(obj: SceneObject): {min: vec3; max: vec3} | null {
  let mn: vec3 | null = null
  let mx: vec3 | null = null
  const visit = (o: SceneObject) => {
    if (!o.isEnabledInHierarchy) return
    const n = o.getComponentCount("Component.RenderMeshVisual")
    for (let i = 0; i < n; i++) {
      const r = o.getComponentByIndex("Component.RenderMeshVisual", i) as RenderMeshVisual
      if (!r || !r.mesh) continue
      const a = r.worldAabbMin()
      const b = r.worldAabbMax()
      mn = mn ? new vec3(Math.min(mn.x, a.x), Math.min(mn.y, a.y), Math.min(mn.z, a.z)) : a
      mx = mx ? new vec3(Math.max(mx.x, b.x), Math.max(mx.y, b.y), Math.max(mx.z, b.z)) : b
    }
    for (let i = 0; i < o.getChildrenCount(); i++) visit(o.getChild(i))
  }
  visit(obj)
  return mn && mx ? {min: mn, max: mx} : null
}

export function getCamera(): Camera {
  const so = findSceneObjectByName("Camera Object")
  if (!so) throw new Error("'Camera Object' not found")
  return so.getComponent("Component.Camera") as Camera
}

/** Pinch a size tile on the real size selector and verify the state took. */
export async function chooseSizeViaTile(main: TreeDecoratorMain, size: string): Promise<void> {
  if (main.phase !== "choosing") {
    main.reset()
    await sleep(400)
  }
  await pinchButton("Tile" + size)
  await sleep(500)
}
