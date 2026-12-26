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
- **Attachments** are limited to five per ticket, 5 MiB each (PNG, JPEG, TXT and PDF). All new, restored and previously unscanned files are quarantined. A standard ubuntu-latest GitHub Actions runner in the public engineering-lab repo checks every 30 minutes at :07 and :37. This schedule may be delayed or suspended by GitHub. The job is skipped when the repo is private. It polls via OIDC before starting ClamAV. File names, user file contents and keys are never printed or uploaded as artifacts. Public workflow logs show execution status. Scans run in disposable containers without networking, up to 20 files per batch. The private deskflow-scanner repo stays manual only. Refresh the ticket after a scan. Forks must update app/identity.ts, endpoint and audience. An antivirus scan cannot guarantee file safety.
- **Automatic backups** run after changes to teams, membership, SLA, tickets, uploads or recovery. One rolling automatic copy per active Vietnam calendar day, plus manual and pre-recovery copies. No idle timer. Maximum combined file size is 128 MiB per group. Backup failures warn the user without reversing the business operation. Keep an eye on storage. The panel shows the newest 25 copies. Protect exported JSON. It omits binary data unless the current file has passed scanning.
- **Full group recovery** is restricted to the administrator and uses a trusted R2 snapshot. Type KHOI PHUC to confirm. A safety snapshot is mandatory before replacing membership, roles, ticket data, log history, files and SLA settings. Previously blocked people may regain access if the chosen snapshot predates the block. Files are re-quarantined. An atomic D1 batch switches to staged R2 files. Snapshots and other groups are preserved. Use the trusted exports described below to restore from a local file. Individual ticket recovery remains available.
- **Email** is triggered by a staff update. Without configuration, staff can review and send a mailto draft. To enable Resend, set the secret `RESEND_API_KEY` and verified sender `DESKFLOW_FROM` in Sites and redeploy. The backend sends only a ticket ID and sign-in link to the active requester. API acceptance is not proof of delivery. Failures offer a manual draft. Forks must update the link in app/mail.ts. See [Resend API](https://resend.com/docs/api-reference/emails/send-email).

Do not enter credentials or sensitive incident data. A blocked account loses access on the next API request. Data already displayed or copied cannot be recalled.

## Deskflow V7

- **Thông báo** shows the latest 50 visible ticket events and active SLA alerts, including file scan results. Read status is stored separately in R2 for each team and user. It is a personal preference outside team backups. The unread count refreshes every minute while the tab is visible. Open a ticket from a notice or mark individual items or the whole displayed feed as read.
- **Scanner diagnostics.** The main branch workflow polls twice per hour and retries failed probes twice. Verify actual triggers with the [schedule event filter](https://github.com/EnderKiss/engineering-lab/actions/workflows/deskflow-scan.yml?query=event%3Aschedule). A successful manual run verifies connectivity and ClamAV only. An empty scheduled queue skips the engine. Keep incoming files quarantined if a run is delayed.
- **Resend verification.** Set the sending-only API key as a Sites secret named RESEND_API_KEY and set DESKFLOW_FROM to a verified sender. Redeploy and use SLA & sao lưu → Gửi thử tới email của tôi. Only team admins can request this test, which uses the signed-in address and one idempotency key per account per UTC day. Verify delivery in the inbox and Resend dashboard.

## SLA and attachments

- **SLA alerts** use the final 60 elapsed minutes before each stored deadline. The visible queue refreshes once per minute and on tab return. The warning filter sorts nearest first and follows the same access controls as the queue.
- **Scheduled checks** use the authenticated GitHub Actions schedule probe. Under SLA & sao lưu, the last automatic queue check is shown in Vietnam time. An interval over 90 minutes is flagged. This timestamp confirms polling only. Check [Actions](https://github.com/EnderKiss/engineering-lab/actions/workflows/deskflow-scan.yml) for the engine result. Manual runs do not advance the timestamp.
- **SLA email** uses the same Resend configuration. On each scheduled poll, up to five open tickets nearest their deadline trigger a reminder to the active assigned agent or a team admin. Accepted reminders are logged in ticket history. Failed sends can retry in the remaining window with the same idempotency key. Heavy load or delayed schedules can cause missed reminders. No ticket body or attachment is sent to Resend. Without credentials, in-app warnings remain available and staff updates offer a draft.
- **File limits** apply to uploads and JSON recovery. Five files of up to 5 MiB each fit on a ticket. The team backup limit remains 128 MiB.

## Reports and recovery

- **JSON recovery.** As the group admin, select SLA & sao lưu, choose an unmodified Deskflow JSON export for this team and type KHOI PHUC. The import checks group ID, admin identity, member emails, references and file sizes. Accounts must still be known in that team. Files are sent separately and quarantined again. Never import untrusted JSON. The maximum JSON file size is 192 MiB, including up to 128 MiB raw attachments and 8 MiB metadata. Exports with redacted attachments cannot be used for file recovery. Use the R2 snapshot instead. Failed imports may leave staged objects in storage.
- **Thống kê.** Admins and agents can compare new and completed tickets over 7, 30 or 90 Vietnam calendar days. The 90-day chart groups six days per column. Backlog counts reflect current open tickets regardless of the period. The completed cohort is based on the last update of currently closed tickets. Average duration includes time outside work hours. SLA attainment compares that update against the stored deadline. Excel and PDF exports are generated in the browser for the selected period. The XLSX has separate overview, staff, priority and timeline sheets. The A4 report includes an activity chart and paginated tables. The reports contain team data, including staff email addresses. Share them only with authorized recipients. The PDF embeds Be Vietnam Pro under the SIL Open Font License in public/OFL.txt.
- **Calendar source.** [Generated dates](https://github.com/EnderKiss/engineering-lab/blob/main/calendar/vn.json) and [upstream implementation](https://github.com/vacanza/holidays/blob/dev/holidays/countries/vietnam.py). Forks should set the feed URL in app/feed.ts.
