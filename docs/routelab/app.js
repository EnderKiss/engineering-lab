import { search } from "./search.js";
const $ = (s) => document.querySelector(s),
  canvas = $("canvas"),
  ctx = canvas.getContext("2d");
const W = 37,
  H = 15,
  N = W * H,
  tools = [...document.querySelectorAll("#tools button")];
let grid,
  start,
  goal,
  results,
  algorithm = 0,
  tool = 0,
  frame,
  cursor = 0,
  painting = false;
const colors = {
  Start: "#5de4bf",
  Goal: "#fc8697",
  Wall: "#647994",
  Sand: "#91683b",
  Explored: "#245382",
  Route: "#ffe58a",
};
$("#legend").innerHTML = Object.entries(colors)
  .map(([name, c]) => `<span><i style="--dot:${c}"></i>${name}</span>`)
  .join("");
function draw(count = N) {
  const result = results?.[algorithm],
    seen = new Set(result?.visited.slice(0, count)),
    path = new Set(result && count >= result.visited.length ? result.path : []);
  ctx.fillStyle = "#101a29";
  ctx.fillRect(0, 0, 1110, 450);
  for (let i = 0; i < N; i++) {
    const x = (i % W) * 30,
      y = Math.floor(i / W) * 30;
    ctx.fillStyle =
      i === start
        ? colors.Start
        : i === goal
          ? colors.Goal
          : path.has(i)
            ? colors.Route
            : grid[i] === 0
              ? colors.Wall
              : grid[i] === 5
                ? colors.Sand
                : seen.has(i)
                  ? colors.Explored
                  : "#203148";
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, 28, 28, 4);
    ctx.fill();
    if (i === start || i === goal) {
      ctx.fillStyle = "#122130";
      ctx.font = "bold 18px system-ui";
      ctx.fillText(i === start ? "S" : "G", x + 8, y + 21);
    } else if (grid[i] === 5) {
      ctx.fillStyle = seen.has(i) ? "#a5ddff" : "#ffdc9f";
      ctx.fillRect(x + 12, y + 12, 6, 6);
    }
    if (i === cursor && document.activeElement === canvas) {
      ctx.strokeStyle = "white";
      ctx.strokeRect(x + 2, y + 2, 26, 26);
    }
  }
}
function show(animate = false) {
  cancelAnimationFrame(frame);
  document.querySelectorAll("article").forEach((el, i) => {
    el.classList.toggle("active", i === algorithm);
    const r = results?.[i];
    el.querySelector("strong").textContent = r
      ? (r.path.length ? "Cost " + r.cost : "No route") +
        " · " +
        r.visited.length +
        " explored"
      : "Ready";
  });
  [$("#astar"), $("#dijkstra")].forEach((b, i) =>
    b.setAttribute("aria-pressed", i === algorithm),
  );
  if (!animate || matchMedia("(prefers-reduced-motion: reduce)").matches)
    return draw();
  let count = 0;
  function step() {
    draw((count += 6));
    if (count < results[algorithm].visited.length)
      frame = requestAnimationFrame(step);
  }
  step();
}
function run(animate = true) {
  results = [true, false].map((mode) => search(grid, W, start, goal, mode));
  show(animate);
}
function reset(example) {
  grid = Array(N).fill(1);
  start = W * 7 + 3;
  goal = W * 7 + 33;
  if (example) {
    for (let y = 0; y < H; y++) {
      if (y !== 3 && y !== 13) grid[y * W + 10] = 0;
      if (y > 1 && y < 11) grid[y * W + 19] = 0;
      if (y !== 5 && y !== 12) grid[y * W + 27] = 0;
      if (y > 1 && y < 7) grid.fill(5, y * W + 13, y * W + 17);
    }
    grid.fill(0, W * 9 + 4, W * 9 + 10);
    grid.fill(0, W * 10 + 20, W * 10 + 24);
    run(false);
  } else {
    results = null;
    show();
  }
}
function paint(i) {
  cursor = i;
  if (i === start || i === goal) return draw();
  if (tool < 3) grid[i] = [0, 5, 1][tool];
  else {
    grid[i] = 1;
    if (tool === 3) start = i;
    else goal = i;
  }
  results = null;
  show();
}
function point(e) {
  const r = canvas.getBoundingClientRect(),
    x = Math.floor(((e.clientX - r.left) * W) / r.width),
    y = Math.floor(((e.clientY - r.top) * H) / r.height);
  if (x >= 0 && x < W && y >= 0 && y < H) paint(y * W + x);
}
canvas.onpointerdown = (e) => {
  canvas.setPointerCapture(e.pointerId);
  painting = true;
  point(e);
};
canvas.onpointermove = (e) => {
  if (painting) point(e);
};
canvas.onlostpointercapture = () => (painting = false);
canvas.onkeydown = (e) => {
  const delta = {
    ArrowUp: -W,
    ArrowDown: W,
    ArrowLeft: -1,
    ArrowRight: 1,
    " ": 0,
  }[e.key];
  if (delta === undefined) return;
  e.preventDefault();
  if (!delta) return paint(cursor);
  if (
    (delta === 1 && cursor % W === W - 1) ||
    (delta === -1 && cursor % W === 0)
  )
    return;
  if (cursor + delta >= 0 && cursor + delta < N) cursor += delta;
  draw();
};
canvas.onblur = canvas.onfocus = () => draw();
tools.forEach(
  (b, i) =>
    (b.onclick = () => {
      tool = i;
      tools.forEach((el, j) => el.setAttribute("aria-pressed", j === i));
    }),
);
tools[0].click();
$("#run").onclick = () => run();
$("#astar").onclick = () => {
  algorithm = 0;
  show();
};
$("#dijkstra").onclick = () => {
  algorithm = 1;
  show();
};
$("#reset").onclick = () => reset(true);
$("#clear").onclick = () => reset(false);
reset(true);
