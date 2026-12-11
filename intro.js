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
const plainCode = document.querySelector('[data-art-source="60"]').content.textContent;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const compactLayout = matchMedia("(max-width: 48rem), (max-height: 34rem) and (hover: none) and (pointer: coarse)");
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

async function eraseScene() {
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
  const times = [730, 810, 895, 980, 1080];

  await animate(1430, (progress) => {
    const elapsed = progress * 1430;
    context.clearRect(0, 0, layer.width, layer.height);
    for (const glyph of glyphs) {
      if (glyph.arrived) continue;
      const { index, x, y, height, fromX, fromY, fromWidth, fromHeight, character, seed } = glyph;
      const delay = 95 + seed % 235;
      const duration = times[(seed >>> 12) % times.length];
      const time = Math.max(0, (elapsed - delay) / duration);
      if (time >= 1) {
        portrait.paintGlyph(index, character);
        glyph.arrived = true;
        continue;
      }
      const cell = portrait.glyphs[index];
      const ease = time * time * (3 - 2 * time);
      const arc = Math.sin(Math.PI * time);
      const endX = left + (cell.column + .5) * portrait.cellWidth * scale;
      const endY = top + (cell.row + .5) * cellHeight * scale;
      const drawX = fromX + (endX - fromX) * ease + arc * ((seed >>> 8) % 31 - 15);
      const drawY = fromY + (endY - fromY) * ease - arc * (16 + (seed >>> 16) % 33);
      const drawWidth = fromWidth + (portrait.cellWidth * scale - fromWidth) * ease;
      const drawHeight = fromHeight + (cellHeight * scale - fromHeight) * ease;
      context.drawImage(snapshot, x, y, cellWidth, height, drawX - drawWidth / 2, drawY - drawHeight / 2, drawWidth, drawHeight);
    }
  });

  // Seed the live canvas with the exact last glyphs that arrived before resuming its variations.
  portrait.reset();
  portrait.reveal(1, glyphs.map(({ character }) => character));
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
}

function displayFinal() {
  opening.dataset.stage = "ready";
  terminal.classList.add("is-present");
}

async function introduction() {
  const [shot, portrait, photoReady] = await Promise.all([
    sceneReady, portraitReady, stagePhoto.decode().then(() => true, () => false),
  ]);
  let morph;
  try {
    portrait?.reset();
    if (shot && photoReady && !reducedMotion.matches) {
      shot.art.reset();
      shot.art.reveal(1);
      activeArt = shot.art;
      await scanPhoto();
      if (!reducedMotion.matches) await showVision(shot.regions);
      if (!reducedMotion.matches) {
        activeArt = null;
        if (portrait) morph = liftPortrait(shot);
        await eraseScene();
      }
      activeArt = null;
    }
    opening.dataset.stage = "ready";
    clearSceneMotion();
    visionBoxes.replaceChildren();
    await Promise.all([revealCopy(), revealTerminal(portrait, morph)]);
    statsButton.hidden = false;
  } finally {
    morph?.layer.remove();
  }
}

async function revealTerminal(portrait, morph) {
  terminal.classList.add("is-present");
  const bounds = portrait?.canvas.getBoundingClientRect();
  const frame = reducedMotion.matches ? Promise.resolve() : glitchIn(terminal);
  if (morph) {
    await Promise.all([frame, settlePortrait(morph, portrait, bounds)]);
    morph.layer.remove();
  } else {
    await frame;
    if (portrait) await animate(1250, (progress) => portrait.reveal(progress));
  }
  clearSceneMotion();
  activeArt = portrait;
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

async function playIntroduction(replay = false) {
  replayButton.disabled = true;
  // The compact layout switches from a stacked terminal to the short photo scene.
  // Reserve its height during Replay so the sections below don't jump twice.
  if (replay && compactLayout.matches) opening.style.minHeight = `${opening.offsetHeight}px`;
  if (!replay) document.documentElement.dataset.opening = "playing";
  activeArt = null;
  opening.dataset.stage = "photo";
  opening.dataset.expanded = "false";
  opening.dataset.copyDone = "false";
  opening.dataset.liquid = "false";
  notes.classList.remove("is-cleared");
  for (const [node, text] of noteLines) node.textContent = text;
  copy.classList.remove("is-visible");
  terminal.classList.remove("is-present");
  bio.hidden = true;
  statsButton.hidden = true;
  statsButton.setAttribute("aria-expanded", "false");
  try {
    if (replay) {
      await animate(280, (progress) => { opening.style.opacity = String(progress); });
      opening.style.removeProperty("opacity");
    }
    await introduction();
  } catch {
    activeArt = await portraitReady;
    activeArt?.reveal(1);
    displayFinal();
    copy.classList.add("is-visible");
    opening.dataset.copyDone = "true";
    for (const [node, text] of copyLines) renderRebus(node, text, text.length);
    opening.dataset.liquid = "true";
    statsButton.hidden = false;
  } finally {
    clearSceneMotion();
    opening.style.removeProperty("opacity");
    opening.style.removeProperty("min-height");
    document.documentElement.dataset.opening = "done";
    replayButton.disabled = false;
  }
}

replayButton.hidden = false;
replayButton.addEventListener("click", async () => {
  if (replayButton.disabled || toggling) return;
  replayButton.disabled = true;
  const selection = window.getSelection();
  if (selection?.containsNode(finalCode, true)) selection.removeAllRanges();
  window.scrollTo({ top: 0, behavior: reducedMotion.matches ? "instant" : "smooth" });
  await animate(240, (progress) => { opening.style.opacity = String(1 - progress); });
  window.scrollTo({ top: 0, behavior: "instant" });
  await playIntroduction(true);
});
playIntroduction();
