"use client";

import { useEffect, useState } from "react";

import { detectShortcutPlatform, type ShortcutPlatform } from "./shortcut-platform";

/** The first render shows both variants. Only a mounted shortcut UI reads local device hints. */
export function useShortcutPlatform(): ShortcutPlatform {
  const [platform, setPlatform] = useState<ShortcutPlatform>("unknown");
  useEffect(() => setPlatform(detectShortcutPlatform(navigator)), []);
  return platform;
}
