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
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_brown_vision.sql
npm start
```

Keep previews on loopback. Only Sites supplies trusted sign-in headers. Direct deployment behind a proxy that accepts client-provided identity headers is unsafe. Never expose the local worker directly. To deploy a fork, register a new Site with D1 binding DB, R2 binding BUCKET and its own project ID. Use the Sites publishing workflow for migrations and authentication.

## Operations

- **SLA & sao lưu** uses Vietnam time (UTC+7), Monday–Friday, 08:00–12:00 and 13:00–17:00. Administrators can override the four times, enter holidays and add make-up days. The latter override both weekends and holidays. The public GitHub workflow refreshes a six-year Vietnam calendar twice a month using python-holidays. On ticket creation or admin access Deskflow checks the feed when the cache is over 24 hours old. An R2 cache and bundled fallback cover outages. Future dates are estimates. Review official announcements and enter your company exceptions. See [2027 schedule](https://xaydungchinhsach.chinhphu.vn/lich-nghi-tet-nghi-le-2027-119261115134738791.htm). New tickets retain their assigned deadlines, including after reopening. Older tickets retain their prior SLA. Refresh the queue to update overdue counts.
- **History** records new tickets, updates, replies, attachments, restores and administrative changes from v2 onward. The admin panel and ticket details display the latest 100 events. Earlier records remain in the database. This is an application log, not a tamper-proof compliance archive.
- **Attachments** are limited to five per ticket, 2 MiB each (PNG, JPEG, TXT and PDF). All new, restored and previously unscanned files are quarantined. The operator starts **Scan Deskflow** via Run workflow in the private scanner repository. No schedule. Each run processes up to 20 pending files. A temporary GitHub runner downloads only pending file contents and opaque keys. It uses ClamAV in a network-isolated container and does not publish file artifacts. Only a clean result unlocks downloading. Failures remain quarantined. Refresh the ticket after scanning. Forks must replace the private repository ID, owner ID, workflow reference and OIDC audience in app/api/scan/route.ts. An antivirus scan cannot guarantee file safety.
- **Automatic backups** run after changes to teams, membership, SLA, tickets, uploads or recovery. One rolling automatic copy per active Vietnam calendar day, plus manual and pre-recovery copies. No idle timer. Maximum combined file size is 64 MiB per group. Backup failures warn the user without reversing the business operation. Keep an eye on storage. The panel shows the newest 25 copies. Protect exported JSON. It omits binary data unless the current file has passed scanning.
- **Full group recovery** is restricted to the administrator and uses a trusted R2 snapshot. Type KHOI PHUC to confirm. A safety snapshot is mandatory before replacing membership, roles, ticket data, log history, files and SLA settings. Previously blocked people may regain access if the chosen snapshot predates the block. Files are re-quarantined. An atomic D1 batch switches to staged R2 files. Snapshots and other groups are preserved. Use the trusted exports described below to restore from a local file. Individual ticket recovery remains available.
- **Email** is triggered by a staff update. Without configuration, staff can review and send a mailto draft. To enable Resend, set the secret `RESEND_API_KEY` and verified sender `DESKFLOW_FROM` in Sites and redeploy. The backend sends only a ticket ID and sign-in link to the active requester. API acceptance is not proof of delivery. Failures offer a manual draft. Forks must update the link in app/service.ts. See [Resend API](https://resend.com/docs/api-reference/emails/send-email).

Do not enter credentials or sensitive incident data. A blocked account loses access on the next API request. Data already displayed or copied cannot be recalled.

## Deskflow V4

- **JSON recovery.** As the group admin, select SLA & sao lưu, choose an unmodified Deskflow JSON export for this team and type KHOI PHUC. The import checks group ID, admin identity, member emails, references and file sizes. Accounts must still be known in that team. Files are sent separately and quarantined again. Never import untrusted JSON. The maximum JSON file size is 96 MiB, including up to 64 MiB raw attachments and 2.75 MB metadata. Exports with redacted attachments cannot be used for file recovery. Use the R2 snapshot instead. Failed imports may leave staged objects in storage.
- **Thống kê.** Admins and agents can compare new and completed tickets over 7, 30 or 90 Vietnam calendar days. The 90-day chart groups six days per column. Backlog counts reflect current open tickets regardless of the period. The completed cohort is based on the last update of currently closed tickets. Average duration includes time outside work hours. SLA attainment compares that update against the stored deadline. This is a current-state report rather than an immutable historical series.
- **Calendar source.** [Generated dates](https://github.com/EnderKiss/engineering-lab/blob/main/calendar/vn.json) and [upstream implementation](https://github.com/vacanza/holidays/blob/dev/holidays/countries/vietnam.py). Forks should set the feed URL in app/feed.ts.
