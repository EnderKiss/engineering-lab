# Chia Tiền Online

[Open the app](https://chia-tien-enderkiss.stellarpear256.chatgpt.site/) · [Local-only edition](https://enderkiss.github.io/engineering-lab/chia-tien/)

Shared Vietnamese expense ledgers on Sites, using React, TypeScript, Vinext and Cloudflare D1. The public landing page offers ChatGPT sign-in. All group data requires authenticated membership. Never expose the standalone server directly to the internet. The identity headers belong to the trusted Sites gateway.

## Using the app

1. Sign in and create a group. Enter your name and up to 29 other names. A participant can share expenses before joining online.
2. Open Thành viên, choose Mời and send the link privately to that person. The first signed-in account to accept claims the selected name. A link expires in 48 hours. Reissuing or revoking invalidates it. Revocation leaves the accounting history intact.
3. Log an expense with a payer and selected participants. Each participant gets a whole đồng share with any remainder distributed in group order. Repayments adjust balances separately. Export CSV or copy the settlement for chat.
4. To migrate the offline group, export JSON from the old browser. Under Tạo nhóm, choose Nhập nhóm từ bản trên máy, select your name and confirm. This creates a new ledger. The original remains on that device. Keep exported files private.

## Consistency and limits

Every server mutation checks membership and uses a conditional D1 update on the previous version. A stale write returns 409. A visible tab checks for changes every 15 seconds, on reconnect and when returning to the tab. Unsaved edits block automatic replacement until the user reloads the current ledger. Writes require a network connection. The owner controls invites, names and all entries. Members can add expenses, manage their own entries and record their own repayments.

One JSON document per group (700,000 bytes). The group list scans membership via SQLite json_each. Intended for small shared ledgers. There is no money movement or bank connection.

## Development

Use Node 24.2+ and run npm ci. Run node --test tests/groups.test.mjs and npx tsc --noEmit. The SQLite tests use the committed Drizzle migration with simulated identities. For Sites project setup use the Vinext Worker starter with D1 binding DB, a fresh project ID and the committed migration. The deployment identity and database contents are excluded from the public repository. Production sign-in is provided by Sites.
