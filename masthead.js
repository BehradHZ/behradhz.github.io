"use strict";

const siteHeader = document.querySelector(".masthead");
const dockAt = 88;
const floatAt = 28;
let docked = false;

function updateMasthead() {
  const offset = window.scrollY;
  const shouldDock = offset >= (docked ? floatAt : dockAt);
  if (shouldDock === docked) return;
  docked = shouldDock;
  siteHeader.toggleAttribute("data-docked", docked);
}

window.addEventListener("scroll", updateMasthead, { passive: true });
window.addEventListener("pageshow", updateMasthead);
updateMasthead();
