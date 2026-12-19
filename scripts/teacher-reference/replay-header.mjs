// Fixed reference for the teacher's direct shortcut. Never read or edit the application's DOM.
// Keep the original ZIP screenshots and hashes before adding this one control to the reference.
export const headerCss = `
.d30 .d-head .qa-replay {
  margin-block:-2.5px;flex:none;gap:8px;min-height:44px;padding:11px 16px;
  border-radius:9px;font:500 13px/1.3 var(--ui);
  background:var(--btn);color:var(--btn-text);box-shadow:none
}
.d30 .d-head .qa-replay svg {fill:currentColor}
@media(max-width:700px) {
  .d30 .d-head:has(.qa-replay) .d-role span {position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
  .d30 .d-head .qa-replay {padding-inline:10px}
}
@media(max-width:480px) {
  .d30 .d-head .qa-replay {width:44px}
  .d30 .d-head .qa-replay span {display:none}
}`;

export function insertReplay() {
  const role = document.querySelector(".d-head .d-role");
  const header = role.closest(".d-head");
  const height = header.getBoundingClientRect().height;
  role.insertAdjacentHTML("beforebegin", '<button class="qa-replay">'+D30.icon("Play",15)+'<span>Reprodukcija</span></button>');
  if (header.getBoundingClientRect().height !== height) throw Error("Replay shifted reference content");
}
