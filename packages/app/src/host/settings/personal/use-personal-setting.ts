"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";

import type { PersonalSetting, PersonalValue } from "@/client/personal-settings";
import { EMPTY_PERSONAL, personalStore, type PersonalProblem, type PersonalStore } from "./store";

const serverSnapshot = () => EMPTY_PERSONAL;

export type PersonalSettingView<V extends PersonalValue> = {
  /** What holds now: the server's value (or this browser's copy until it answers), else `fallback`. */
  readonly value: V;
  /** The whole row of the contract (source, bound), or null when neither the server nor the copy has it. */
  readonly setting: PersonalSetting | null;
  /** The value is on its way; the old one stays on screen until the server answers. */
  readonly saving: boolean;
  /** The last save of this key was not kept; the old value is back on screen. Null after a good save. */
  readonly problem: PersonalProblem | null;
  /** True when an institution locked the key: the person cannot change it. */
  readonly locked: boolean;
  readonly save: (value: V | null) => Promise<"saved" | PersonalProblem>;
};

function sameKind<V extends PersonalValue>(value: PersonalValue, fallback: V): value is V {
  return typeof value === typeof fallback;
}

/**
 * One personal setting by key. After sign-in the server's value wins; this browser's copy only
 * draws the first frame and holds when the network is down. A save shows the new value only once
 * the server kept it (B-6); a refusal or failure leaves the old one, with `problem` set.
 */
export function usePersonalSetting(key: string, fallback: boolean, store?: PersonalStore): PersonalSettingView<boolean>;
export function usePersonalSetting(key: string, fallback: number, store?: PersonalStore): PersonalSettingView<number>;
export function usePersonalSetting(key: string, fallback: string, store?: PersonalStore): PersonalSettingView<string>;
export function usePersonalSetting<V extends PersonalValue>(key: string, fallback: V, store: PersonalStore = personalStore()): PersonalSettingView<V> {
  // The server render has no browser copy: hydration starts empty and takes the copy right after.
  const state = useSyncExternalStore(store.subscribe, store.snapshot, serverSnapshot);
  useEffect(() => {
    void store.load();
  }, [store]);
  const setting = state.values.get(key) ?? null;
  const save = useCallback((value: V | null) => store.save(key, value), [store, key]);
  return {
    value: setting !== null && sameKind(setting.value, fallback) ? setting.value : fallback,
    setting,
    saving: state.pending.has(key),
    problem: state.problems.get(key) ?? null,
    locked: setting?.bound !== null && setting?.bound !== undefined && "locked" in setting.bound,
    save,
  };
}
