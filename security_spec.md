# LankaGovi Security Specification

## 1. Data Invariants
1. **No Public Admin Registration**: Only the verified bootstrap admin (`savi0204k@gmail.com` with `email_verified == true`) or an existing UID in `/admins/{uid}` holds admin privileges. Public signups may only register `collector` or `trader`.
2. **PII Isolation**: User emails and phone numbers reside strictly in `/users_private/{uid}` (readable/writable only by owner or admin). Public trader stall discovery uses `/traders/{traderId}` without email or personal phone.
3. **Collector Isolation**: `/farmers`, `/collections`, and `/collector_links` are readable and writable only by the owning collector (`ownerId`/`collectorId == request.auth.uid`) or an admin. Traders cannot enumerate unrelated collectors' private records.
4. **Trader Isolation**: `/sales` is readable and writable only by the owning trader (`traderId == request.auth.uid`) or an admin.
5. **Shared Dispatch Statements**: `/statements` are accessible strictly to `collectorId`, assigned `traderId`, or an admin. Traders may only update status/inspection fields; collectors may only transition offline queued lists to `sent`.
6. **Append-Only Financial Ledger**: `/transactions` cannot be mutated in amount, party, date, or direction after creation by non-admins; non-admins can only flip `verified` from `false` to `true`. `collector_to_farmer` entries are strictly hidden from traders.
7. **System Catalogs**: `/markets` and `/market_prices` are readable by authenticated users and writable solely by admins.
8. **Strict Key & Type Enforcement**: All writes validate `hasAll`/`hasOnly` on create, `affectedKeys().hasOnly()` on action-based updates, `isValidId()` on doc IDs, size limits on strings/arrays, and server `request.time` timestamps.

## 2. Adversarial "Dirty Dozen" Payloads (All Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: `POST /users/{attackerUid}` with `{ role: "admin", status: "approved" }` by non-admin.
2. **Admin Registry Poisoning**: `POST /admins/{attackerUid}` by non-admin.
3. **Unverified Admin Email Spoof**: `GET /users_private/{victimUid}` with token `email: "savi0204k@gmail.com", email_verified: false`.
4. **Role Self-Upgrade**: `PATCH /users/{collectorUid}` with `{ role: "admin" }`.
5. **Shadow Ghost Field**: `POST /farmers/{id}` with valid fields plus `{ isAdmin: true }`.
6. **Cross-Collector Farmer Read**: `GET /farmers/{otherFarmerId}` by a Trader or another Collector.
7. **Farmer Owner Spoofing**: `POST /farmers/{id}` with `{ ownerId: "{victimUid}" }`.
8. **Trader Snooping Farmer Payouts**: `LIST /transactions` by Trader without `direction == "trader_to_collector"` or accessing `collector_to_farmer` doc.
9. **Ledger Amount Tampering**: `PATCH /transactions/{txId}` changing `amount` from `50000` to `100` by non-admin.
10. **Official Price Tampering**: `POST /market_prices/{id}` by a Collector or Trader.
11. **Oversized ID Poisoning**: `POST /farmers/{150_char_string}` violating `isValidId()`.
12. **Client Timestamp Forgery**: `POST /notices/{id}` with client-supplied `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
