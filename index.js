// Safari on iPhone only shows :active (the red on a press) where the page
// listens for touches; this listener does nothing else.
addEventListener("touchstart", () => {}, { passive: true });

// The first time the grey footer is fully uncovered it stops sliding behind
// the page (index.css). It is in its normal place by then, so nothing moves.
const page = document.querySelector("main"), foot = document.querySelector("footer");
function settle() {
  if (page.getBoundingClientRect().bottom > foot.getBoundingClientRect().top + 1) return;
  foot.setAttribute("data-shown", "");
  removeEventListener("scroll", settle);
}
addEventListener("scroll", settle, { passive: true });
