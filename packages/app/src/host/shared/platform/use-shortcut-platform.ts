"use client";

import { useEffect, useState } from "react";

import { detectShortcutPlatform, type ShortcutPlatform } from "./shortcut-platform";

// Device classification is stable for the lifetime of a navigator; cache only after mounting.
let cachedNavigator: Navigator | undefined;
let cachedPlatform: ShortcutPlatform = "unknown";
function mountedPlatform(): ShortcutPlatform {
  if (cachedNavigator !== navigator) {
    cachedPlatform = detectShortcutPlatform(navigator);
    cachedNavigator = navigator;
  }
  return cachedPlatform;
}

/** The first render shows both variants. Only a mounted shortcut UI reads local device hints. */
export function useShortcutPlatform(): ShortcutPlatform {
  const [platform, setPlatform] = useState<ShortcutPlatform>("unknown");
  useEffect(() => setPlatform(mountedPlatform()), []);
  return platform;
}
