import hljs from "highlight.js/lib/core";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import matlab from "highlight.js/lib/languages/matlab";
import python from "highlight.js/lib/languages/python";
import r from "highlight.js/lib/languages/r";
import sql from "highlight.js/lib/languages/sql";
import verilog from "highlight.js/lib/languages/verilog";
import vhdl from "highlight.js/lib/languages/vhdl";
import xml from "highlight.js/lib/languages/xml";

import type { CodeLanguage } from "./highlight";

const HLJS_NAME: Record<CodeLanguage, string> = {
  c: "c", cpp: "cpp", html: "xml", java: "java", javascript: "javascript", matlab: "matlab", python: "python", r: "r",
  sql: "sql", verilog: "verilog", vhdl: "vhdl",
};
let registered = false;
function register(): void {
  if (registered) return;
  hljs.registerLanguage("c", c);
  hljs.registerLanguage("cpp", cpp);
  hljs.registerLanguage("java", java);
  hljs.registerLanguage("javascript", javascript);
  hljs.registerLanguage("matlab", matlab);
  hljs.registerLanguage("python", python);
  hljs.registerLanguage("r", r);
  hljs.registerLanguage("sql", sql);
  hljs.registerLanguage("verilog", verilog);
  hljs.registerLanguage("vhdl", vhdl);
  hljs.registerLanguage("xml", xml);
  registered = true;
}

type Engine = (code: string, language: CodeLanguage) => string;
export const defaultEngine: Engine = (code, language) => {
  register();
  return hljs.highlight(code, { language: HLJS_NAME[language], ignoreIllegals: true }).value;
};
