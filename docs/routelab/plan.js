import { search } from "./search.js";

// Cache directed paths, since the cost of entering a cell depends on its terrain.
export function plan(grid, width, start, goal, stops, astar, optimize) {
  if (stops.length > 6) throw Error("At most six stops.");
  const legs = new Map();
  function leg(from, to) {
    const key = from + ":" + to;
    if (!legs.has(key)) legs.set(key, search(grid,width,from,to,astar));
    return legs.get(key);
  }
  const memo = new Map();
  function best(from, remaining) {
    const key = [from,...remaining].join(",");
    if (memo.has(key)) return memo.get(key);
    if (!remaining.length) return {cost:leg(from,goal).cost, order:[goal]};
    let result;
    for (const next of remaining) {
      const tail = best(next,remaining.filter(i => i !== next));
      const cost = leg(from,next).cost + tail.cost;
      if (!result || cost < result.cost) result = {cost, order:[next,...tail.order]};
      if (!optimize) break;
    }
    memo.set(key,result);
    return result;
  }
  const {cost, order} = best(start,stops);
  const path = [start], visited = [];
  let from = start;
  for (const to of order) {
    const part = leg(from,to);
    visited.push(...part.visited);
    if (!part.path.length) return {path:[], cost, visited, order:[]};
    path.push(...part.path.slice(1));
    from = to;
  }
  return {path, cost, visited, order:order.slice(0,-1)};
}

export function readMap(value, size) {
  const [cells, a, b, ...points] = value.split(".");
  if (cells.length !== size || /[^015]/.test(cells) || points.length > 6 ||
    ![a,b,...points].every(p => /^(0|[1-9]\d*)$/.test(p) && cells[p] === "1") ||
    new Set([a,b,...points]).size !== points.length+2) throw Error("Invalid map link.");
  return {grid:Array.from(cells,Number),start:Number(a),goal:Number(b),stops:points.map(Number)};
}
