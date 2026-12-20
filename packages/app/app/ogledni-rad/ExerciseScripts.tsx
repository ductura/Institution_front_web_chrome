"use client";

import Script from "next/script";
import { useEffect, useState } from "react";
import { preload } from "react-dom";
import { readZip, writeZip } from "./exercise-archive.js";
import { downloadBlob } from "../../../../src/components/editor/EarlierDraft";
import { WORK_EXPERIENCE } from "../../../../src/components/editor/experience/work-experience";
import { pageLabel, isIntro } from "../../../../src/components/editor/pages/page-label";
import { numberingFor } from "./numbering";
import manuscript from "../../../../src/components/editor/layout-prefs/StudentManuscript.module.css";

// Use the same bounded archive reader and local download function as the app.
// The exercise modules are classic scripts and share one ordered scope.
const files = { readZip, writeZip, downloadBlob };
const experience = { ...WORK_EXPERIENCE, manuscript, numberingFor, pageLabel, isIntro };
declare global {
  interface Window { ducturaExerciseFiles?: typeof files; ducturaWorkExperience?: typeof experience }
}
const modules = [
  "vendor/icons.js", "profiles.js", "sample.js", "model.js", "office.js", "workspace.js", "faculties.js", "engine.js", "review.js", "tools.js", "app.js",
];

export function ExerciseScripts({ assets }: { assets: string }) {
  const [step, setStep] = useState(-1);
  const [error, setError] = useState(false);
  useEffect(() => {
    // Fetch in parallel. Only onReady below may advance execution in the shared scope.
    for (const file of modules) preload(`${assets}/${file}`, { as: "script" });
    window.ducturaExerciseFiles = files;
    window.ducturaWorkExperience = experience;
    setStep(0);
    return () => { delete window.ducturaExerciseFiles; delete window.ducturaWorkExperience; };
  }, [assets]);
  if (error) return <p role="alert">Ogledni rad nije se učitao. Osvježi stranicu.</p>;
  return <>
    {modules.slice(0, step + 1).map((file, i) => <Script key={file} src={`${assets}/${file}`}
      onReady={() => setStep((n) => Math.max(n, i + 1))} onError={() => setError(true)} />)}
  </>;
}
