// Run by Next before its router starts: the open work must hear a step in the history before the router does, and
// listeners on `window` are called in the order they were added.
import { hearArrival } from "./src/host/leave-work";

window.addEventListener("popstate", hearArrival);
