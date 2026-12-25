# Engineering Lab

[Portfolio](https://enderkiss.github.io/engineering-lab/) · [Try RouteLab](https://enderkiss.github.io/engineering-lab/routelab/) · [CI results](https://github.com/EnderKiss/engineering-lab/actions/workflows/test.yml)

Two JavaScript apps exploring how to keep data consistent and how to verify the output of a search algorithm. Built with AI assistance. All sample tickets are fictional.

## Run locally

Use Node.js 24.2+ or 26. No third-party runtime packages or build step.

```sh
git clone https://github.com/EnderKiss/engineering-lab.git
cd engineering-lab
npm test
npm start
```

Open [Deskflow](http://127.0.0.1:3000/deskflow/) or [RouteLab](http://127.0.0.1:3000/routelab/). The first launch creates a local, Git-ignored deskflow.sqlite file. Set DB_PATH to `:memory:` for an ephemeral demo.

## Deskflow

[UI](deskflow/app.js) · [HTTP API](server.js) · [Database](deskflow/store.js)

Create tickets, assign owners, filter by priority and status, and search by subject, ID or owner. The summary cards count the entire queue.

![Deskflow support queue](docs/deskflow.png)

**Try a conflicting edit.** Open two tabs. Mark a ticket as Working in the first tab, then mark the same ticket as Resolved in the second. The API returns HTTP 409. Refresh to see the latest state.

| Method | Endpoint         | Behavior                                     |
| ------ | ---------------- | -------------------------------------------- |
| GET    | /api/tickets     | List newest first                            |
| POST   | /api/tickets     | Accept title, owner and priority. Return 201 |
| PATCH  | /api/tickets/:id | Update status if the version matches         |

Writes use JSON. The server checks field lengths and allowed values, limits request bodies to 4 KiB and binds SQL parameters. A single conditional UPDATE increments the version. Two requests with the same version cannot both succeed.

**Review.** Good fit for a small local queue. The UI fetches all rows and filters in memory. A shared deployment would need authentication, authorization, server-side pagination and an audit log. Keep this demo on localhost.

## RouteLab

[Live demo](https://enderkiss.github.io/engineering-lab/routelab/) · [Search implementation](docs/routelab/search.js) · [Canvas UI](docs/routelab/app.js)

![RouteLab pathfinding example](docs/routelab.png)

Paint walls or sand by dragging, move the start and goal, and run the comparison. Switch between searches to inspect explored cells. Keyboard users can focus the grid, move with arrow keys and paint with Space.

Moving to a neighboring cell costs 1 on normal ground or 5 on sand. Walls block movement. The starting cell costs zero. A* adds Manhattan distance to the known cost. Four-way movement and a minimum cost of 1 make that estimate a lower bound. Dijkstra uses the same binary heap with the estimate set to zero.

**Review.** Both searches run in O(V log V) time and O(V) space on this bounded-degree grid. The number of explored cells helps explain search behavior. Animation duration is unrelated to computation time. The fixed 37 × 15 grid limits precision on small touchscreens.

## Verification

Run `npm test` for [five tests](tests/apps.test.js) covering SQLite persistence, concurrent HTTP requests, invalid input, pathfinding edge cases and 300 deterministic maps. An independent repeated-relaxation solver checks optimal cost. Tests also validate path endpoints, adjacency and terrain cost. GitHub Actions runs these checks on pushes and pull requests.

Local browser checks covered ticket creation, filtering, status updates, grid editing and algorithm switching in Edge at 390 and 1360 CSS pixels. Browser checks are separate from CI.
