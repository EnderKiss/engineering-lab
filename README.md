# Engineering Lab

[Portfolio](https://enderkiss.github.io/engineering-lab/) · [Try RouteLab](https://enderkiss.github.io/engineering-lab/routelab/) · [CI results](https://github.com/EnderKiss/engineering-lab/actions/workflows/test.yml)

Four JavaScript and TypeScript projects, including two collaborative apps with ChatGPT sign-in. Built with AI assistance. All sample tickets are fictional.

## Chia Tiền · Group expense calculator

[Chia Tiền Online](https://chia-tien-enderkiss.stellarpear256.chatgpt.site/) · [Online source and setup](chia-tien-online/)

Manage multiple shared ledgers, invite participants with expiring single-use links and synchronize balances on different devices. Live updates use Server-Sent Events with a polling fallback. Opt in on a trusted device to queue expenses offline. Review spending by month, category and member or generate a VietQR locally for a proposed repayment. A server-side version check rejects stale edits. Export a JSON file from the original browser and import it as a new group after signing in.

[Use the offline edition](https://enderkiss.github.io/engineering-lab/chia-tien/) · [Settlement code](docs/chia-tien/split.js)

Choose a different payer and subset of participants for each expense. Try the example group, edit a bill, then copy the settlement into a chat. Whole đồng remainders go to participants in group order. The algorithm matches debtors to creditors without guaranteeing the fewest possible transfers. Log full or partial repayments, undo them and export a UTF-8 CSV. Repayments update balances without changing the spending total. One group persists in local storage. Copy the report before clearing browser data. There is no cross-device sync or real payment processing.

![Group settlement](docs/chia-tien.png)

## Gọn Ảnh · Image compression

[Try Gọn Ảnh](https://enderkiss.github.io/engineering-lab/gon-anh/) · [Encoder](docs/gon-anh/compress.js) · [ZIP writer](docs/gon-anh/zip.js)

Select up to 20 JPEG, PNG or WebP files, set a per-image byte budget and download JPG or WebP files individually or as a ZIP. Choose an optional centered crop (3:4, 2:3, square or 16:9), compare output with the cropped original using the slider, or stop a batch while retaining completed images. Canvas encoding runs locally, searches quality settings and reduces dimensions when necessary. No images are uploaded. Review fine text before submission. Animated images become stills and JPEG flattens transparency onto white.

![Batch compression](docs/gon-anh.png)

## Run locally

Use Node.js 24.2+ or 26. No third-party runtime packages or build step.

```sh
git clone https://github.com/EnderKiss/engineering-lab.git
cd engineering-lab
npm test
npm start
```

Open [the gallery](http://127.0.0.1:3000/), [legacy Deskflow](http://127.0.0.1:3000/deskflow/) or [RouteLab](http://127.0.0.1:3000/routelab/). The first launch creates a local, Git-ignored deskflow.sqlite file. Set DB_PATH to `:memory:` for an ephemeral demo.

## Deskflow Online

[Open Deskflow](https://deskflow-enderkiss.stellarpear256.chatgpt.site) · [Source and setup](deskflow-online/) · [Access rules](deskflow-online/app/service.ts) · [Role tests](deskflow-online/tests/desk.test.mjs)

Sign in with ChatGPT and create a private team or request access with a group code. Administrators approve accounts and manage access. IT agents handle the team queue. Requesters only see their own tickets. The React interface uses a TypeScript Worker, D1 storage, server-side filtering, pagination and version checks. The hosted application uses an independent database. [Deskflow v7](deskflow-online/#deskflow-v7) supports Excel and PDF exports, holiday calendar synchronization and validated JSON recovery up to 192 MiB. Restored attachments remain quarantined until ClamAV scanning passes. Scheduled scans run on a standard public GitHub-hosted runner. Email drafts work without a sending provider. The queue flags tickets due within 60 minutes. Staff can attach files up to 5 MiB each. A personal inbox tracks unread ticket changes, SLA alerts and quarantine results. Automatic emails require Resend configuration.

![Deskflow performance dashboard with local sample data](docs/deskflow-dashboard.png)

### Legacy local prototype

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

Add up to six stops. Compare a fixed order with a minimum-cost order computed by subset dynamic programming over cached directed shortest paths. Visits count the searches on selected legs only. Copy a link to share the terrain, stops and order setting.

Paint walls or sand by dragging, move the start and goal, and run the comparison. Switch between searches to inspect explored cells. Keyboard users can focus the grid, move with arrow keys and paint with Space.

Moving to a neighboring cell costs 1 on normal ground or 5 on sand. Walls block movement. The starting cell costs zero. A* adds Manhattan distance to the known cost. Four-way movement and a minimum cost of 1 make that estimate a lower bound. Dijkstra uses the same binary heap with the estimate set to zero.

**Review.** Both searches run in O(V log V) time and O(V) space on this bounded-degree grid. The number of explored cells helps explain search behavior. Animation duration is unrelated to computation time. The fixed 37 × 15 grid limits precision on small touchscreens.

## Verification

Run `npm test` for [core tests](tests/apps.test.js) covering SQLite persistence, concurrent HTTP requests, invalid input, pathfinding edge cases and 300 deterministic maps. An independent repeated-relaxation solver checks optimal cost. Tests also validate path endpoints, adjacency and terrain cost. The [utility tests](tests/tools.test.js) cover rounding, input validation, 500 settlement scenarios and ZIP integrity. GitHub Actions runs these checks on pushes and pull requests.

Local browser checks covered ticket creation, filtering, status updates, grid editing and algorithm switching in Edge at 390 and 1360 CSS pixels. Browser checks are separate from CI.
