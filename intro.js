"use strict";

const opening = document.querySelector("[data-intro]");
const stagePhoto = opening.querySelector(".intro-original");
const scene = opening.querySelector(".intro-scene");
const scanArt = scene.querySelector(".scan-ascii");
const stack = scene.querySelector(".ascii-stack");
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
const plainCode = document.querySelector('[data-art-source="120"]').content.textContent;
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
const layerLayout = [
  { key: "sky", label: "SKY", depth: -230, wide: [.180, .65, .210, .48], narrow: [.24, .78, .42, .158] },
  { key: "forest", label: "TREES", depth: -85, wide: [.397, .55, .204, .48], narrow: [.40, .59, .42, .158] },
  { key: "guardrail", label: "GUARDRAIL", depth: 70, wide: [.607, .45, .193, .41], narrow: [.60, .395, .42, .145] },
  { key: "person", label: "PERSON", depth: 205, wide: [.817, .35, .193, .52], narrow: [.77, .20, .35, .19] },
];
const layerTilt = "rotateY(28deg)";
const glyphTiming = [
  [0, 770], [120, 620], [180, 1030], [25, 830],
  [165, 790], [260, 625], [95, 925], [310, 750],
];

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

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function renderAsciiLayer({ text, rgb }, columns, rows, crop) {
  const lines = text.split("\n");
  const colors = atob(rgb);
  if (lines.length !== rows || lines.some((line) => line.length !== columns)) {
    throw new Error("ASCII layer dimensions do not match the scene");
  }

  let left = crop ? columns : 0;
  let right = crop ? 0 : columns;
  let top = crop ? rows : 0;
  let bottom = crop ? 0 : rows;
  for (const [y, line] of lines.entries()) {
    for (let x = 0; x < columns; x++) {
      if (line[x] === " ") continue;
      left = Math.min(left, x);
      right = Math.max(right, x + 1);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y + 1);
    }
  }
  if (left >= right || top >= bottom) throw new Error("Empty ASCII layer");

  const cellWidth = 8;
  const cellHeight = (columns * cellWidth) / (rows * 2);
  const canvas = makeCanvas((right - left) * cellWidth, Math.ceil((bottom - top) * cellHeight));
  const ctx = canvas.getContext("2d");
  ctx.font = '12px "IBM Plex Mono", monospace';
  ctx.textAlign = "center";
  let offset = 0;
  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const glyph = lines[y][x];
      if (glyph === " ") continue;
      // The packed asset stores one RGB triplet for each non-space cell, in reading order.
      const channel = () => {
        const color = colors.charCodeAt(offset++);
        return Math.round(crop ? color * .8 + 50 : color * .87 + 30);
      };
      ctx.fillStyle = `rgb(${channel()} ${channel()} ${channel()})`;
      ctx.fillText(glyph, (x - left + .5) * cellWidth, (y - top + .8) * cellHeight);
    }
  }
  if (offset !== colors.length) throw new Error("ASCII palette does not match the glyphs");
  return { canvas, left, top, right, bottom, lines: lines.slice(top, bottom).map((line) => line.slice(left, right)) };
}

function sliceLayer(canvas, count) {
  return Array.from({ length: count }, (_, index) => {
    const top = Math.floor(index * canvas.height / count);
    const height = Math.floor((index + 1) * canvas.height / count) - top;
    const strip = makeCanvas(canvas.width, height);
    strip.className = "ascii-slice";
    strip.style.top = `${100 * top / canvas.height}%`;
    strip.style.height = `${100 * height / canvas.height}%`;
    strip.getContext("2d").drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
    return { strip, top, height };
  });
}

async function prepareAsciiScene() {
  const response = await fetch("assets/intro-ascii.json");
  if (!response.ok) throw new Error("ASCII scene unavailable");
  const { columns, rows, layers } = await response.json();
  await document.fonts.load('12px "IBM Plex Mono"').catch(() => {});

  const full = renderAsciiLayer(layers.full, columns, rows, false).canvas;
  full.className = "stack-full";
  scanArt.width = full.width;
  scanArt.height = full.height;
  scanArt.getContext("2d").drawImage(full, 0, 0);
  stack.append(full);

  const segments = layerLayout.map((layout) => {
    const { key, label } = layout;
    const art = renderAsciiLayer(layers[key], columns, rows, true);
    const wrapper = document.createElement("div");
    wrapper.className = "ascii-segment";
    wrapper.dataset.layer = key;
    Object.assign(wrapper.style, {
      left: `${100 * art.left / columns}%`,
      top: `${100 * art.top / rows}%`,
      width: `${100 * (art.right - art.left) / columns}%`,
      height: `${100 * (art.bottom - art.top) / rows}%`,
    });
    const bounds = document.createElement("div");
    bounds.className = "ascii-bounds";
    const tag = document.createElement("span");
    tag.dataset.label = label;
    bounds.append(tag);
    const slices = key === "person" ? [] : sliceLayer(art.canvas, 6);
    wrapper.append(art.canvas, ...slices.map(({ strip }) => strip), bounds);
    return { ...layout, ...art, wrapper, bounds, slices };
  });
  stack.append(...segments.map(({ wrapper }) => wrapper));

  const person = segments.find(({ key }) => key === "person");
  const portrait = makeCanvas(person.canvas.width, person.canvas.height);
  portrait.className = "terminal-portrait";
  portrait.setAttribute("aria-hidden", "true");
  portrait.getContext("2d").drawImage(person.canvas, 0, 0);
  slot.prepend(portrait);
  finalCode.textContent = person.lines.join("\n");
  finalCode.classList.add("is-selection-layer", "is-person-code");
  const transfer = makeCanvas(1, 1);
  transfer.className = "ascii-transfer";
  transfer.setAttribute("aria-hidden", "true");
  scene.append(transfer);
  return { full, segments, person, transfer };
}

const artReady = prepareAsciiScene().catch(() => {
  finalCode.textContent = plainCode;
  fallbackArt.hidden = false;
  finalCode.classList.add("is-selection-layer");
  return null;
});

function layerPose(x, y, z, scale, tilt = "", anchor = { x: 0, y: 0 }) {
  return `translate3d(${x}px, ${y}px, ${z}px) ${tilt} scale(${scale}) translate(${anchor.x}px, ${anchor.y}px)`;
}

function placeLayers(segments, viewport, width) {
  const viewCenterX = viewport.left + viewport.width / 2;
  const viewCenterY = viewport.top + viewport.height / 2;
  const narrow = viewport.width / viewport.height < 1.15;
  const perspective = parseFloat(getComputedStyle(scene).perspective);

  // One world-space scale for the entire scene. Depth still projects naturally.
  const layout = segments.map((segment) => {
    const [centerX, centerY, maxWidth, maxHeight] = narrow ? segment.narrow : segment.wide;
    const { wrapper, depth } = segment;
    const boxWidth = parseFloat(wrapper.style.width) * width / 100;
    const boxHeight = parseFloat(wrapper.style.height) * (width / 2) / 100;
    const z = depth * Math.min(1, width / 720);
    const projection = perspective / (perspective - z);
    return {
      segment, centerX, centerY, boxWidth, boxHeight, z, projection,
      fit: Math.min(maxWidth * viewport.width / boxWidth, maxHeight * viewport.height / boxHeight) / projection,
    };
  });
  const scale = Math.min(...layout.map(({ fit }) => fit));

  for (const { segment, centerX, centerY, boxWidth, boxHeight, z, projection } of layout) {
    const { wrapper, bounds } = segment;
    const label = bounds.firstElementChild;
    const targetX = viewport.left + centerX * viewport.width;
    const targetY = viewport.top + centerY * viewport.height;
    const originX = width / 2 - parseFloat(wrapper.style.left) * width / 100;
    const originY = width / 4 - parseFloat(wrapper.style.top) * width / 200;
    wrapper.style.transformOrigin = `${originX}px ${originY}px`;
    segment.anchor = { x: originX - boxWidth / 2, y: originY - boxHeight / 2 };
    let x = (targetX - viewCenterX) / projection;
    let y = (targetY - viewCenterY) / projection;

    // Center the projected glyph box together with its label.
    label.style.scale = String(1 / (projection * scale));
    for (let pass = 0; pass < 2; pass++) {
      wrapper.style.transform = layerPose(x, y, z, scale, layerTilt, segment.anchor);
      const glyphRect = bounds.getBoundingClientRect();
      const labelRect = label.getBoundingClientRect();
      const left = Math.min(glyphRect.left, labelRect.left);
      const right = Math.max(glyphRect.right, labelRect.right);
      const top = Math.min(glyphRect.top, labelRect.top);
      const bottom = Math.max(glyphRect.bottom, labelRect.bottom);
      x += (targetX - (left + right) / 2) / projection;
      y += (targetY - (top + bottom) / 2) / projection;
    }
    wrapper.style.removeProperty("transform");
    segment.pose = layerPose(x, y, z, scale, layerTilt, segment.anchor);
  }
}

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

function glitchRemoval({ canvas, bounds, slices }, delay) {
  const parts = slices.map(({ strip }, index) => {
    const direction = index % 2 ? -1 : 1;
    const travel = direction * (16 + index * 3);
    return sceneMotion(strip, [
      { opacity: 0, translate: "0", offset: 0 },
      { opacity: 1, translate: `${travel}% 0`, offset: .19 },
      { opacity: 1, translate: `${-travel * .65}% 0`, offset: .40 },
      { opacity: index % 2 ? .2 : .95, translate: `${travel * 1.2}% 0`, offset: .62 },
      { opacity: index % 2 ? .95 : 0, translate: `${travel * 1.65}% 0`, offset: .78 },
      { opacity: 0, translate: `${travel * 1.9}% 0`, offset: 1 },
    ].map((frame) => ({ ...frame, easing: "steps(1, end)" })), 460, {
      delay: delay + index * 19, easing: "linear", fill: "forwards",
    });
  });
  const dropout = [{ opacity: 1 }, { opacity: 0 }];
  return Promise.all([
    ...parts,
    sceneMotion(canvas, dropout, 125, { delay, easing: "steps(1, end)", fill: "forwards" }),
    sceneMotion(bounds, [
      { opacity: 1, offset: 0 }, { opacity: .14, offset: .34 },
      { opacity: .7, offset: .63 }, { opacity: 0, offset: 1 },
    ].map((frame) => ({ ...frame, easing: "steps(1, end)" })), 230, {
      delay, easing: "linear", fill: "forwards",
    }),
  ]);
}

function portraitGlyphs(person, viewport) {
  const { canvas, lines, wrapper } = person;
  const style = getComputedStyle(wrapper);
  const [originX, originY] = style.transformOrigin.split(" ").map(parseFloat);
  const transform = new DOMMatrixReadOnly(style.transform);
  const perspective = parseFloat(getComputedStyle(scene).perspective);
  const xRatio = parseFloat(style.width) / canvas.width;
  const yRatio = parseFloat(style.height) / canvas.height;
  const cellWidth = canvas.width / lines[0].length;
  const cellHeight = canvas.height / lines.length;
  const glyphs = [];

  for (const [row, line] of lines.entries()) {
    const band = Math.floor(row * glyphTiming.length / lines.length);
    const [delay, duration] = glyphTiming[band];
    const y = Math.floor(row * cellHeight);
    const height = Math.floor((row + 1) * cellHeight) - y;
    for (let column = 0; column < line.length; column++) {
      if (line[column] === " ") continue;
      const x = column * cellWidth;
      const point = transform.transformPoint({
        x: (x + cellWidth / 2) * xRatio - originX,
        y: (y + height / 2) * yRatio - originY,
      });
      const project = perspective / (perspective - point.z);
      glyphs.push({
        x, y, width: cellWidth, height, band,
        fromX: viewport.width / 2 + point.x * project,
        fromY: viewport.height / 2 + point.y * project,
        fromWidth: cellWidth * xRatio * project,
        fromHeight: height * yRatio * project,
        delay: delay + ((column * 13 + row * 7) % 103),
        duration: duration + ((column * 5 + row * 19) % 91),
        arrived: false,
      });
    }
  }
  return glyphs;
}

async function flyPortraitGlyphs(person, transfer) {
  const viewport = scene.getBoundingClientRect();
  const destination = slot.getBoundingClientRect();
  const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
  transfer.width = Math.ceil(viewport.width * ratio);
  transfer.height = Math.ceil(viewport.height * ratio);
  const ctx = transfer.getContext("2d");
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  const source = person.canvas;
  const assembled = makeCanvas(source.width, source.height);
  const settled = assembled.getContext("2d");
  const scale = Math.min(destination.width / source.width, destination.height / source.height);
  const artWidth = source.width * scale;
  const artHeight = source.height * scale;
  const artLeft = destination.left - viewport.left + (destination.width - artWidth) / 2;
  const artTop = destination.top - viewport.top + (destination.height - artHeight) / 2;
  const glyphs = portraitGlyphs(person, viewport);
  const length = Math.max(...glyphs.map(({ delay, duration }) => delay + duration)) + 25;

  await Promise.all([
    sceneMotion(source, [{ opacity: 1 }, { opacity: 0 }], 105),
    animate(length, (progress) => {
      const elapsed = progress * length;
      ctx.clearRect(0, 0, viewport.width, viewport.height);
      for (const glyph of glyphs) {
        if (glyph.arrived) continue;
        const { x, y, width, height, band, delay, duration, fromX, fromY, fromWidth, fromHeight } = glyph;
        const t = Math.max(0, (elapsed - delay) / duration);
        if (t >= 1) {
          settled.drawImage(source, x, y, width, height, x, y, width, height);
          glyph.arrived = true;
          continue;
        }
        const move = t * t * (3 - 2 * t);
        const arc = Math.sin(t * Math.PI);
        const destX = artLeft + (x + width / 2) * scale;
        const destY = artTop + (y + height / 2) * scale;
        const drawX = fromX + (destX - fromX) * move - arc * (20 + band * 5);
        const drawY = fromY + (destY - fromY) * move - arc * (26 - band * 5);
        const drawWidth = fromWidth + (width * scale - fromWidth) * move + arc * 1.4;
        const drawHeight = fromHeight + (height * scale - fromHeight) * move + arc * 2;
        ctx.globalAlpha = t === 0 ? Math.min(1, elapsed / 90) : 1;
        ctx.drawImage(source, x, y, width, height, drawX - drawWidth / 2, drawY - drawHeight / 2, drawWidth, drawHeight);
      }
      ctx.globalAlpha = 1;
      ctx.drawImage(assembled, artLeft, artTop, artWidth, artHeight);
    }),
  ]);
}

async function landPortrait(person, transfer) {
  opening.dataset.stage = "flight";
  terminal.classList.add("is-present");
  await Promise.all([
    flyPortraitGlyphs(person, transfer),
    sceneMotion(person.bounds, [{ opacity: 1 }, { opacity: 0 }], 245),
    sceneMotion(terminal, [
      { opacity: 0, translate: "0", clipPath: "inset(48% -14px 48% -14px)", offset: 0 },
      { opacity: .9, translate: "-10px 0", clipPath: "inset(13% -14px 72% -14px)", offset: .12, easing: "steps(1, end)" },
      { opacity: 1, translate: "8px 0", clipPath: "inset(66% -14px 16% -14px)", offset: .27, easing: "steps(1, end)" },
      { opacity: .5, translate: "-5px 0", clipPath: "inset(29% -14px 38% -14px)", offset: .39, easing: "steps(1, end)" },
      { opacity: 1, translate: "3px 0", clipPath: "inset(7% -14px 10% -14px)", offset: .51 },
      { opacity: 1, translate: "0", clipPath: "inset(-12px)", offset: 1 },
    ], 480, { delay: 95, easing: "linear" }),
  ]);
}

async function separateLayers({ full, segments, person, transfer }) {
  const viewport = scene.getBoundingClientRect();
  const image = plane.getBoundingClientRect();
  const width = Math.min(viewport.width * .76, viewport.height * 1.24, 1060);
  stack.style.width = `${width}px`;
  placeLayers(segments, viewport, width);

  const startPose = layerPose(
    image.left + image.width / 2 - (viewport.left + viewport.width / 2),
    image.top + image.height / 2 - (viewport.top + viewport.height / 2),
    0, image.width / width, "rotateX(0deg) rotateY(0deg) rotateZ(0deg)",
  );
  const liftedPose = layerPose(viewport.width * .145, -viewport.height * .13, 0, .86, layerTilt);
  opening.dataset.stage = "tilt";
  await sceneMotion(full, [{ transform: startPose }, { transform: liftedPose }], 790);
  if (reducedMotion.matches) return;
  opening.dataset.stage = "layers";
  for (const { wrapper } of segments) wrapper.style.transform = liftedPose;
  const showLayers = Promise.all([
    sceneMotion(full, [{ opacity: 1 }, { opacity: 0 }], 220),
    ...segments.map(({ wrapper }) => sceneMotion(wrapper, [{ opacity: 0 }, { opacity: 1 }], 220)),
  ]);

  const peel = ({ wrapper, bounds, pose }) => Promise.all([
    sceneMotion(wrapper, [{ transform: liftedPose }, { transform: pose }], 470),
    sceneMotion(bounds, [{ opacity: 0 }, { opacity: 1 }], 240, { delay: 150 }),
  ]);
  const [sky, forest, guardrail] = segments;
  try {
    await Promise.all([showLayers, peel(sky)]);
    if (reducedMotion.matches) return;
    await peel(forest);
    if (reducedMotion.matches) return;
    await Promise.all([peel(guardrail), peel(person)]);
  } finally {
    for (const { wrapper } of segments) wrapper.style.removeProperty("transform");
  }
  await wait(630);
  if (reducedMotion.matches) return;
  opening.dataset.stage = "glitch";
  await Promise.all(segments.filter((segment) => segment !== person).map((segment, i) => glitchRemoval(segment, i * 105)));
  if (!reducedMotion.matches) await landPortrait(person, transfer);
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
}

async function introduction() {
  const [art, photoReady] = await Promise.all([artReady, stagePhoto.decode().then(() => true, () => false)]);
  if (art && photoReady && !reducedMotion.matches) {
    await scanPhoto();
    if (!reducedMotion.matches) await separateLayers(art);
  }
  displayFinal();
  clearSceneMotion();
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

async function playIntroduction(replay = false) {
  replayButton.disabled = true;
  // The compact layout switches from a stacked terminal to the short photo scene.
  // Reserve its height during Replay so the sections below don't jump twice.
  if (replay && compactLayout.matches) opening.style.minHeight = `${opening.offsetHeight}px`;
  if (!replay) document.documentElement.dataset.opening = "playing";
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
