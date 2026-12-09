import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";

import { Timeline } from "./Timeline";
import { PAUSE_ABOVE_MS, realTimeStep, stepDelayMs, TIMELINE_SPEEDS, usableTimes } from "./playback";

const onChange = () => undefined;

it("offers a labelled native slider with a position a screen reader can announce", () => {
  const html = renderToStaticMarkup(<Timeline total={4} value={2} onChange={onChange} />);
  expect(html).toContain('type="range"');
  expect(html).toContain('aria-label="Korak nastanka"');
  expect(html).toContain('aria-valuetext="Korak 2 od 4"');
  expect(html).toContain('min="0" max="4"');
});

it("describes an empty recording and clamps a selection from a longer recording", () => {
  const empty = renderToStaticMarkup(<Timeline total={0} value={0} onChange={onChange} />);
  expect(empty).toContain("Nema koraka za reprodukciju.");
  expect(empty).not.toContain('type="range"');
  const shorter = renderToStaticMarkup(<Timeline total={1} value={4} onChange={onChange} />);
  expect(shorter).toContain('aria-valuetext="Korak 1 od 1"');
});

it("offers 1×, 5×, 10× and 20× and plays change by change at 900 / speed", () => {
  const html = renderToStaticMarkup(<Timeline total={4} value={2} onChange={onChange} />);
  for (const label of ["1×", "5×", "10×", "20×"]) expect(html).toContain(`>${label}<`);
  expect(html).not.toContain(">2×<");
  expect(html).not.toContain(">4×<");
  expect(TIMELINE_SPEEDS.map(stepDelayMs)).toEqual([900, 180, 90, 45]);
});

it("offers real time only when the record carries one time per change", () => {
  expect(renderToStaticMarkup(<Timeline total={3} value={0} onChange={onChange} />)).not.toContain("Stvarno vrijeme");
  expect(renderToStaticMarkup(<Timeline total={3} value={0} onChange={onChange} times={[0, 1000]} />)).not.toContain("Stvarno vrijeme");
  expect(renderToStaticMarkup(<Timeline total={3} value={0} onChange={onChange} times={[0, 2000, 1000]} />)).not.toContain("Stvarno vrijeme");
  const html = renderToStaticMarkup(<Timeline total={3} value={0} onChange={onChange} times={[0, 1000, 2000]} />);
  expect(html).toContain("Stvarno vrijeme");
  expect(html).toContain("Promjena po promjena");
});

it("divides the recorded gap by the speed and shortens a pause over 5 s to 1 s", () => {
  const times = [0, 2000, 4000, 4000 + 3 * 60000];
  expect(usableTimes(times, 4)).toBe(times);
  expect(realTimeStep(times, 1, 1)).toEqual({ delay: 2000, pauseMinutes: null });
  expect(realTimeStep(times, 1, 10)).toEqual({ delay: 200, pauseMinutes: null });
  expect(realTimeStep(times, 3, 1)).toEqual({ delay: 1000, pauseMinutes: 3 });
  expect(realTimeStep(times, 3, 20)).toEqual({ delay: 50, pauseMinutes: 3 });
  expect(realTimeStep([0, PAUSE_ABOVE_MS], 1, 1).pauseMinutes).toBeNull();
});
