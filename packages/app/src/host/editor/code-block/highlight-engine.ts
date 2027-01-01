import hljs from "highlight.js/lib/core";
import bash from "highlight.js/lib/languages/bash";
import c from "highlight.js/lib/languages/c";
import cpp from "highlight.js/lib/languages/cpp";
import csharp from "highlight.js/lib/languages/csharp";
import go from "highlight.js/lib/languages/go";
import java from "highlight.js/lib/languages/java";
import javascript from "highlight.js/lib/languages/javascript";
import julia from "highlight.js/lib/languages/julia";
import kotlin from "highlight.js/lib/languages/kotlin";
import matlab from "highlight.js/lib/languages/matlab";
import php from "highlight.js/lib/languages/php";
import python from "highlight.js/lib/languages/python";
import r from "highlight.js/lib/languages/r";
import rust from "highlight.js/lib/languages/rust";
import sql from "highlight.js/lib/languages/sql";
import swift from "highlight.js/lib/languages/swift";
import typescript from "highlight.js/lib/languages/typescript";
import verilog from "highlight.js/lib/languages/verilog";
import vhdl from "highlight.js/lib/languages/vhdl";
import x86asm from "highlight.js/lib/languages/x86asm";
import xml from "highlight.js/lib/languages/xml";

import type { CodeLanguage } from "./highlight";

const HLJS_NAME: Record<CodeLanguage, string> = {
  assembly: "x86asm", bash: "bash", c: "c", cpp: "cpp", csharp: "csharp", go: "go", html: "xml", java: "java", javascript: "javascript",
  julia: "julia", kotlin: "kotlin", matlab: "matlab", php: "php", python: "python", r: "r", rust: "rust", sql: "sql", swift: "swift",
  typescript: "typescript", verilog: "verilog", vhdl: "vhdl",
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
  hljs.registerLanguage("x86asm", x86asm);
  hljs.registerLanguage("bash", bash);
  hljs.registerLanguage("csharp", csharp);
  hljs.registerLanguage("go", go);
  hljs.registerLanguage("julia", julia);
  hljs.registerLanguage("kotlin", kotlin);
  hljs.registerLanguage("php", php);
  hljs.registerLanguage("rust", rust);
  hljs.registerLanguage("swift", swift);
  hljs.registerLanguage("typescript", typescript);
  registered = true;
}

type Engine = (code: string, language: CodeLanguage) => string;
export const defaultEngine: Engine = (code, language) => {
  register();
  return hljs.highlight(code, { language: HLJS_NAME[language], ignoreIllegals: true }).value;
};
