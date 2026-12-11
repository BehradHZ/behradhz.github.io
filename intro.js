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
const compactLayout = matchMedia("(max-width: 48rem), (max-height: 34rem) and (hover: none) and (pointer: coarse)");
const replayButton = document.querySelector("[data-replay]");
let toggling = false;
let paintPortal;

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
  await document.fonts.load('400 14px "IBM Plex Mono"').catch(() => {});
  const canvas = document.createElement("canvas");
  const width = 8.4;
  const height = 13.45;
  canvas.width = Math.ceil(120 * width);
  canvas.height = Math.ceil(102 * height);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const font = '400 14px "IBM Plex Mono", monospace';
  const columns = Array.from({ length: 120 }, () => []);
  let row = 0;
  let col = 0;
  for (const run of glyphs.childNodes) {
    const color = run instanceof HTMLElement ? run.style.color : "#b1b8c5";
    const lines = run.textContent.split("\n");
    for (const [index, text] of lines.entries()) {
      if (index) {
        row++;
        col = 0;
      }
      for (let i = 0; i < text.length; i++) {
        const char = text[i];
        if (char === " ") continue;
        const column = col + i;
        const delay = .06 + ((row * 17 + column * 13) % 9) * .035;
        columns[column]?.push({ char, color, y: row * height + 10.8, delay });
      }
      col += text.length;
    }
  }
  const settled = document.createElement("canvas");
  settled.width = canvas.width;
  settled.height = canvas.height;
  const settledContext = settled.getContext("2d");
  if (!settledContext) return;
  settledContext.font = font;
  ctx.font = font;
  function drawGlyph(context, glyph, x) {
    context.fillStyle = glyph.color;
    context.fillText(glyph.char, x, glyph.y);
  }
  columns.forEach((column, i) => {
    for (const glyph of column) drawGlyph(settledContext, glyph, i * width);
  });

  const movingArt = flight.querySelector(".flight-ascii .flight-sprite");
  movingArt.replaceChildren(canvas);
  paintPortal = (edgeFraction, settling) => {
    const progressAtEdge = edgeFraction * canvas.width;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (progressAtEdge >= canvas.width) return;
    const span = 17 * width;
    const strength = settling * settling * (3 - 2 * settling);
    if (strength === 0 || progressAtEdge + span <= 0) {
      ctx.drawImage(settled, 0, 0);
      return;
    }

    // Keep the settled columns cached. The columns near the gate emerge with individual delays.
    const first = Math.max(0, Math.ceil(progressAtEdge / width));
    const last = Math.min(columns.length, Math.ceil((progressAtEdge + span) / width));
    const settledX = Math.min(canvas.width, Math.round(last * width));
    if (settledX < canvas.width) {
      const rest = canvas.width - settledX;
      ctx.drawImage(settled, settledX, 0, rest, canvas.height, settledX, 0, rest, canvas.height);
    }
    for (let i = first; i < last; i++) {
      const distance = i * width - progressAtEdge;
      for (const glyph of columns[i]) {
        // Each character has its own release point. Start slowly, accelerate,
        // then converge continuously onto the cached, correctly spaced glyph.
        const t = Math.max(0, Math.min(1, distance / span));
        const u = Math.max(0, (t - glyph.delay) / (1 - glyph.delay));
        const eased = u * u * (2 - u);
        const x = i * width + (span * eased - distance) * strength;
        ctx.globalAlpha = 1 - strength * (1 - Math.min(1, u * 12));
        if (ctx.globalAlpha > 0) drawGlyph(ctx, glyph, x);
        ctx.globalAlpha = 1;
      }
    }
  };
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

function fly(from, to, referenceWidth, duration, onFrame) {
  return animate(duration, (progress) => {
    const pose = {
      x: from.x + (to.x - from.x) * progress,
      y: from.y + (to.y - from.y) * progress,
      width: from.width + (to.width - from.width) * progress,
    };
    const transform = flightPose(pose, referenceWidth);
    for (const sprite of sprites) sprite.style.transform = transform;
    sprites[0].style.filter = `blur(${Math.sin(Math.PI * progress) * .85}px)`;
    onFrame?.(pose, progress);
  });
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
  if (end.width <= 0 || edge <= 12) return;
  const windupWidth = Math.min(end.width, edge - 12);
  const windup = {
    x: edge - windupWidth - 12,
    y: end.y + (end.width - windupWidth) / (72 / 98) / 2,
    width: windupWidth,
  };
  for (const sprite of sprites) {
    sprite.style.width = end.width + "px";
    sprite.style.transform = flightPose(start, end.width);
  }
  // Reset the moving canvas before it can become visible (including on Replay).
  paintPortal?.(1, 1);
  opening.dataset.stage = "flight";
  terminal.classList.add("is-present");
  await fly(start, windup, end.width, 250);
  if (compactLayout.matches || reducedMotion.matches) return;
  flight.style.setProperty("--gate-edge", edge + "px");
  flight.classList.add("is-crossing");
  await fly(windup, end, end.width, 950, (pose, progress) => {
    paintPortal?.((edge - pose.x) / pose.width, Math.min(1, (1 - progress) * 5));
  });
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
      // Keep the scanned scene visible until the mask and ASCII renderer are ready.
      // No network/font wait is allowed between isolation and the portal flight.
      await Promise.all([stageMask.decode().catch(() => {}), artReady]);
      opening.dataset.stage = "cut";
      for (const target of targets) target.classList.add("is-hit");
      await wait(130);
      opening.dataset.stage = "isolated";
      for (const target of targets) target.classList.remove("is-seen", "is-hit");
      if (!compactLayout.matches && !reducedMotion.matches) {
        await carryPortrait();
      }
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
  flight.classList.remove("is-crossing");
  copy.classList.remove("is-visible");
  terminal.classList.remove("is-present", "is-hit");
  for (const target of targets) target.classList.remove("is-seen", "is-hit");
  flight.style.removeProperty("--gate-edge");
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
  if (compactLayout.matches) window.scrollTo({ top: 0, behavior: "instant" });
  await playIntroduction(true);
});
playIntroduction();
