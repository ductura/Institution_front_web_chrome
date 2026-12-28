// The prototype keeps its look in this browser's storage; start it in the measured theme.
export default (page, { tema }) => page.addInitScript((theme) => {
  localStorage.setItem("ductura.final-look", JSON.stringify({ theme, paper: "light", size: 100, sans: false }));
}, tema);