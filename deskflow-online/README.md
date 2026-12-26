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
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_keen_sphinx.sql
npm start
```

Keep previews on loopback. Only Sites supplies trusted sign-in headers. Direct deployment behind a proxy that accepts client-provided identity headers is unsafe. Never expose the local worker directly. To deploy a fork, register a new Site with D1 binding DB, R2 binding BUCKET and its own project ID. Use the Sites publishing workflow for migrations and authentication.

## Operations

- **SLA & sao lưu** is visible to admins. Set resolution targets for high, normal and low priorities (4, 24 and 72 elapsed hours by default). New tickets keep the deadline assigned when created. Existing v1 tickets use the default deadlines. Reopening does not reset the clock. The overdue filter excludes completed tickets. Refresh the queue to recalculate totals.
- **History** records new tickets, updates, replies, attachments, restores and administrative changes from v2 onward. The admin panel and ticket details display the latest 100 events. Earlier records remain in the database. This is an application log, not a tamper-proof compliance archive.
- **Attachments** are available on an existing ticket. Five files per ticket, 2 MiB each. JPG, PNG, PDF and TXT are downloaded as bytes through the authenticated API. File checks are basic and do not scan for malware.
- **Backup** is manual. Select **Sao lưu ngay** to snapshot team tickets, member records, history, targets and files into R2. Combined attachments must fit within 12 MiB. The newest 25 snapshots are listed. Download and protect the JSON separately, as it contains emails and base64 file contents. Snapshots remain in storage until removed by the operator. Test recovery on a non-sensitive ticket first.
- **Recovery** uses an existing server snapshot from the ticket detail view. It restores status, handler, response, previous update time, deadline and backed-up file content for that ticket. Newer files, audit history and permissions remain intact. There is no full database import or automated disaster recovery.
- **Email** is triggered by a staff update. Without configuration, staff can review and send a mailto draft. To enable Resend, set the secret `RESEND_API_KEY` and verified sender `DESKFLOW_FROM` in Sites and redeploy. The backend sends only a ticket ID and sign-in link to the active requester. API acceptance is not proof of delivery. Failures offer a manual draft. Forks must update the link in app/service.ts. See [Resend API](https://resend.com/docs/api-reference/emails/send-email).

Do not enter credentials or sensitive incident data. A blocked account loses access on the next API request. Data already displayed or copied cannot be recalled.
