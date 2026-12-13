"use strict";

const opening = document.querySelector("[data-intro]");
const stagePhoto = opening.querySelector(".intro-original");
const scene = opening.querySelector(".intro-scene");
const scanArt = scene.querySelector(".scan-ascii");
const visionBoxes = scene.querySelector(".scene-vision");
const plane = opening.querySelector(".scene-plane");
const scanner = opening.querySelector(".intro-scan-line");
const terminal = opening.querySelector(".intro-terminal");
const slot = opening.querySelector(".terminal-art-slot");
const finalCode = slot.querySelector(".portal-code");
const fallbackArt = slot.querySelector(".terminal-fallback-art");
const statsButton = terminal.querySelector(".full-stat");
const bio = opening.querySelector(".terminal-bio");
const copy = opening.querySelector(".opening-copy");
const bioLines = [...bio.querySelectorAll("[data-type]")].map((node) => [node, node.textContent]);
const plainCode = document.querySelector('[data-art-source="60"]').content.textContent;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const compactLayout = matchMedia("(max-width: 48rem)");
const consolePanel = terminal.querySelector(".terminal-console");
const commandForm = consolePanel.querySelector("form");
const commandInput = commandForm.querySelector("input");
const suggestion = consolePanel.querySelector(".command-suggestion");
const commandStatus = consolePanel.querySelector(".terminal-status");
const commands = ["cd work", "cd about", "cd moredetails"];
let idleSince = performance.now();
let errorTimer;
let pendingCommandFocus = false;
let running = false;
let nextAction;
let finishMotion = false;

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function animate(duration, update) {
  if (reducedMotion.matches || finishMotion) {
    update(1);
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const start = performance.now();
    function frame(time) {
      const elapsed = Math.max(0, Math.min(1, (time - start) / duration));
      const eased = elapsed * elapsed * (3 - 2 * elapsed);
      update(eased);
      if (elapsed < 1 && !reducedMotion.matches && !finishMotion) requestAnimationFrame(frame);
      else {
        update(1);
        resolve();
      }
    }
    requestAnimationFrame(frame);
  });
}

const sceneTiming = "cubic-bezier(.36, 0, .2, 1)";
const sceneAnimations = [];
const inkFamilies = [
  "TLKFEJI7", "AHUVXYNRZ", "OQCGDSU", "MWB8@#%&", "bhkdfpt", "acegmnopqrsu",
  "vwxyz", "ilj1!|:;", ".,'`^_-~", "/\\<>[](){}", "+=*",
];
const glyphRates = [160, 240, 370, 560, 840, 1270, 1700];
const layerLabels = { sky: "SKY", forest: "TREES", guardrail: "GUARDRAIL", person: "PERSON" };

function sceneMotion(element, frames, duration, options = {}) {
  const animation = element.animate(frames, {
    duration, easing: sceneTiming, fill: "both", ...options,
  });
  sceneAnimations.push(animation);
  if (finishMotion) animation.finish();
  return animation.finished.catch(() => {});
}

function clearSceneMotion() {
  for (const animation of sceneAnimations.splice(0)) animation.cancel();
}

function glyphSeed(index) {
  return Math.imul(index + 1 ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
}

function prepareGlyphs(canvas, { text, rgb }, columns, rows, cellHeight, lift) {
  const lines = text.split("\n");
  const colors = atob(rgb);
  if (lines.length !== rows || lines.some((line) => line.length !== columns)) {
    throw new Error("ASCII art dimensions do not match");
  }
  const cellWidth = 8;
  canvas.width = columns * cellWidth;
  canvas.height = Math.ceil(rows * cellHeight);
  const ctx = canvas.getContext("2d");
  ctx.font = '12px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";

  const glyphs = [];
  let offset = 0;
  for (const [row, line] of lines.entries()) {
    for (let column = 0; column < columns; column++) {
      const glyph = line[column];
      if (glyph === " ") continue;
      const color = () => Math.min(255, Math.round(colors.charCodeAt(offset++) * .87 + lift));
      const seed = glyphSeed(row * columns + column);
      const family = inkFamilies.find((chars) => chars.includes(glyph));
      glyphs.push({
        glyph, character: glyph, column, row, seed, family,
        color: `rgb(${color()} ${color()} ${color()})`,
        interval: glyphRates[seed % glyphRates.length],
        phase: (seed >>> 12) % 1700, tick: -1,
        index: glyphs.length,
      });
    }
  }
  if (offset !== colors.length) throw new Error("ASCII palette does not match the glyphs");
  const moving = glyphs.filter(({ family }) => family)
    .sort((a, b) => a.seed - b.seed).slice(0, Math.round(glyphs.length / 5));
  let revealed = 0;

  function paint(cell, character) {
    cell.character = character;
    ctx.fillStyle = cell.color;
    ctx.fillText(character, (cell.column + .5) * cellWidth, (cell.row + .8) * cellHeight);
  }

  return {
    canvas, glyphs, cellWidth, cellHeight,
    paintGlyph(index, character) {
      paint(glyphs[index], character);
    },
    reset() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      revealed = 0;
      for (const cell of moving) cell.tick = -1;
    },
    reveal(progress, characters) {
      const target = Math.floor(glyphs.length * progress);
      while (revealed < target) {
        const cell = glyphs[revealed++];
        paint(cell, characters?.[cell.index] ?? cell.glyph);
      }
    },
    update(time) {
      if (document.hidden || reducedMotion.matches) return;
      for (const cell of moving) {
        if (cell.index >= revealed) continue;
        const tick = Math.floor((time + cell.phase) / cell.interval);
        if (tick === cell.tick) continue;
        cell.tick = tick;
        const original = cell.family.indexOf(cell.glyph);
        const character = cell.family[(original + tick) % cell.family.length];
        const fromY = Math.round(cell.row * cellHeight);
        const toY = Math.round((cell.row + 1) * cellHeight);
        ctx.clearRect(cell.column * cellWidth, fromY, cellWidth, toY - fromY);
        ctx.save();
        ctx.beginPath();
        ctx.rect(cell.column * cellWidth, fromY, cellWidth, toY - fromY);
        ctx.clip();
        paint(cell, character);
        ctx.restore();
      }
    },
  };
}

async function fetchAscii(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error("ASCII art unavailable");
  await document.fonts.load('12px "IBM Plex Mono"').catch(() => {});
  return response.json();
}

function framePortrait(art, full, mask, columns) {
  // The cutout supplies coordinates. Glyphs and colors come from the full scan.
  const source = art.glyphs.filter(({ row, column }) => mask[row][column] !== " ");
  const left = Math.min(...source.map(({ column }) => column));
  const right = Math.max(...source.map(({ column }) => column));
  const top = source[0].row;
  const rows = source.at(-1).row - top + 1;
  const width = Math.max(60, right - left + 1);
  const x = Math.max(0, Math.min(columns - width, Math.floor((left + right + 1 - width) / 2)));
  const lines = Array.from({ length: rows }, () => Array(width).fill(" "));
  const colors = atob(full.rgb);
  for (const cell of source) lines[cell.row - top][cell.column - x] = cell.glyph;
  const rgb = btoa(source.map(({ index }) => colors.slice(index * 3, index * 3 + 3)).join(""));
  return { source, data: { columns: width, rows, text: lines.map((row) => row.join("")).join("\n"), rgb } };
}

const sceneReady = fetchAscii("assets/intro-ascii.json").then(({ columns, rows, layers }) => {
  const art = prepareGlyphs(scanArt, layers.full, columns, rows, columns * 4 / rows, 30);
  const regions = Object.keys(layerLabels).map((layer) => {
    const lines = layers[layer].text.split("\n");
    const occupied = layer === "sky" ? ["forest", "guardrail", "person"].map((key) => layers[key].text.split("\n")) : [];
    let left = columns, top = rows, right = 0, bottom = 0;
    for (const [row, line] of lines.entries()) {
      for (let column = 0; column < columns; column++) {
        if (line[column] === " " || occupied.some((mask) => mask[row][column] !== " ")) continue;
        left = Math.min(left, column);
        top = Math.min(top, row);
        right = Math.max(right, column + 1);
        bottom = Math.max(bottom, row + 1);
      }
    }
    return { layer, left: left / columns, top: top / rows, right: right / columns, bottom: bottom / rows };
  });
  const portrait = framePortrait(art, layers.full, layers.person.text.split("\n"), columns);
  return { art, regions, portrait };
}).catch(() => null);

async function preparePortrait() {
  const shot = await sceneReady;
  const source = shot?.portrait.data ?? await fetchAscii("assets/terminal-60.json");
  const canvas = document.createElement("canvas");
  canvas.className = "terminal-portrait";
  canvas.setAttribute("aria-hidden", "true");
  const art = prepareGlyphs(canvas, source, source.columns, source.rows, shot?.art.cellHeight ?? 13.1, shot ? 30 : 50);
  slot.prepend(canvas);
  finalCode.textContent = source.text;
  finalCode.classList.add("is-selection-layer", "is-person-code");
  return art;
}
const portraitReady = preparePortrait().catch(() => {
  finalCode.textContent = plainCode;
  finalCode.classList.add("is-selection-layer", "is-person-code");
  fallbackArt.hidden = false;
  return null;
});

let activeArt;
setInterval(() => activeArt?.update(performance.now()), 75);

async function scanPhoto() {
  const viewport = scene.getBoundingClientRect();
  const image = plane.getBoundingClientRect();
  const start = Math.max(0, viewport.left - image.left);
  const end = Math.min(image.width, viewport.right - image.left);
  const clip = (edge) => 100 * edge / image.width;
  const scanDuration = 1100;
  opening.dataset.stage = "scan";
  await Promise.all([
    sceneMotion(stagePhoto, [start, end].map((x) => ({ clipPath: `inset(0 0 0 ${clip(x)}%)` })), scanDuration),
    sceneMotion(scanArt, [start, end].map((x) => ({ clipPath: `inset(0 ${100 - clip(x)}% 0 0)` })), scanDuration),
    sceneMotion(scanner, [start, end - 2].map((x) => ({ transform: `translateX(${x}px)` })), scanDuration),
  ]);
}

function glitchIn(element, delay = 0) {
  return sceneMotion(element, [
    { opacity: 0, translate: "0", clipPath: "inset(47% -14px 48% -14px)", offset: 0 },
    { opacity: .9, translate: "-9px 0", clipPath: "inset(14% -14px 68% -14px)", offset: .16, easing: "steps(1, end)" },
    { opacity: .75, translate: "7px 0", clipPath: "inset(59% -14px 12% -14px)", offset: .31, easing: "steps(1, end)" },
    { opacity: 1, translate: "-3px 0", clipPath: "inset(8% -14px 10% -14px)", offset: .54 },
    { opacity: 1, translate: "0", clipPath: "inset(-24px -14px -14px -14px)", offset: 1 },
  ], 370, { delay, easing: "linear" });
}

async function showVision(regions) {
  const image = plane.getBoundingClientRect();
  const viewport = scene.getBoundingClientRect();
  const boxes = [];
  for (const region of regions) {
    const left = Math.max(region.left, (viewport.left + 5 - image.left) / image.width);
    const right = Math.min(region.right, (viewport.right - 5 - image.left) / image.width);
    const top = Math.max(region.top, (viewport.top + 6 - image.top) / image.height);
    const bottom = Math.min(region.bottom, (viewport.bottom - 5 - image.top) / image.height);
    if (left >= right || top >= bottom) continue;

    const box = document.createElement("div");
    box.className = "ascii-bounds";
    box.dataset.layer = region.layer;
    Object.assign(box.style, { left: `${left * 100}%`, right: `${(1 - right) * 100}%`,
      top: `${top * 100}%`, bottom: `${(1 - bottom) * 100}%` });
    const label = document.createElement("span");
    label.dataset.label = layerLabels[region.layer];
    box.append(label);
    boxes.push(box);
  }
  visionBoxes.replaceChildren(...boxes);
  opening.dataset.stage = "vision";
  await Promise.all(boxes.map((box, index) => glitchIn(box, index * 75)));
  if (!reducedMotion.matches) await wait(460);
}

async function eraseScene(transfer) {
  activeArt = null;
  opening.dataset.stage = "glitch";
  const slices = Array.from({ length: 9 }, (_, index) => {
    const top = Math.floor(index * scanArt.height / 9);
    const height = Math.floor((index + 1) * scanArt.height / 9) - top;
    const strip = document.createElement("canvas");
    strip.width = scanArt.width;
    strip.height = height;
    strip.className = "ascii-slice";
    strip.style.top = `${100 * top / scanArt.height}%`;
    strip.style.height = `${100 * height / scanArt.height}%`;
    strip.getContext("2d").drawImage(scanArt, 0, top, scanArt.width, height, 0, 0, strip.width, height);
    plane.append(strip);
    return strip;
  });
  try {
    await Promise.all([
      transfer?.(),
      sceneMotion(scanArt, [{ opacity: 1 }, { opacity: 0 }], 100, { easing: "steps(1, end)" }),
      sceneMotion(visionBoxes, [{ opacity: 1 }, { opacity: 0 }], 165, { easing: "steps(3, end)" }),
      ...slices.map((strip, index) => {
        const shift = (index % 2 ? -1 : 1) * (4 + index);
        return sceneMotion(strip, [
          { opacity: 0, translate: "0", offset: 0 },
          { opacity: 1, translate: `${shift}% 0`, offset: .19 },
          { opacity: .88, translate: `${-shift * .75}% 0`, offset: .4 },
          { opacity: .7, translate: `${shift * 1.5}% 0`, offset: .65 },
          { opacity: 0, translate: `${shift * 2}% 0`, offset: 1 },
        ].map((frame) => ({ ...frame, easing: "steps(1, end)" })), 410,
        { delay: index * 16, easing: "linear" });
      }),
    ]);
  } finally {
    for (const strip of slices) strip.remove();
  }
}

function liftPortrait(shot) {
  const bounds = scanArt.getBoundingClientRect();
  const layer = document.createElement("canvas");
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  layer.className = "portrait-morph-layer";
  layer.setAttribute("aria-hidden", "true");
  layer.width = Math.ceil(innerWidth * ratio);
  layer.height = Math.ceil(innerHeight * ratio);
  layer.style.width = `${innerWidth}px`;
  layer.style.height = `${innerHeight}px`;
  const context = layer.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);

  const snapshot = document.createElement("canvas");
  snapshot.width = scanArt.width;
  snapshot.height = scanArt.height;
  snapshot.getContext("2d").drawImage(scanArt, 0, 0);
  const sceneContext = scanArt.getContext("2d");
  const { cellWidth, cellHeight } = shot.art;
  const scaleX = bounds.width / snapshot.width;
  const scaleY = bounds.height / snapshot.height;
  const glyphs = shot.portrait.source.map(({ column, row, character, seed }, index) => {
    const x = column * cellWidth;
    const y = Math.round(row * cellHeight);
    const height = Math.round((row + 1) * cellHeight) - y;
    const fromX = bounds.left + (x + cellWidth / 2) * scaleX;
    const fromY = bounds.top + (y + height / 2) * scaleY;
    const width = cellWidth * scaleX;
    const fromHeight = height * scaleY;
    sceneContext.clearRect(x, y, cellWidth, height);
    context.drawImage(snapshot, x, y, cellWidth, height, fromX - width / 2, fromY - fromHeight / 2, width, fromHeight);
    return { index, x, y, height, fromX, fromY, fromWidth: width, fromHeight, character, seed, arrived: false };
  });
  document.body.append(layer);
  return { layer, context, snapshot, glyphs, cellWidth };
}

async function settlePortrait(morph, portrait, bounds) {
  const { layer, context, snapshot, glyphs, cellWidth } = morph;
  const { canvas, cellHeight } = portrait;
  const scale = Math.min(bounds.width / canvas.width, bounds.height / canvas.height);
  const left = bounds.left + (bounds.width - canvas.width * scale) / 2;
  const top = bounds.top + (bounds.height - canvas.height * scale) / 2;
  const steps = [0, .28, .58, .86, 1];
  let previous = -1;
  await animate(535, (progress) => {
    const beat = Math.min(steps.length - 1, Math.floor(progress * steps.length));
    if (beat === previous) return;
    previous = beat;
    context.clearRect(0, 0, layer.width, layer.height);
    for (const glyph of glyphs) {
      if (glyph.arrived) continue;
      const { index, x, y, height, fromX, fromY, fromWidth, fromHeight, character, seed } = glyph;
      const step = Math.min(4, beat + (seed % 3 === 0 && beat > 0 ? 1 : 0));
      if (step === 4) {
        portrait.paintGlyph(index, character);
        glyph.arrived = true;
        continue;
      }
      const cell = portrait.glyphs[index];
      const jump = steps[step];
      const endX = left + (cell.column + .5) * portrait.cellWidth * scale;
      const endY = top + (cell.row + .5) * cellHeight * scale;
      const offset = step === 0 ? 0 : (step % 2 ? 1 : -1) * (3 + seed % 9);
      const drawX = fromX + (endX - fromX) * jump + offset;
      const drawY = fromY + (endY - fromY) * jump;
      const drawWidth = fromWidth + (portrait.cellWidth * scale - fromWidth) * jump;
      const drawHeight = fromHeight + (cellHeight * scale - fromHeight) * jump;
      context.drawImage(snapshot, x, y, cellWidth, height, drawX - drawWidth / 2, drawY - drawHeight / 2, drawWidth, drawHeight);
    }
  });

  // Seed the live canvas with the exact last glyphs that arrived before resuming its variations.
  portrait.reset();
  portrait.reveal(1, glyphs.map(({ character }) => character));
}

// Reveal the original markup intact; all headline and lede content is available
// on the first frame, and the band starts independently of intro completion.
function revealCopy() {
  copy.classList.add("is-visible");
  opening.dataset.copyDone = "true";
  opening.dataset.liquid = "true";
  layoutMarquee();
  document.documentElement.dataset.marqueeReady = "true";
}

function displayFinal() {
  opening.dataset.stage = "ready";
  terminal.classList.add("is-present");
  if (pendingCommandFocus && document.activeElement === document.body) commandInput.focus({ preventScroll: true });
  pendingCommandFocus = false;
}

async function introduction() {
  const [shot, portrait, photoReady] = await Promise.all([
    sceneReady, portraitReady, stagePhoto.decode().then(() => true, () => false),
  ]);
  let morph;
  try {
    portrait?.reset();
    if (shot && photoReady && !reducedMotion.matches && !finishMotion) {
      shot.art.reset();
      shot.art.reveal(1);
      activeArt = shot.art;
      await scanPhoto();
      if (!reducedMotion.matches && !finishMotion) await showVision(shot.regions);
      if (!reducedMotion.matches && !finishMotion) {
        activeArt = null;
        if (portrait) morph = liftPortrait(shot);
        await eraseScene(() => {
          terminal.classList.add("is-present");
          const bounds = portrait?.canvas.getBoundingClientRect();
          revealCopy();
          return Promise.all([
            glitchIn(terminal),
            glitchIn(copy.querySelector("h1")),
            glitchIn(copy.querySelector("[data-lede]")),
            morph && settlePortrait(morph, portrait, bounds),
          ]);
        });
        morph?.layer.remove();
      }
    }
    displayFinal();
    clearSceneMotion();
    visionBoxes.replaceChildren();
    activeArt = portrait;
    if (!copy.classList.contains("is-visible")) revealCopy();
    if (portrait && !morph) await animate(950, (progress) => portrait.reveal(progress));
  } finally {
    morph?.layer.remove();
  }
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

async function typeDetails() {
  const totalCharacters = bioLines.reduce((total, [, text]) => total + text.length, 0);
  let cursorLine;
  consolePanel.dataset.typing = "";
  try {
    await animate(1950, (progress) => {
      let remaining = Math.ceil(totalCharacters * progress);
      let activeLine;
      for (const [node, text] of bioLines) {
        const part = text.slice(0, Math.max(0, remaining));
        if (node.textContent !== part) node.textContent = part;
        if (remaining > 0) activeLine = node;
        remaining -= text.length;
      }
      activeLine ??= bioLines[0][0];
      if (cursorLine !== activeLine) {
        cursorLine?.classList.remove("is-typing");
        cursorLine = activeLine;
        cursorLine.classList.add("is-typing");
      }
      const overflow = cursorLine.getBoundingClientRect().bottom - bio.getBoundingClientRect().bottom;
      if (overflow > 0) bio.scrollTop += Math.ceil(overflow);
    });
  } finally {
    cursorLine?.classList.remove("is-typing");
    delete consolePanel.dataset.typing;
    idleSince = performance.now();
  }
}

async function toggleDetails() {
  const selection = window.getSelection();
  if (selection?.containsNode(finalCode, true)) selection.removeAllRanges();
  const expand = opening.dataset.expanded === "false";
  statsButton.setAttribute("aria-expanded", String(expand));
  if (expand) {
    if (!compactLayout.matches) {
      opening.dataset.liquid = "false";
      copy.classList.remove("is-visible");
    }
    opening.dataset.expanded = "true";
    await Promise.allSettled(terminal.getAnimations().map((animation) => animation.finished));
    for (const [node] of bioLines) node.textContent = "";
    bio.hidden = false;
    layoutDetails();
    bio.scrollTop = 0;
    await typeDetails();
  } else {
    bio.hidden = true;
    opening.dataset.expanded = "false";
    await Promise.allSettled(terminal.getAnimations().map((animation) => animation.finished));
    if (!copy.classList.contains("is-visible")) revealCopy();
  }
}

async function playIntroduction() {
  try {
    await introduction();
  } catch {
    activeArt = await portraitReady;
    activeArt?.reveal(1);
    displayFinal();
    revealCopy();
  } finally {
    clearSceneMotion();
    layoutMarquee();
    document.documentElement.dataset.opening = "done";
    idleSince = performance.now();
  }
}

function updateSuggestion() {
  const elapsed = performance.now() - idleSince - 2400;
  if (commandInput.value || elapsed < 0 || consolePanel.hasAttribute("data-typing")) {
    suggestion.textContent = "";
    return;
  }
  const index = Math.floor(elapsed / 4700) % commands.length;
  const length = reducedMotion.matches ? commands[index].length : Math.floor(elapsed % 4700 / 90);
  suggestion.textContent = commands[index].slice(0, length);
  suggestion.dataset.complete = commands[index];
}

function clearCommandStatus() {
  clearTimeout(errorTimer);
  commandStatus.hidden = true;
}

// Capture the first character even while the scan overlay still covers the terminal.
// Once the input becomes visible, subsequent keystrokes use normal text editing.
document.addEventListener("keydown", (event) => {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target !== document.body && event.target !== document.documentElement) return;
  if (event.key === "Enter" && commandInput.value) {
    event.preventDefault();
    commandForm.requestSubmit();
    return;
  }
  const backspace = event.key === "Backspace";
  if (event.key.length !== 1 && !backspace) return;
  if (window.getSelection()?.toString()) return;
  event.preventDefault();
  const end = commandInput.value.length;
  if (terminal.classList.contains("is-present")) {
    commandInput.focus({ preventScroll: true });
  } else {
    pendingCommandFocus = true;
  }
  if (backspace) {
    commandInput.setRangeText("", Math.max(0, end - 1), end, "end");
  } else if (end < commandInput.maxLength) {
    commandInput.setRangeText(event.key, end, end, "end");
  }
  commandInput.dispatchEvent(new Event("input", { bubbles: true }));
});

commandInput.addEventListener("input", () => {
  idleSince = performance.now();
  clearCommandStatus();
  updateSuggestion();
});

commandInput.addEventListener("keydown", (event) => {
  if (event.key === "Tab" && !event.shiftKey && !commandInput.value && suggestion.textContent) {
    event.preventDefault();
    commandInput.value = suggestion.dataset.complete;
    updateSuggestion();
  }
});

commandForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const value = commandInput.value.trim().toLowerCase().replace(/\s+/g, " ");
  if (!value) return;
  commandInput.value = "";
  idleSince = performance.now();
  clearCommandStatus();
  updateSuggestion();
  switch (value) {
    case "cd work":
      location.assign("work/");
      break;
    case "cd about":
      location.assign("about/");
      break;
    case "cd moredetails":
      if (opening.dataset.expanded === "false") void run(toggleDetails);
      break;
    case "help":
      commandStatus.textContent = commands.join(" · ");
      commandStatus.hidden = false;
      break;
    default:
      commandStatus.textContent = "Unknown command. Type help.";
      commandStatus.hidden = false;
  }
  if (!commandStatus.hidden) errorTimer = setTimeout(clearCommandStatus, 5000);
});

async function run(action) {
  if (running) {
    nextAction = action;
    finishMotion = true;
    for (const animation of sceneAnimations) {
      if (animation.playState !== "idle") animation.finish();
    }
    return;
  }
  running = true;
  try {
    await action();
  } finally {
    finishMotion = false;
    running = false;
    const queued = nextAction;
    nextAction = null;
    if (queued) void run(queued);
  }
}

function layoutDetails() {
  const body = bio.parentElement.getBoundingClientRect();
  const portrait = slot.getBoundingClientRect();
  const alignToPortrait = !compactLayout.matches && portrait.height >= 450;
  bio.style.setProperty("--bio-top", alignToPortrait ? `${portrait.top - body.top}px` : ".85rem");
  bio.style.setProperty("--bio-bottom", alignToPortrait ? `${body.bottom - portrait.bottom}px` : ".85rem");
}

// Align the cutout strip with physical device pixels, including fractional zoom.
function layoutMarquee() {
  const marquee = document.querySelector(".home-marquee");
  const stage = opening.getBoundingClientRect();
  const copyEnd = copy.querySelector("[data-lede]").getBoundingClientRect().bottom;
  const footerTop = document.querySelector(".home-status").getBoundingClientRect().top;
  const top = compactLayout.matches ? stage.bottom + 4 : copyEnd + 12;
  const bottom = compactLayout.matches ? footerTop - 8 : stage.bottom - 5;
  const available = Math.max(0, bottom - top);
  const dpr = window.devicePixelRatio || 1;
  const height = Math.floor(Math.min(available * .76, window.innerWidth * (compactLayout.matches ? .15 : .108)) * dpr) / dpr;
  const period = height * 10680 / 960;
  const cycles = Math.max(1, Math.ceil(window.innerWidth / Math.max(period, 1)) + 1);
  marquee.style.setProperty("--marquee-period", `${Math.max(period, 1)}px`);
  marquee.style.setProperty("--marquee-track-width", `${2 * cycles * Math.max(period, 1)}px`);
  const stripTop = Math.round((top + (available - height) / 2) * dpr) / dpr;
  marquee.style.top = `${stripTop}px`;
  marquee.style.height = `${height}px`;
  // The footer and scroll rail occupy the centers of the two spaces around the strip.
  const viewportHeight = document.documentElement.clientHeight;
  const cellSize = parseFloat(getComputedStyle(document.querySelector(".pointer-grid")).getPropertyValue("--grid-cell"));
  const railSpace = Math.max(0, stripTop);
  document.body.style.setProperty("--scroll-axis-top", `${railSpace / 2}px`);
  if (!compactLayout.matches) {
    const lowerSpace = Math.max(0, viewportHeight - stripTop - height);
    document.body.style.setProperty("--status-axis-bottom", `${lowerSpace / 2}px`);
  } else {
    document.body.style.removeProperty("--status-axis-bottom");
  }
  const count = Math.max(0, Math.min(12, Math.floor(railSpace * .55 / cellSize)));
  document.dispatchEvent(new CustomEvent("marquee-layout", { detail: { count } }));
}

function setupHomeStatus() {
  const footer = document.querySelector(".home-status");
  const clock = footer.querySelector("time");
  const hours = footer.querySelector("[data-clock-hours]");
  const minutes = footer.querySelector("[data-clock-minutes]");
  const x = footer.querySelector("[data-pointer-x]");
  const y = footer.querySelector("[data-pointer-y]");
  const format = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tehran", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  function updateClock() {
    const now = new Date();
    const parts = Object.fromEntries(format.formatToParts(now).map(({ type, value }) => [type, value]));
    hours.textContent = parts.hour;
    minutes.textContent = parts.minute;
    clock.dateTime = now.toISOString();
  }
  function updatePointer(clientX, clientY) {
    x.textContent = String(Math.round(clientX)).padStart(4, "0");
    y.textContent = String(Math.round(clientY)).padStart(4, "0");
  }
  if (window.initialPointer) updatePointer(...window.initialPointer);
  for (const type of ["pointerover", "pointermove", "pointerdown"]) {
    document.removeEventListener(type, window.captureInitialPointer, true);
    document.addEventListener(type, event => {
      if (event.pointerType !== "touch") updatePointer(event.clientX, event.clientY);
    }, { passive: true });
  }
  delete window.captureInitialPointer;
  delete window.initialPointer;
  const meridians = [...footer.querySelectorAll(".globe-meridian")];
  function rotateGlobe(time) {
    if (!reducedMotion.matches) {
      meridians.forEach((path, i) => {
        const phase = (time / 3600 + i / meridians.length) % 1;
        const control = 32 + 40 * Math.sin((phase - .5) * Math.PI);
        path.setAttribute("d", `M32 2 C${control} 2 ${control} 32 32 32`);
      });
    }
    requestAnimationFrame(rotateGlobe);
  }
  requestAnimationFrame(rotateGlobe);
  updateClock();
  setInterval(updateClock, 1000);
}

function setupPixelScroll() {
  const wrapper = document.querySelector(".pixel-scroll");
  const input = wrapper.querySelector("input");
  const cellContainer = wrapper.querySelector(".pixel-scroll-cells");
  let cells = [];
  document.addEventListener("marquee-layout", ({ detail: { count } }) => {
    if (cells.length === count) return;
    cells = Array.from({ length: count }, () => document.createElement("span"));
    cellContainer.replaceChildren(...cells);
    sync();
  });
  let current = 0;
  let target = 0;
  let frame = 0;
  function scrollSurface() {
    return !bio.hidden && bio.scrollHeight > bio.clientHeight ? bio : document.scrollingElement;
  }
  function draw() {
    current = reducedMotion.matches ? target : current + (target - current) * .18;
    if (Math.abs(target - current) < .002) current = target;
    const filled = Math.round(current * cells.length);
    cells.forEach((cell, i) => cell.classList.toggle("is-filled", i < filled));
    frame = current === target ? 0 : requestAnimationFrame(draw);
  }
  function sync() {
    const surface = scrollSurface();
    const max = surface.scrollHeight - surface.clientHeight;
    input.disabled = max <= 0;
    target = max > 0 ? Math.max(0, Math.min(1, surface.scrollTop / max)) : 0;
    input.value = String(target * 100);
    if (!frame) frame = requestAnimationFrame(draw);
  }
  input.addEventListener("input", () => {
    const surface = scrollSurface();
    surface.scrollTo({ top: (surface.scrollHeight - surface.clientHeight) * Number(input.value) / 100,
      behavior: reducedMotion.matches ? "instant" : "smooth" });
  });
  window.addEventListener("scroll", sync, { passive: true });
  window.addEventListener("resize", sync);
  bio.addEventListener("scroll", sync, { passive: true });
  new ResizeObserver(sync).observe(bio);
  new MutationObserver(sync).observe(bio, { attributes: true, childList: true, subtree: true, characterData: true });
  sync();
}

function setupPointerGrid() {
  const grid = document.querySelector(".pointer-grid");
  const context = grid.getContext("2d");
  if (!context) return;
  const cellSize = parseFloat(getComputedStyle(grid).getPropertyValue("--grid-cell"));
  const accent = getComputedStyle(document.documentElement).getPropertyValue("--acid").trim();
  let frame = 0;
  let width, height;
  let columns = [], rows = [];
  let activeCell = null;
  const trail = new Map();
  const fadeDuration = 800;
  const maxTrail = 13;

  function dividers(size, preferredSpacing) {
    const count = Math.max(2, Math.round(size / preferredSpacing));
    return Array.from({ length: count - 1 }, (_, index) =>
      Math.round(size * (index + 1) / count) + .5);
  }

  function paint(time) {
    frame = 0;
    context.clearRect(0, 0, width, height);
    context.strokeStyle = "#ffffff15";
    context.lineWidth = 1;
    context.beginPath();
    for (const x of columns) {
      context.moveTo(x, 0);
      context.lineTo(x, height);
    }
    for (const y of rows) {
      context.moveTo(0, y);
      context.lineTo(width, y);
    }
    context.stroke();

    // Leave a small break around each registration cross.
    context.strokeStyle = "#ffffff42";
    context.beginPath();
    for (const x of columns) {
      for (const y of rows) {
        context.clearRect(x - 16, y - 16, 32, 32);
        context.moveTo(x - 7, y);
        context.lineTo(x + 7, y);
        context.moveTo(x, y - 7);
        context.lineTo(x, y + 7);
      }
    }
    context.stroke();

    context.fillStyle = accent;
    for (const [key, cell] of trail) {
      const opacity = 1 - (time - cell.leftAt) / fadeDuration;
      if (opacity <= 0) {
        trail.delete(key);
        continue;
      }
      context.globalAlpha = Math.min(1, opacity);
      context.fillRect(cell.column * cellSize, cell.row * cellSize, cellSize, cellSize);
    }
    context.globalAlpha = 1;
    if (activeCell) {
      context.fillRect(activeCell.column * cellSize, activeCell.row * cellSize, cellSize, cellSize);
    }
    if (trail.size) schedulePaint();
  }

  function rememberActiveCell() {
    if (!activeCell) return;
    trail.set(activeCell.key, { ...activeCell, leftAt: performance.now() });
    while (trail.size > maxTrail) trail.delete(trail.keys().next().value);
  }

  function schedulePaint() {
    if (!frame) frame = requestAnimationFrame(paint);
  }

  function resize() {
    width = grid.clientWidth;
    height = grid.clientHeight;
    const scale = Math.min(devicePixelRatio || 1, 2);
    grid.width = Math.round(width * scale);
    grid.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    columns = dividers(width, 480);
    rows = dividers(height, 320);
    activeCell = null;
    trail.clear();
    schedulePaint();
  }

  document.addEventListener("pointermove", (event) => {
    if (event.pointerType === "touch") return;
    const column = Math.floor(event.clientX / cellSize);
    const row = Math.floor(event.clientY / cellSize);
    if (activeCell?.column === column && activeCell?.row === row) return;
    rememberActiveCell();
    const key = column + ":" + row;
    trail.delete(key);
    activeCell = { column, row, key };
    schedulePaint();
  }, { passive: true });

  function clearCell() {
    rememberActiveCell();
    activeCell = null;
    schedulePaint();
  }

  document.documentElement.addEventListener("pointerleave", clearCell);
  window.addEventListener("blur", clearCell);
  window.addEventListener("resize", resize);
  resize();
}

statsButton.hidden = false;
statsButton.addEventListener("click", () => void run(toggleDetails));
setInterval(updateSuggestion, 90);
setupPointerGrid();
setupHomeStatus();
setupPixelScroll();
window.addEventListener("resize", layoutMarquee);
window.addEventListener("resize", layoutDetails);
document.fonts.ready.then(layoutMarquee);
void run(playIntroduction);
