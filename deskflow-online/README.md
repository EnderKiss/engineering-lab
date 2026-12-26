# Deskflow

Vietnamese IT help desk for small teams. Built with React, TypeScript, Vinext, Cloudflare Workers and D1 on ChatGPT Sites.

## Access

Sign in with ChatGPT. Create a team to become its administrator. Under **Thành viên**, copy the group code and share it privately. Joining with this code only creates a pending request. Verify the email before granting access. Reload the member list to see new requests.

| Role | Access |
| --- | --- |
| Quản trị viên | View and handle all team tickets, approve, change or block members |
| Nhân viên IT | View and handle all team tickets |
| Người gửi | Create tickets and read their own tickets and responses |
| Pending or blocked | No ticket access |

The team creator remains administrator. Saving an in-progress or completed ticket assigns it to the editor. Reopening releases it. The response is visible to the requester. Conflicting writes return HTTP 409. Each page displays up to 20 tickets. Counts cover all accessible tickets before filtering.

## Development

Use Node 24.12+ and npm. Run `npm ci`, `node --test tests/desk.test.mjs`, `npx tsc --noEmit` and `npm run build`. The SQLite tests use the production migration and synthetic identities. The hosted database is separate.

For a fresh local preview after building, initialize the local database once:

```sh
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_cool_quicksilver.sql
npm start
```

Keep previews on loopback. Only Sites supplies trusted sign-in headers. Direct deployment behind a proxy that accepts client-provided identity headers is unsafe. Never expose the local worker directly. To deploy a fork, register a new Site with D1 binding DB and its own project ID. Use the Sites publishing workflow for migrations and authentication.

## Scope

Designed for small teams. The latest reply replaces the previous reply. There is no historical audit trail, email notification, file upload or SLA monitoring. Do not enter credentials or sensitive incident data. A blocked account loses access on the next API request. Data already displayed or copied cannot be recalled.
