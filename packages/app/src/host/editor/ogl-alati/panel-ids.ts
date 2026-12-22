// ED-OGL-7: the panels that exist today, read by "Prilagodi panele". Right: the groups of the right panel (RightPanel tabs);
// left: the parts of the chapter list. ED-OGL-5 adds ids here when it adds panels; nothing else in the model needs to change.
import { LEFT_PARTS, RIGHT_GROUPS } from "../../../../../../src/components/editor/layout-prefs/preferences";
import type { PanelCatalog } from "./panel-layouts";

export const PANEL_CATALOG: PanelCatalog = { left: [...LEFT_PARTS], right: [...RIGHT_GROUPS] };
