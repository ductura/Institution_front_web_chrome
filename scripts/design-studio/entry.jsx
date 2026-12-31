import "./bridge.js";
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
createRoot(document.getElementById("root")).render(content);
