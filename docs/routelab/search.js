// Binary min-heap. Equal scores prefer cells closer to the goal.
class Frontier {
  items = [];
  before(a, b) {
    return a.score < b.score || (a.score === b.score && a.h < b.h);
  }
  push(item) {
    let i = this.items.length;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (!this.before(item, this.items[parent])) break;
      this.items[i] = this.items[parent];
      i = parent;
    }
    this.items[i] = item;
  }
  pop() {
    const a = this.items,
      top = a[0],
      last = a.pop();
    if (a.length) {
      let i = 0;
      while (i * 2 + 1 < a.length) {
        let child = i * 2 + 1;
        if (child + 1 < a.length && this.before(a[child + 1], a[child]))
          child++;
        if (!this.before(a[child], last)) break;
        a[i] = a[child];
        i = child;
      }
      a[i] = last;
    }
    return top;
  }
}
// Positive entry costs, zero for walls. Four-way movement.
export function search(grid, width, start, goal, astar = true) {
  const distance = Array(grid.length).fill(Infinity),
    parent = [],
    visited = [],
    queue = new Frontier();
  function add(id, cost) {
    const h = astar
      ? Math.abs((id % width) - (goal % width)) +
        Math.abs(Math.floor(id / width) - Math.floor(goal / width))
      : 0;
    distance[id] = cost;
    queue.push({ id, cost, h, score: cost + h });
  }
  add(start, 0);
  while (queue.items.length) {
    const { id, cost } = queue.pop();
    if (distance[id] !== cost) continue;
    visited.push(id);
    if (id === goal) {
      const path = [];
      for (let i = id; i !== undefined; i = parent[i]) path.push(i);
      return { path: path.reverse(), visited, cost };
    }
    for (const next of [
      id - width,
      id + width,
      id % width ? id - 1 : -1,
      id % width === width - 1 ? -1 : id + 1,
    ]) {
      if (grid[next] && cost + grid[next] < distance[next]) {
        parent[next] = id;
        add(next, cost + grid[next]);
      }
    }
  }
  return { visited, path: [], cost: Infinity };
}
