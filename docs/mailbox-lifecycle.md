# Mailbox lifecycle and deployment

## Access model

New mailboxes receive a 256-bit capability token once on creation. The browser
stores `{ address, token }` in localStorage; the database stores only its SHA-256
hash. Public mailbox, message, renew, delete, and event endpoints require the
token in `X-Mailbox-Token`. Never put the token in a URL or log.

Legacy mailboxes have no token. They keep receiving inbound mail and remain
visible to admins, but cannot be claimed publicly by entering their address.
Existing browser entries containing only an address are replaced with a new
mailbox after a notice. Do not auto-issue tokens for legacy addresses. If an
existing owner must retain access, an admin needs a separate verified ownership
process; this release does not provide one.

## Message visibility and retention

Expiry ends only the public viewing session. Inbound mail for a mailbox record
is stored even while its session is expired. Renewing an expired session moves
`publicVisibleFrom` to the server's current time, so earlier mail remains
admin-only. Renewing an active session does not move that marker. Get Email on
the active address fetches it without extending expiry; Get Email on an expired
owned address opens a new session.

Admin messages are deleted after `adminMessageRetentionDays` (default 30), in
batches. `maxMailboxMessages` (default 100) is a per-mailbox count cap and may
remove older messages sooner. Expired, empty mailbox records are deleted after
`inactiveMailboxRetentionDays` (default 90) without activity. The previous
`expiredMailboxRetentionDays` setting is no longer used; existing database rows
with that key can remain without affecting cleanup.

Deleting an address from Home or Admin immediately cascades to its messages.
The Cloudflare Worker does not need changing for this release.

## Production rollout

1. Back up the database and verify restore before rollout.
2. Apply the `20261205000000_mailbox_capability` migration with `npm run db:migrate` from `backend/`.
3. Deploy backend, then frontend in the same short release window. Old frontend
   builds cannot use the new token-protected API; avoid leaving stale frontend
   assets cached during rollout.
4. No Worker deploy is needed.

Do not run local migration, cleanup, or a local backend against the production
database. Verify an existing mailbox still receives inbound, that only an
authenticated owner can open a new session, and that admin can see mail received
while a session was expired before running manual cleanup.
