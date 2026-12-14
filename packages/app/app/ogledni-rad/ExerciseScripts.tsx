"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { preload } from "react-dom";
import { readZip, writeZip } from "./exercise-archive.js";
import { downloadBlob } from "../../../../src/components/editor/EarlierDraft";

// Use the same bounded archive reader and local download function as the app.
// The exercise modules are classic scripts and share one ordered scope.
const files = { readZip, writeZip, downloadBlob };
declare global {
  interface Window { ducturaExerciseFiles?: typeof files }
}
const modules = [
  "vendor/icons.js", "profiles.js", "sample.js", "ornament.js", "model.js", "office.js", "workspace.js", "faculties.js", "engine.js", "review.js", "tools.js", "app.js",
];

export function ExerciseScripts({ assets }: { assets: string }) {
  const [step, setStep] = useState(-1);
  const [error, setError] = useState(false);
  useEffect(() => {
    // Fetch in parallel. Only onReady below may advance execution in the shared scope.
    for (const file of modules) preload(`${assets}/${file}`, { as: "script" });
    window.ducturaExerciseFiles = files;
    setStep(0);
    return () => { delete window.ducturaExerciseFiles; };
  }, [assets]);
  if (error) return <p role="alert">Ogledni rad nije se učitao. Osvježi stranicu.</p>;
  return <>
    {modules.slice(0, step + 1).map((file, i) => <Script key={file} src={`${assets}/${file}`}
      onReady={() => setStep((n) => Math.max(n, i + 1))} onError={() => setError(true)} />)}
  </>;
}
