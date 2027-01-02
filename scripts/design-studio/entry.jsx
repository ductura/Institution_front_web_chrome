import { createElement } from "react";
import { screen, state, params } from "./preview.js";
import { createRoot } from "react-dom/client";
import "@ductura/ui/fonts.css";
import "@ductura/ui/tokens.css";
import "@ductura/ui/reading-font.css";
import "../src/host/settings/display/appearance-settings.css";
import { AppearanceProvider } from "../src/host/settings/display/Appearance";
import Layout from "../app/(host)/layout";
import Ulaz from "../src/host/ulaz/Ulaz";
import registry from "./registry.js";

// Studio-only landing screen. Avoid mounting the real external sign-in redirect.
function studomatPreview(h) {
  const linkStyle = {display:"inline-flex", alignItems:"center", justifyContent:"center", minHeight:44,
    padding:"0 16px", borderRadius:12, fontWeight:600, textDecoration:"none"};
  return h("main", {id:"sadrzaj", style:{maxWidth:540, margin:"0 auto", padding:"clamp(36px,12vh,112px) 24px"}},
    h("p", {style:{fontSize:14,opacity:.8}}, "Ductura · Ogledni prikaz"),
    h("h1", {style:{fontSize:"clamp(26px,5vw,36px)", lineHeight:1.15, margin:"12px 0"}}, "Ulaz iz Studomata"),
    h("p", {style:{lineHeight:1.55, marginBottom:24}},
      "U aplikaciji bi vas Studomat preusmjerio na prijavu. Ovdje možete pregledati stranicu za prijavu bez povezivanja računa."),
    h("nav", {"aria-label":"Odredište pregleda", style:{display:"flex", gap:8,flexWrap:"wrap"}},
      h("a", {href:"/aplikacija/prijava", style:{...linkStyle,color:"#fff",background:"#1559b4"}}, "Pregledaj prijavu"),
      h("a", {href:"/aplikacija/naslovnica", style:{...linkStyle,color:"inherit",textDecoration:"underline",textUnderlineOffset:4}}, "Na početnu")));
}

const page = await registry.get(screen)();
const Page = screen === "/dodatak-word" ? page.OknoWord : page.default;
const props = {
  params: Promise.resolve(params),
  searchParams: Promise.resolve(Object.fromEntries(new URLSearchParams(location.search))),
};
let content = Page.constructor.name === "AsyncFunction" ? await Page(props) : <Page {...props} />;
if (screen !== "/ogledni-rad" && screen !== "/dodatak-word") {
  const shell = <Layout>{content}</Layout>;
  content = <AppearanceProvider>{state === "stopped" ? <Ulaz>{shell}</Ulaz> : shell}</AppearanceProvider>;
}
const previewEntry = screen === "/ulaz/studomat" && state === "full";
createRoot(document.getElementById("root")).render(previewEntry ? studomatPreview(createElement) : content);
