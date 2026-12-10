"use strict";

const projects = {
  symbol: {
    title: "symbol-art",
    type: "Image processing / Python",
    summary: "symbol-art converts images into ASCII art with a font-aware renderer. It runs locally from a terminal-style web interface or the command line.",
    repository: "symbol-art",
  },
  player: {
    title: "Meowzix",
    type: "Android / Media3",
    summary: "Meowzix brings device audio and Telegram tracks into one Android library. It supports offline downloads, background playback, and an editable playback queue.",
    repository: "meowzix",
  },
  chronos: {
    title: "Chronos World",
    type: "AI coursework / Python",
    summary: "A university project using simulated environments to explore graph search, adversarial play, constraint satisfaction, and reinforcement learning. The small browser demo below illustrates one of the project’s search ideas.",
    repository: "Chronos-World",
  },
};

function renderRoute(board, route, isMiniature = false) {
  const path = new Set(route.path);
  const cells = [...chronosTiles].map((tile, index) => {
    const cell = document.createElement("span");
    if (tile === "#") cell.className = "wall";
    if (tile === "^") cell.className = "rough";
    if (path.has(index)) cell.className = "path";
    if (tile === "S" || tile === "G") {
      cell.className = "endpoint";
      if (!isMiniature) cell.textContent = tile;
    }
    return cell;
  });
  board.replaceChildren(...cells);
}

renderRoute(document.querySelector(".mini-grid"), findChronosRoute("ucs"), true);

function setupRouteDemo(demo) {
  const board = demo.querySelector(".route-board");
  const result = demo.querySelector(".route-result");
  const buttons = [...demo.querySelectorAll("[data-algorithm]")];

  function select(algorithm) {
    const route = findChronosRoute(algorithm);
    renderRoute(board, route);
    result.textContent = route.steps + " steps · Total cost " + route.cost;
    for (const button of buttons) {
      button.setAttribute("aria-pressed", String(button.dataset.algorithm === algorithm));
    }
  }

  for (const button of buttons) {
    button.addEventListener("click", () => select(button.dataset.algorithm));
  }
  select("bfs");
}

const dialog = document.querySelector("#project-dialog");
const detail = document.querySelector("#detail-demo");
document.querySelector(".dialog-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});

for (const link of document.querySelectorAll("[data-project]")) {
  link.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (typeof dialog.showModal !== "function") return;

    event.preventDefault();
    const key = link.dataset.project;
    const project = projects[key];
    document.querySelector("#detail-type").textContent = project.type;
    document.querySelector("#detail-title").textContent = project.title;
    document.querySelector("#detail-description").textContent = project.summary;
    document.querySelector("#detail-repository").href = "https://github.com/BehradHZ/" + project.repository;
    detail.replaceChildren(document.querySelector("#demo-" + key).content.cloneNode(true));
    if (key === "chronos") setupRouteDemo(detail);
    dialog.showModal();
  });
}
