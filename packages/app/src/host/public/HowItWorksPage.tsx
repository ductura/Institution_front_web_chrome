"use client";

import HowItWorks from "@/components/how-it-works/HowItWorks";

// Figma 7. 12. (d05): the page stands alone, without the bar, so it brings its own main.
export default function HowItWorksPage() {
  return (
    <main id="sadrzaj" tabIndex={-1}>
      <HowItWorks />
    </main>
  );
}
