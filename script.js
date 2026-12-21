// "FP&A" switches between light and dark, and the choice is remembered.
const root = document.documentElement;
const logo = document.querySelector("source");
const logoFollows = () => { if (logo && root.dataset.theme) logo.media = root.dataset.theme === "dark" ? "all" : "not all"; };
logoFollows();
document.querySelector('header button[aria-label^="FP&A"]')?.addEventListener("click", () => {
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  logoFollows();
  try { localStorage.theme = root.dataset.theme; } catch {}
});

// On the home page the services start closed and one at most is open (their
// shared name sees to that). A click anywhere in the open one closes it.
const services = [...document.querySelectorAll(".services details")];
if (services.length) {
  const height = (el) => el.getBoundingClientRect().height;
  const fit = () => {
    // space for the longest text, in whole pixels, so going from one to
    // another moves nothing
    root.style.setProperty("--text", `${Math.ceil(Math.max(...services.map((d) => height(d.querySelector("p")))))}px`);
    // the list's own height when closed; the CSS adds the text's when one is open
    const list = document.querySelector(".services");
    const opened = services.reduce((sum, d) => sum + height(d) - height(d.querySelector("summary")), 0);
    const closed = [...list.children].reduce((sum, li) => sum + height(li), parseFloat(getComputedStyle(list).borderTopWidth)) - opened;
    root.style.setProperty("--closed", `${closed}px`);
    // the page's height with one open, kept whether or not one is: down to the
    // end of the footer, plus the space below it
    const own = document.querySelector("#footer").getBoundingClientRect().bottom - document.body.getBoundingClientRect().top + parseFloat(getComputedStyle(document.body).paddingBottom);
    const text = parseFloat(root.style.getPropertyValue("--text"));
    root.style.setProperty("--tall", `${Math.ceil(own - height(list) + closed + text)}px`);
  };
  for (const d of services) d.addEventListener("click", (e) => {
    // the heading opens and closes by itself; selecting text doesn't close
    if (!e.target.closest("summary") && getSelection().isCollapsed) d.open = false;
  });
  fit();
  document.fonts.ready.then(fit);
  addEventListener("resize", fit);
  // a scrollbar coming or going changes the width without a resize
  let width = 0;
  new ResizeObserver(([body]) => { if (body.contentRect.width !== width) { width = body.contentRect.width; fit(); } }).observe(document.body);
}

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
