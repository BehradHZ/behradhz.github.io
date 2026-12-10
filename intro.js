"use strict";

const opening = document.querySelector("[data-intro]");
const stagePhoto = opening.querySelector(".intro-original");
const stageMask = opening.querySelector(".intro-aligned");
const plane = opening.querySelector(".scene-plane");
const scanner = opening.querySelector(".intro-scan-line");
const targets = [...opening.querySelectorAll("[data-detect]")];
const terminal = opening.querySelector(".intro-terminal");
const slot = opening.querySelector(".terminal-art-slot");
const finalCode = slot.querySelector(".portal-code");
const fallbackArt = slot.querySelector(".terminal-fallback-art");
const flight = opening.querySelector(".portal-flight");
const sprites = [...flight.querySelectorAll(".flight-sprite")];
const statsButton = opening.querySelector(".full-stat");
const bio = opening.querySelector(".terminal-bio");
const copy = opening.querySelector(".opening-copy");
const copyLines = [...copy.querySelectorAll("[data-headline], [data-lede]")].map((node) => [node, node.textContent]);
const notes = opening.querySelector(".portrait-notes");
const noteLines = [...notes.querySelectorAll("[data-note-text]")].map((node) => [node, node.textContent]);
const rebusPieces = new Map(copyLines.map(([line]) => {
  let offset = 0;
  let start = 0;
  const pieces = [];
  for (const child of line.childNodes) {
    if (child instanceof HTMLElement && child.classList.contains("hero-rebus")) {
      pieces.push({ start, end: offset, text: document.createTextNode(""), asset: child });
      start = offset;
    } else {
      offset += child.textContent.length;
    }
  }
  pieces.push({ start, end: offset, text: document.createTextNode("") });
  return [line, pieces];
}));
const bioLines = [...bio.querySelectorAll("[data-type]")].map((node) => [node, node.textContent]);
const plainCode = document.querySelector('[data-art-source="120"]').content.textContent;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const replayButton = document.querySelector("[data-replay]");
let toggling = false;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function animate(duration, update) {
  if (reducedMotion.matches) {
    update(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const start = performance.now();
    function frame(time) {
      const elapsed = Math.max(0, Math.min(1, (time - start) / duration));
      const eased = elapsed * elapsed * (3 - 2 * elapsed);
      update(eased);
      if (elapsed < 1 && !reducedMotion.matches) requestAnimationFrame(frame);
      else {
        update(1);
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

function coloredGlyphs(ansi) {
  const pattern = /\x1b\[(0|38;2;(\d+);(\d+);(\d+))m/g;
  const output = document.createDocumentFragment();
  let end = 0;
  let rgb;
  function append(text) {
    if (!text) return;
    if (!rgb || !/\S/.test(text)) {
      output.append(text);
    } else {
      const span = document.createElement("span");
      span.style.color = `rgb(${rgb.join(", ")})`;
      span.textContent = text;
      output.append(span);
    }
  }
  for (const match of ansi.matchAll(pattern)) {
    append(ansi.slice(end, match.index));
    rgb = match[1] === "0" ? null : match.slice(2, 5).map(Number);
    end = match.index + match[0].length;
  }
  append(ansi.slice(end));
  return output;
}

async function paintFlightArt(glyphs) {
  await document.fonts.load('400 14px "IBM Plex Mono"');
  const canvas = document.createElement("canvas");
  const width = 8.4;
  const height = 13.45;
  canvas.width = Math.ceil(120 * width);
  canvas.height = Math.ceil(102 * height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.font = '400 14px "IBM Plex Mono", monospace';
  let row = 0;
  let col = 0;
  for (const run of glyphs.childNodes) {
    ctx.fillStyle = run instanceof HTMLElement ? run.style.color : "#b1b8c5";
    const lines = run.textContent.split("\n");
    for (const [index, text] of lines.entries()) {
      if (index) {
        row++;
        col = 0;
      }
      if (/\S/.test(text)) ctx.fillText(text, col * width, row * height + 10.8);
      col += text.length;
    }
  }
  const movingArt = flight.querySelector(".flight-ascii");
  movingArt.querySelector("img").hidden = true;
  movingArt.append(canvas);
}

const artReady = fetch("assets/terminal-120.json")
  .then((response) => {
    if (!response.ok) throw new Error("ASCII source unavailable");
    return response.json();
  })
  .then(async (source) => {
    const glyphs = coloredGlyphs(source);
    if (glyphs.textContent !== plainCode) throw new Error("ASCII rows changed");
    const painting = paintFlightArt(glyphs.cloneNode(true)).catch(() => {});
    finalCode.append(glyphs);
    await painting;
  })
  .catch(() => {
    finalCode.textContent = plainCode;
    fallbackArt.hidden = false;
    finalCode.classList.add("is-selection-layer");
  });

async function glitchIn(node) {
  const visibleClass = node === terminal ? "is-present" : "is-seen";
  for (const gap of [32, 43]) {
    node.classList.add(visibleClass, "is-hit");
    await wait(gap);
    node.classList.remove(visibleClass, "is-hit");
    await wait(29);
  }
  node.classList.add(visibleClass);
}

function localRect(element) {
  const root = opening.getBoundingClientRect();
  const bounds = element.getBoundingClientRect();
  return { x: bounds.left - root.left, y: bounds.top - root.top, width: bounds.width };
}

function flightPose(position, width) {
  return `translate(${position.x}px, ${position.y}px) scale(${position.width / width})`;
}

function fly(from, to, referenceWidth, duration) {
  const start = flightPose(from, referenceWidth);
  const end = flightPose(to, referenceWidth);
  const center = flightPose({
    x: (from.x + to.x) / 2,
    y: (from.y + to.y) / 2,
    width: (from.width + to.width) / 2,
  }, referenceWidth);
  const easing = getComputedStyle(opening).getPropertyValue("--motion").trim();
  const startTime = document.timeline.currentTime;
  const animations = sprites.map((sprite) => {
    const animation = sprite.animate([
      { transform: start, filter: "blur(0px)", offset: 0 },
      { transform: center, filter: "blur(1.25px)", offset: .5 },
      { transform: end, filter: "blur(0px)", offset: 1 },
    ], { duration: reducedMotion.matches ? 1 : duration, easing, fill: "both" });
    animation.startTime = startTime;
    return animation;
  });
  return Promise.all(animations.map((animation) => animation.finished));
}

async function carryPortrait() {
  const scene = localRect(plane);
  const sceneWidth = scene.width * .3;
  const start = {
    x: scene.x + sceneWidth * 1.23,
    y: scene.y + sceneWidth / (72 / 98) * .195,
    width: sceneWidth,
  };
  const end = localRect(slot);
  const edge = localRect(terminal).x;
  const windupWidth = Math.min(end.width, edge - 12);
  const windup = {
    x: edge - windupWidth - 12,
    y: end.y + (end.width - windupWidth) / (72 / 98) / 2,
    width: windupWidth,
  };
  for (const sprite of sprites) sprite.style.width = end.width + "px";
  opening.dataset.stage = "flight";
  await fly(start, windup, end.width, 345);
  await glitchIn(terminal);
  flight.style.setProperty("--gate-edge", edge + "px");
  flight.classList.add("is-crossing");
  await fly(windup, end, end.width, 690);
}

const fragments = "⟐+%#/-=01*";

function renderRebus(line, value, count, tail) {
  const pieces = rebusPieces.get(line);
  if (line.firstChild !== pieces[0].text) {
    line.replaceChildren(...pieces.flatMap(({ text, asset }) => asset ? [text, asset] : [text]));
  }
  for (const { start, end, text, asset } of pieces) {
    text.data = value.slice(start, Math.max(start, Math.min(end, count)));
    if (asset) asset.hidden = count < end;
  }
  if (tail && tail.parentNode !== line) line.append(tail);
}

async function typeOpeningLine(node, value, duration) {
  const tail = document.createElement("span");
  tail.className = "scramble-tail";
  tail.setAttribute("aria-hidden", "true");
  let previous = -1;
  let previousGroup = -1;
  await animate(duration, (progress) => {
    const count = Math.floor(value.length * progress);
    if (count === previous) return;
    previous = count;
    const group = Math.floor(count / 3);
    const showing = count > 0 && count < value.length;
    if (showing && group !== previousGroup) {
      previousGroup = group;
      tail.dataset.variation = String(group % 3);
      tail.replaceChildren(...Array.from({ length: Math.min(3, value.length - count) }, () => {
        const glyph = document.createElement("span");
        glyph.textContent = fragments[Math.floor(Math.random() * fragments.length)];
        return glyph;
      }));
    }
    tail.hidden = !showing;
    renderRebus(node, value, count, tail);
  });
  tail.remove();
}

async function revealCopy() {
  for (const [node] of copyLines) node.textContent = "";
  copy.classList.add("is-visible");
  await typeOpeningLine(...copyLines[0], 350);
  await typeOpeningLine(...copyLines[1], 380);
  opening.dataset.copyDone = "true";
  await typeOpeningLine(...copyLines[2], 1100);
  opening.dataset.liquid = "true";
  statsButton.hidden = false;
}

function displayFinal() {
  opening.dataset.stage = "ready";
  terminal.classList.add("is-present");
  flight.classList.remove("is-crossing");
}

async function introduction() {
  await stagePhoto.decode().catch(() => {});
  if (!reducedMotion.matches) {
    opening.dataset.stage = "scan";
    await Promise.allSettled(scanner.getAnimations().map((animation) => animation.finished));
    if (!reducedMotion.matches) {
      for (const target of targets) {
        await glitchIn(target);
        await wait(target === targets[0] ? 110 : 28);
      }
      await stageMask.decode().catch(() => {});
      opening.dataset.stage = "cut";
      for (const target of targets) target.classList.add("is-hit");
      await wait(130);
      opening.dataset.stage = "isolated";
      for (const target of targets) target.classList.remove("is-seen", "is-hit");
      await wait(72);
      await artReady;
      await carryPortrait();
    }
  }
  await artReady;
  displayFinal();
  await revealCopy();
}

function selectCode() {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.selectNodeContents(finalCode);
  selection.removeAllRanges();
  selection.addRange(range);
}

finalCode.addEventListener("click", () => {
  if (window.getSelection()?.isCollapsed) selectCode();
});
finalCode.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "a")) {
    event.preventDefault();
    selectCode();
  }
});

statsButton.addEventListener("click", async () => {
  if (toggling) return;
  toggling = true;
  replayButton.disabled = true;
  const selection = window.getSelection();
  if (selection?.containsNode(finalCode, true)) selection.removeAllRanges();
  const expand = opening.dataset.expanded === "false";
  statsButton.setAttribute("aria-expanded", String(expand));
  if (expand) {
    opening.dataset.liquid = "false";
    await animate(460, (progress) => {
      for (const [node, text] of copyLines) renderRebus(node, text, Math.ceil(text.length * (1 - progress)));
      for (const [node, text] of noteLines) node.textContent = text.slice(0, Math.ceil(text.length * (1 - progress)));
    });
    notes.classList.add("is-cleared");
    copy.classList.remove("is-visible");
    opening.dataset.expanded = "true";
    await Promise.allSettled(terminal.getAnimations().map((animation) => animation.finished));
    for (const [node] of bioLines) node.textContent = "";
    bio.hidden = false;
    const totalCharacters = bioLines.reduce((total, [, text]) => total + text.length, 0);
    await animate(1950, (progress) => {
      let remaining = Math.ceil(totalCharacters * progress);
      for (const [node, text] of bioLines) {
        const part = text.slice(0, Math.max(0, remaining));
        if (node.textContent !== part) node.textContent = part;
        remaining -= text.length;
      }
    });
  } else {
    bio.hidden = true;
    opening.dataset.expanded = "false";
    await Promise.allSettled(terminal.getAnimations().map((animation) => animation.finished));
    notes.classList.remove("is-cleared");
    await Promise.all([revealCopy(), animate(460, (progress) => {
      for (const [node, text] of noteLines) node.textContent = text.slice(0, Math.floor(text.length * progress));
    })]);
  }
  toggling = false;
  replayButton.disabled = false;
});

async function playIntroduction() {
  replayButton.disabled = true;
  document.documentElement.dataset.opening = "playing";
  opening.dataset.stage = "photo";
  opening.dataset.expanded = "false";
  opening.dataset.copyDone = "false";
  opening.dataset.liquid = "false";
  notes.classList.remove("is-cleared");
  for (const [node, text] of noteLines) node.textContent = text;
  flight.classList.remove("is-crossing");
  copy.classList.remove("is-visible");
  terminal.classList.remove("is-present", "is-hit");
  for (const target of targets) target.classList.remove("is-seen", "is-hit");
  for (const sprite of sprites) sprite.getAnimations().forEach((animation) => animation.cancel());
  flight.style.removeProperty("--gate-edge");
  bio.hidden = true;
  statsButton.hidden = true;
  statsButton.setAttribute("aria-expanded", "false");
  try {
    await introduction();
  } catch {
    displayFinal();
    copy.classList.add("is-visible");
    opening.dataset.copyDone = "true";
    for (const [node, text] of copyLines) renderRebus(node, text, text.length);
    opening.dataset.liquid = "true";
    statsButton.hidden = false;
  } finally {
    document.documentElement.dataset.opening = "done";
    replayButton.disabled = false;
  }
}

replayButton.hidden = false;
replayButton.addEventListener("click", () => {
  const selection = window.getSelection();
  if (selection?.containsNode(finalCode, true)) selection.removeAllRanges();
  window.scrollTo({ top: 0, behavior: "instant" });
  playIntroduction();
});
playIntroduction();
