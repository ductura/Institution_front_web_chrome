"use client";

import { useEffect, useState } from "react";

import type { ToolKey } from "../rules/profiles.ts";
import { addonOn, readAddonChoices, watchAddonChoices, type AddonChoices } from "./editor-addons";

/** The student's add-on choices for this work, following changes made in the "Dodaci editora" dialog. */
export function useEditorAddons(work: string, tools: readonly ToolKey[]) {
  const [choices, setChoices] = useState<AddonChoices>(() => readAddonChoices(work));
  useEffect(() => {
    setChoices(readAddonChoices(work));
    return watchAddonChoices(work, setChoices);
  }, [work]);
  return { choices, formulaOn: addonOn("formula", tools, choices), codeOn: addonOn("code", tools, choices) };
}
