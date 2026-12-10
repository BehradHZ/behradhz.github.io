"use strict";

const chronosMap = [
  "........",
  ".##..#..",
  "........",
  "S.^^^^.G",
  ".#..##..",
  "........",
  "...#....",
];
const chronosColumns = chronosMap[0].length;
const chronosTiles = chronosMap.join("");
const chronosStart = chronosTiles.indexOf("S");
const chronosGoal = chronosTiles.indexOf("G");

function chronosNeighbors(tile) {
  const column = tile % chronosColumns;
  const row = Math.floor(tile / chronosColumns);
  return [
    column + 1 < chronosColumns ? tile + 1 : -1,
    row > 0 ? tile - chronosColumns : -1,
    row + 1 < chronosMap.length ? tile + chronosColumns : -1,
    column > 0 ? tile - 1 : -1,
  ].filter((next) => next >= 0 && chronosTiles[next] !== "#");
}

function chronosTileCost(tile) {
  return chronosTiles[tile] === "^" ? 5 : 1;
}

function findChronosRoute(algorithm) {
  const frontier = [{ tile: chronosStart, priority: 0 }];
  const priorities = new Map([[chronosStart, 0]]);
  const parents = new Map();
  const weighted = algorithm === "ucs";

  while (frontier.length) {
    if (weighted) frontier.sort((a, b) => a.priority - b.priority);
    const { tile, priority } = frontier.shift();
    if (priority !== priorities.get(tile)) continue;

    if (tile === chronosGoal) {
      const path = [chronosGoal];
      while (path[0] !== chronosStart) path.unshift(parents.get(path[0]));
      return {
        path,
        steps: path.length - 1,
        cost: path.slice(1).reduce((total, step) => total + chronosTileCost(step), 0),
      };
    }

    for (const neighbor of chronosNeighbors(tile)) {
      const next = priority + (weighted ? chronosTileCost(neighbor) : 1);
      if (next >= (priorities.get(neighbor) ?? Infinity)) continue;
      priorities.set(neighbor, next);
      parents.set(neighbor, tile);
      frontier.push({ tile: neighbor, priority: next });
    }
  }

  return null;
}
