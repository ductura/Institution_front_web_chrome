import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { FallbackPanel, PlacesView } from "./PreSubmitPanel";
import { preSubmitMessages as text } from "./messages.hr";

describe("N-07 open places view", () => {
  it("draws the list, the honest none, loading and unavailable apart", () => {
    expect(renderToStaticMarkup(<PlacesView places={{ kind: "places", rows: ["1. Uvod, odlomak 2"] }} />)).toContain("<li>1. Uvod, odlomak 2</li>");
    const none = renderToStaticMarkup(<PlacesView places={{ kind: "none" }} />);
    expect(none).toContain(text.placesNone);
    expect(none).not.toContain(text.placesUnavailable);
    expect(renderToStaticMarkup(<PlacesView places={{ kind: "loading" }} />)).toContain(text.placesLoading);
    expect(renderToStaticMarkup(<PlacesView places={{ kind: "unavailable" }} />)).toContain(text.placesUnavailable);
  });
});

describe("N-07 fallback procedure", () => {
  it("keeps the panel neutral when the fallback state is unavailable", () => {
    const html = renderToStaticMarkup(<FallbackPanel fallback={{ kind: "unavailable" }} />);
    expect(html).not.toContain(text.fallbackTitle);
    expect(html).toContain('<h2 id="po-h">Zamjenski postupak</h2>');
    expect(html).toContain(text.fallbackUnavailable);
  });

  it("keeps the unfinished submission and its request time when supplied", () => {
    const html = renderToStaticMarkup(<FallbackPanel fallback={{ kind: "unfinished", requestedAt: "2026-11-02T08:50:00.000Z" }} />);
    expect(html).toContain(text.fallbackTitle);
    expect(html).toContain(text.fallbackBody("02.11.2026. u 09:50"));
    expect(html).not.toContain(text.fallbackUnavailable);
  });
});
