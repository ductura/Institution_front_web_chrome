import type { onboardingHr } from "./messages.hr";

export const onboardingEn = {
  help: "Help",
  title: "Getting started",
  duration: "About 2 minutes",
  progress: "Step {step} of {total}",
  previous: "Back",
  next: "Next",
  skip: "Skip guide",
  finish: "Finish guide",
  notice: "The first steps are in the View menu, if you want to look at them.",
  show: "Show guide",
  steps: [
    ["Citations with @", "Type @ and the start of an author's surname. Ductura offers sources from your literature, and Enter inserts the citation."],
    ["Commands with /", "Type / for a table, image, footnote, phrase or a To check mark in a place you will come back to."],
    ["Help in the text", "In the View menu you choose how much Ductura helps in the text, a dark or white sheet, and the citation style."],
  ],
} satisfies typeof onboardingHr;
