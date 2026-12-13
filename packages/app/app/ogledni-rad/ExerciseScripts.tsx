"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { readZip, writeZip } from "../../../lekta/src/repair/zip-codec";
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
    window.ducturaExerciseFiles = files;
    setStep(0);
    return () => { delete window.ducturaExerciseFiles; };
  }, []);
  if (error) return <p role="alert">Ogledni rad nije se učitao. Osvježi stranicu.</p>;
  return <>
    {modules.map((file) => <link key={file} rel="preload" as="script" href={`${assets}/${file}`} />)}
    {modules.slice(0, step + 1).map((file, i) => <Script key={file} src={`${assets}/${file}`}
      onReady={() => setStep((n) => Math.max(n, i + 1))} onError={() => setError(true)} />)}
  </>;
}
