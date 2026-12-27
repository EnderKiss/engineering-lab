import { plan, readMap } from "./plan.js";
const $ = (s) => document.querySelector(s),
  canvas = $("canvas"),
  ctx = canvas.getContext("2d");
const W = 37,
  H = 15,
  N = W * H,
  tools = [...document.querySelectorAll("#tools button")];
let stops = [], grid,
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
  Stop: "#c0a1ff",
  Wall: "#737881",
  Sand: "#996436",
  Explored: "#40487d",
  Route: "#d0fc52",
};
$("#legend").innerHTML = Object.entries(colors)
  .map(([name, c]) => `<span><i style="--dot:${c}"></i>${name}</span>`)
  .join("");
function draw(count = Infinity) {
  const result = results?.[algorithm],
    seen = new Set(result?.visited.slice(0, count)),
    path = new Set(result && count >= result.visited.length ? result.path : []);
  ctx.fillStyle = "#131417";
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
            ? "#394824"
            : grid[i] === 0
              ? colors.Wall
              : grid[i] === 5
                ? colors.Sand
                : seen.has(i)
                  ? colors.Explored
                  : "#25272c";
    if (stops.includes(i)) ctx.fillStyle = colors.Stop;
    ctx.beginPath();
    ctx.roundRect(x + 1, y + 1, 28, 28, 2);
    ctx.fill();
    if (i === start || i === goal || stops.includes(i)) {
      ctx.fillStyle = "#122130";
      ctx.font = "bold 18px system-ui";
      ctx.fillText(i === start ? "S" : i === goal ? "G" : String(stops.indexOf(i)+1), x + 8, y + 21);
    } else if (grid[i] === 5) {
      ctx.fillStyle = seen.has(i) ? "#a5ddff" : "#ffdc9f";
      ctx.fillRect(x + 12, y + 12, 6, 6);
    }
    if (path.has(i) && !stops.includes(i) && i !== start && i !== goal) {
      ctx.fillStyle = colors.Route;
      ctx.beginPath();
      ctx.arc(x+15,y+15,4,0,Math.PI*2);
      ctx.fill();
    }
    if (i === cursor && document.activeElement === canvas) {
      ctx.strokeStyle = "white";
      ctx.strokeRect(x + 2, y + 2, 26, 26);
    }
  }
  if (path.size) {
    ctx.beginPath();
    for (let j=1; j<result.path.length; j++) {
      const a = result.path[j-1], b = result.path[j];
      const dx = Math.sign(b%W-a%W), dy = Math.sign(Math.floor(b/W)-Math.floor(a/W));
      const inset = i => i===start || i===goal || stops.includes(i) ? 14 : 0;
      ctx.moveTo(a%W*30+15+dx*inset(a), Math.floor(a/W)*30+15+dy*inset(a));
      ctx.lineTo(b%W*30+15-dx*inset(b), Math.floor(b/W)*30+15-dy*inset(b));
    }
    ctx.lineWidth = 4;
    ctx.strokeStyle = colors.Route;
    ctx.stroke();
    ctx.lineWidth = 1;
  }
}
function show(animate = false) {
  cancelAnimationFrame(frame);
  const route = results?.[algorithm];
  $("#itinerary").textContent = !route ? stops.length + "/6 stops · Run to update" :
    !route.path.length ? "Unreachable stop or goal. Try erasing a wall." :
    ["Start", ...route.order.map(i => "Stop " + (stops.indexOf(i)+1)), "Goal"].join(" → ") +
      " · " + (route.path.length-1) + " steps";
  document.querySelectorAll("article").forEach((el, i) => {
    el.classList.toggle("active", i === algorithm);
    const r = results?.[i];
    const max = results ? Math.max(1,...results.map(x => x.visited.length)) : 1;
    el.querySelector("i").style.width = (r ? 100*r.visited.length/max : 0) + "%";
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
  results = [true, false].map((mode) => plan(grid, W, start, goal, stops, mode, $("#optimize").checked));
  show(animate);
}
function reset(example) {
  stops = [];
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
const snapshots = [];
function remember() {
  snapshots.push({grid:grid.slice(),start,goal,stops:stops.slice()});
  if (snapshots.length>50) snapshots.shift();
  $("#undo").disabled = false;
}
$("#undo").onclick = () => {
  if (!snapshots.length) return;
  ({grid,start,goal,stops}=snapshots.pop());
  $("#undo").disabled = !snapshots.length;
  run(false);
};
const viewport = $("#viewport"), pan = $("#pan input");
pan.oninput = () => {
  viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) * pan.value / 100;
};
viewport.onscroll = () => {
  pan.value = 100 * viewport.scrollLeft / Math.max(1, viewport.scrollWidth - viewport.clientWidth);
};
$("#zoom").onclick = () => {
  const zoom = $("#viewport").classList.toggle("zoomed");
  $("#zoom").setAttribute("aria-pressed",zoom);
  $("#zoom").lastChild.textContent = zoom ? "Fit" : "Zoom";
  $("#pan").hidden = !zoom;
  pan.value = 0;
  viewport.scrollLeft = 0;
};
function paint(i) {
  cursor = i;
  if (i === start || i === goal) return draw();
  if (tool === 5) {
    if (stops.includes(i)) return;
    if (stops.length >= 6) {
      $("#itinerary").textContent = "Maximum six stops. Use Erase to remove a stop.";
      return;
    }
    stops.push(i);
    grid[i] = 1;
  } else {
    stops = stops.filter(point => point !== i);
    if (tool < 3) grid[i] = [0, 5, 1][tool];
    else {
      grid[i] = 1;
      if (tool === 3) start = i;
      else goal = i;
    }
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
  if (!e.isPrimary || e.button !== 0) return;
  remember();
  canvas.setPointerCapture(e.pointerId);
  painting = tool !== 5;
  point(e);
};
canvas.onpointermove = (e) => {
  if (painting && e.isPrimary) point(e);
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
  if (!delta) { remember(); return paint(cursor); }
  if (
    (delta === 1 && cursor % W === W - 1) ||
    (delta === -1 && cursor % W === 0)
  )
    return;
  if (cursor + delta >= 0 && cursor + delta < N) cursor += delta;
  const port = $("#viewport");
  const cell = canvas.clientWidth/W, x = (cursor%W)*cell;
  if (x<port.scrollLeft) port.scrollLeft=x;
  if (x+cell+12>port.scrollLeft+port.clientWidth) port.scrollLeft=x+cell+12-port.clientWidth;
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
$("#reset").onclick = () => { remember(); reset(true); };
$("#clear").onclick = () => { remember(); reset(false); };
$("#optimize").onchange = () => run(false);
$("#share").onclick = async () => {
  const url = new URL(location.href);
  url.hash = [grid.join(""),start,goal,...stops].join(".");
  url.searchParams.set("order", $("#optimize").checked ? "best" : "fixed");
  try {
    await navigator.clipboard.writeText(url.href);
    $("#share").textContent = "Copied!";
    setTimeout(() => $("#share").textContent = "Copy map link", 1600);
  } catch { prompt("Copy map link",url.href); }
};
if (location.hash) {
  try {
    ({grid,start,goal,stops} = readMap(location.hash.slice(1),N));
    $("#optimize").checked = new URLSearchParams(location.search).get("order") !== "fixed";
    run(false);
  } catch {
    reset(true);
    $("#itinerary").textContent = "Invalid link. Showing example.";
  }
} else reset(true);
