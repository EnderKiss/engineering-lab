# Chia Tiền Online

[Open the app](https://chia-tien-enderkiss.stellarpear256.chatgpt.site/) · [Local-only edition](https://enderkiss.github.io/engineering-lab/chia-tien/)

Shared Vietnamese expense ledgers on Sites, using React, TypeScript, Vinext and Cloudflare D1. The public landing page offers ChatGPT sign-in. All group data requires authenticated membership. Never expose the standalone server directly to the internet. The identity headers belong to the trusted Sites gateway.

## Using the app

1. Sign in and create a group. Enter your name and up to 29 other names. A participant can share expenses before joining online.
2. Open Thành viên, choose Mời and send the link privately to that person. The first signed-in account to accept claims the selected name. A link expires in 48 hours. Reissuing or revoking invalidates it. Revocation leaves the accounting history intact.
3. Log an expense with a payer and selected participants. Each participant gets a whole đồng share with any remainder distributed in group order. Repayments adjust balances separately. Export CSV or copy the settlement for chat.
4. To migrate the offline group, export JSON from the old browser. Under Tạo nhóm, choose Nhập nhóm từ bản trên máy, select your name and confirm. This creates a new ledger. The original remains on that device. Keep exported files private.

## Live updates, offline use and statistics

- The visible ledger subscribes to an authenticated Server-Sent Events endpoint. The Worker checks D1 membership and version every two seconds and emits version changes. The client re-reads the authorized record. Connections rotate after about 48 seconds. The list poll is a fallback if a proxy buffers or blocks streams.
- Enable **Bật ngoại tuyến** on a trusted device while online. A service worker caches a separate offline page and its CSS and JavaScript. The latest opened ledger and pending additions live in browser local storage, accessible to anyone using that browser profile. To work without connectivity, reopen the home URL or choose **Sổ trên máy**. Only new expenses can be queued. Return to the online ledger under the same account to submit. Check for zero pending entries before signing out, clearing site data, switching accounts or disabling offline mode. These actions can erase the local copy. Revocation cannot remotely erase a disconnected device.
- A queued addition carries an account, group, participant index and random entry ID. The server checks membership on replay and retains IDs of deleted expenses to prevent retries from restoring them. Participant indexes remain stable as members are added. Existing edits and repayments remain online-only.
- **Thống kê** filters by Vietnam calendar month. Expense categories, per-person contributions and allocated shares exclude repayments. Older entries default to Khác and imported records use their import timestamp.
- **Tạo VietQR** takes a bank, recipient account, amount and optional ASCII note. The QR is encoded locally with qrcode and can be saved as PNG. Account details are not saved to the ledger or sent to a QR provider. Check beneficiary and amount in your bank app. Creating the QR never marks a transfer paid. The local [bank BIN list](https://api.vietqr.io/v2/banks) is a snapshot of 50 supported entries. The tests check a [published VietQR vector](https://gpmpay.com/blog/tao-ma-vietqr-dong). Run node scripts/check-qr.mjs in this directory after npm ci to decode test symbols using jsQR.

## Consistency and limits

Every server mutation checks membership and uses a conditional D1 update on the previous version. A stale write returns 409. A visible tab checks for changes every 15 seconds, on reconnect and when returning to the tab. Unsaved edits block automatic replacement until the user reloads the current ledger. Server writes require a network connection. The owner controls invites, names and all entries. Members can add expenses, manage their own entries and record their own repayments.

One JSON document per group (700,000 bytes). The group list scans membership via SQLite json_each. Intended for small shared ledgers. There is no money movement or bank connection.

## Development

Use Node 24.2+ and run npm ci. Run node --test tests/groups.test.mjs and npx tsc --noEmit. The SQLite tests use the committed Drizzle migration with simulated identities. For Sites project setup use the Vinext Worker starter with D1 binding DB, a fresh project ID and the committed migration. The deployment identity and database contents are excluded from the public repository. Production sign-in is provided by Sites.
