import {scenariosIndex} from "Leaf.lspkg/Scenarios/decorator/ScenarioIndexDecorator"
import {ScenarioMetadata} from "Leaf.lspkg/Scenarios/scenario/ScenarioMetadata"
import {DC1TreePlacementScenario} from "./DC1TreePlacementScenario"
import {DC2OrnamentCustomizationScenario} from "./DC2OrnamentCustomizationScenario"
import {DC3VarietyAndReturnScenario} from "./DC3VarietyAndReturnScenario"
import {DC4FinaleScenario} from "./DC4FinaleScenario"
import {DC5PointAndHangScenario} from "./DC5PointAndHangScenario"

@component
export class LeafIndex extends BaseScriptComponent {
  @scenariosIndex
  static scenariosIndex: ScenarioMetadata[] = [
    {id: "dc1-tree-placement", typename: DC1TreePlacementScenario.getTypeName()},
    {id: "dc2-ornament-customization", typename: DC2OrnamentCustomizationScenario.getTypeName()},
    {id: "dc3-variety-and-return", typename: DC3VarietyAndReturnScenario.getTypeName()},
    {id: "dc4-finale", typename: DC4FinaleScenario.getTypeName()},
    {id: "dc5-point-and-hang", typename: DC5PointAndHangScenario.getTypeName()},
  ]
}
