"use strict";

const visionToggle = document.querySelector("[data-vision-toggle]");
const visionState = document.querySelector("[data-vision-state]");
const masthead = document.querySelector(".masthead");
const visionSelector = "a[href], button:not(:disabled), [data-vision]";
const visionPreference = "pattern-index-vision-enabled";
const visionHue = {
  Link: "#c5d0e6",
  Control: "#d8b8ba",
  Image: "#b1bfce",
  Photograph: "#dfa478",
  "Database entity": "#a9c5bc",
  "Task state": "#c7b5cf",
  "Weather symbol": "#e9c486",
  "Modular type": "#e7b687",
};

const visionBox = document.createElement("div");
visionBox.className = "vision-box";
visionBox.setAttribute("aria-hidden", "true");
visionBox.innerHTML = '<div class="vision-label"><span class="vision-kind"></span><span class="vision-name"></span><span class="vision-note"></span></div>';
const visionLabel = visionBox.querySelector(".vision-label");
const visionKind = visionBox.querySelector(".vision-kind");
const visionName = visionBox.querySelector(".vision-name");
const visionNote = visionBox.querySelector(".vision-note");
document.body.append(visionBox);

let visionEnabled = true;
let visionTarget = null;
let lockedTarget = null;
let visionPoint = null;
let frame = 0;

try {
  visionEnabled = sessionStorage.getItem(visionPreference) !== "false";
} catch {
  // Vision works without a saved preference when storage is unavailable.
}

function describeTarget(target) {
  const name = target.dataset.vision || target.getAttribute("aria-label") || target.textContent.trim().replace(/\s+/g, " ").replace(/\s*\+$/, "");
  const kind = target.dataset.kind || (target.matches("a") ? "Link" : "Control");
  let note = target.dataset.note || "";
  if (target.matches("a[href]")) {
    if (target.hasAttribute("aria-haspopup")) note = "Project details";
    else if (target.origin !== location.origin) note = target.hostname;
  }
  return { name, kind, note };
}

function hideVision() {
  visionBox.hidden = true;
}

function renderVision() {
  frame = 0;
  const hoveringControl = visionTarget?.matches("a[href], button");
  const target = hoveringControl ? visionTarget : lockedTarget || visionTarget;
  const dialog = document.querySelector("dialog[open]");
  if (!visionEnabled || !target?.isConnected || (dialog && !dialog.contains(target))) {
    hideVision();
    return;
  }
  const rect = target.getBoundingClientRect();
  const headerTarget = masthead.contains(target) || target.matches(".skip");
  const viewportWidth = document.documentElement.clientWidth;
  const viewportHeight = window.innerHeight;
  const headerBottom = masthead.getBoundingClientRect().bottom;
  const minimumTop = headerTarget || dialog ? 0 : headerBottom;
  const left = Math.max(0, rect.left);
  const top = Math.max(minimumTop, rect.top);
  const right = Math.min(viewportWidth, rect.right);
  const bottom = Math.min(viewportHeight, rect.bottom);
  if (right <= left || bottom <= top) {
    hideVision();
    return;
  }

  const host = dialog || document.body;
  if (visionBox.parentElement !== host) host.append(visionBox);
  const { name, kind, note } = describeTarget(target);
  visionBox.style.setProperty("--vision-color", visionHue[kind] ?? "#dfa478");
  visionBox.style.left = left + "px";
  visionBox.style.top = top + "px";
  visionBox.style.width = right - left + "px";
  visionBox.style.height = bottom - top + "px";
  visionBox.dataset.labelSide = String(headerTarget || top - minimumTop < 34 ? "below" : "above");
  visionBox.dataset.locked = String(target === lockedTarget);
  visionKind.textContent = kind;
  visionName.textContent = name;
  visionNote.textContent = note;
  visionNote.hidden = !note;
  visionBox.hidden = false;
  const shift = Math.min(0, viewportWidth - 8 - left - visionLabel.offsetWidth);
  visionLabel.style.setProperty("--label-shift", shift + "px");
}

function scheduleVision() {
  if (!frame) frame = requestAnimationFrame(renderVision);
}

function inspectElement(element, point = null) {
  visionTarget = element instanceof Element ? element.closest(visionSelector) : null;
  visionPoint = point;
  scheduleVision();
}

function syncVisionToggle() {
  document.documentElement.dataset.visionEnabled = String(visionEnabled);
  visionToggle.setAttribute("aria-pressed", String(visionEnabled));
  visionState.textContent = visionEnabled ? "on" : "off";
  if (!visionEnabled) {
    lockedTarget = null;
    visionTarget = null;
    visionPoint = null;
    hideVision();
  }
}

hideVision();
syncVisionToggle();
visionToggle.hidden = false;

visionToggle.addEventListener("click", () => {
  visionEnabled = !visionEnabled;
  syncVisionToggle();
  if (visionEnabled) inspectElement(visionToggle);
  try {
    sessionStorage.setItem(visionPreference, String(visionEnabled));
  } catch {
    // The preference applies to this page when browser storage is unavailable.
  }
});

document.addEventListener("pointermove", (event) => {
  if (!visionEnabled || event.pointerType === "touch") return;
  inspectElement(event.target, { x: event.clientX, y: event.clientY });
}, { passive: true });

document.addEventListener("click", (event) => {
  if (!visionEnabled || !(event.target instanceof Element) || visionToggle.contains(event.target)) return;
  const target = event.target.closest(visionSelector);
  const selection = window.getSelection();
  if (target && selection && !selection.isCollapsed && selection.containsNode(target, true)) return;
  lockedTarget = target?.matches("[data-vision]:not(a, button)") && lockedTarget !== target ? target : null;
  inspectElement(target, visionPoint);
});

document.documentElement.addEventListener("pointerleave", () => inspectElement(null));
document.addEventListener("focusin", (event) => {
  if (!visionEnabled || !(event.target instanceof Element) || !event.target.matches(":focus-visible")) return;
  lockedTarget = null;
  inspectElement(event.target);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  lockedTarget = null;
  inspectElement(null);
});
window.addEventListener("scroll", () => {
  if (visionPoint) {
    inspectElement(document.elementFromPoint(visionPoint.x, visionPoint.y), visionPoint);
  } else if (visionTarget || lockedTarget) {
    scheduleVision();
  }
}, { passive: true, capture: true });
window.addEventListener("resize", scheduleVision);
