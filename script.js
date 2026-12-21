// On a tool's page, a switch by its name ("Inputs" and "Table", say) shows
// one part of the tool at a time on small screens: the tool's CSS reads
// data-view from the figure.
for (const b of document.querySelectorAll(".tool-views button")) b.addEventListener("click", () => {
  document.querySelector("main figure").dataset.view = b.value;
  for (const v of b.parentElement.children) v.setAttribute("aria-pressed", v === b);
});

// Safari on iPhone only shows :active (the accent on a press) where the page
// listens for touches; this listener does nothing else.
addEventListener("touchstart", () => {}, { passive: true });

// A finger on a game's stage only ever plays: without this, drawing downwards
// on a phone pulls the page down to refresh it. (touch-action in the CSS
// should do it, but iPhone Safari doesn't always follow it on a drawing.)
for (const stage of document.querySelectorAll(".game-stage")) for (const type of ["touchstart", "touchmove"]) {
  stage.addEventListener(type, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
}
