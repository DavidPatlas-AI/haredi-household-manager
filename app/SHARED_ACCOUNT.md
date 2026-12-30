# Shared household account

The budget stays offline-first. A household is optional. A phone that never creates or joins a household keeps working from `localStorage` only.

## Where the server code lives

Netlify is configured with `[build].base = "app"` in the repo-root `netlify.toml`.

The function file is:

`app/netlify/functions/household.mjs`

That path is `netlify/functions/` relative to the base directory. The function is served at `/api/household`.

The static site is published from `app/dist`, which the build creates with `app/scripts/publish-static.mjs`. The `netlify/` folder is not copied into `dist`, so the function source is not a public file.

`app/netlify.toml` repeats the same publish and functions settings for a deploy whose base directory is `app`.

Local checking uses `scripts/local-sync-server.mjs`. It serves `app/` and the same `/api/household` operations with an in-memory store. It is not part of the Netlify deploy.

## Data model

Each device stores:

- Budget state in `localStorage` key `haredi-budget-v1`.
- Household session in `localStorage` key `haredi-household-session-v1`: household id, member id, member token, household key, invite secret, role, display name, epoch, revision, last sync time.

The server stores one blob per household id:

- invite hash
- key epoch and revision
- creator member id
- member ids and token hashes
- ciphertext of the shared budget

Member display names and roles live inside the encrypted budget, not in the server record. Entries may carry `memberId` and `memberName` so the history can show who added them.

Solo backups stay valid. Restore runs the existing backup check, then fills any missing shared-account fields with empty defaults.

## Encryption

The household key is 256-bit AES-GCM.

- Default: the creating phone generates a random key. The invite link puts that key in the URL fragment (`#join=...`). Browsers do not send the fragment to the server.
- Optional: the creator sets a household passphrase. The key is derived with PBKDF2-SHA-256, 210,000 iterations, salt `haredi-household:<householdId>`. The invite link then carries the household id and invite secret only. The other phone types the passphrase.

The client encrypts the shared budget before upload. The server stores the ciphertext string and never receives the key, the passphrase, or the plaintext amounts. Create, push, and rotate reject a blob that is not in the `v1.<iv>.<ciphertext>` form.

There are no user accounts and no server passwords. A member proves access with a random member token. The server stores only a SHA-256 hash of that token.

## Sync

When the phone is offline, edits stay in `localStorage` and the status line says the device is offline.

When it is online, the client:

1. Pulls the latest ciphertext.
2. Decrypts it.
3. Merges with the local budget.
4. Encrypts the merged budget.
5. Pushes it with the revision it just read.

If another phone saved first, the server returns the newer ciphertext with HTTP 200 and `ok: false`, `error: "conflict"`. The client merges again and retries. Expected protocol answers stay on HTTP 200 so the browser does not treat them as failed resource loads.

Household writes use the blob ETag. The function reads the row with `getWithMetadata`, then saves with `onlyIfMatch`. If the ETag changed, the write is refused and the client retries. Join, revoke, leave, and rotate re-read and retry the membership update instead of writing a stale copy.

Merge rules:

- Records with an id (entries, debts, gemach loans, and the other lists) are united by id.
- If both sides have the same id, the later `updatedAt` wins.
- A delete sets `deleted` and a new `updatedAt`, so the delete can win later and the row is not dropped only on one phone.
- Two phones that add different entries while offline both keep those entries, because the ids differ.
- Language and the last-used category stay on the device.
- Spending limits, fund set-asides, mortgage balance, ma'aser rate, and the pocket-money switch each keep their own timestamp, so one phone saving a limit does not discard the other phone's fund amount.
- A recurring payment applied on two phones uses the same entry id (`r-<recurringId>-<YYYY-MM>`). If older random ids already exist for that recurring id and month, merge keeps the earlier row and tombstones the extra one.
- Editing an entry keeps the original `memberId` and `memberName`.
- Restoring a backup while a household session is open stamps the restored records with the current time and tombstones records that the backup omitted, so the next sync replaces the shared budget instead of merging the previous copy back in. Household membership stays on the phones.

The home screen shows sync status and the last successful sync time. The app also syncs when the network returns and about every 12 seconds while a household session is open. There are no push notifications. New shared activity appears in the in-app activity list.

## Restore, leave, and revoke

A member who is not the creator can leave. The creator stays, and can rotate the key or revoke another member. Revoking marks that member deleted in the encrypted member list, so a later merge does not put the name back. Pull also tombstones any encrypted member id that is no longer in the server membership list. After revoke or key rotation, the other phone keeps its local copy and shows an explanation with a join-with-new-link action. Opening a new invite for the **same** household, including a fresh page load or a reload, first checks the stored session with the server. If that session was revoked or rotated out, the phone leaves it and joins again without deleting the local budget. An invite for a **different** household does not auto-join: the join form stays open with a clear warning that confirming will merge the local budget into that household. The open shared-account panel redraws when the sync status changes. After a successful join the invite hash is cleared, so a later reload does not open the join form again. The invite field is left-to-right so the link is not reversed in Hebrew. A deleted recurring expense can be applied again in the same month; the same entry id is revived instead of adding a second row.

## Household setup

1. One spouse opens More → shared account, enters a name and role (בעל / אשה / other), and creates the household. Existing local entries are included.
2. The app shows an invite link and a QR code.
3. The other phone opens the link or pastes it, enters a name and role, and joins.
4. After that, both phones sync the same budget.

The creator can revoke a member or rotate the key. Rotation creates a new key and a new invite, re-encrypts the budget, and removes the other members from the server record. Those phones must join again with the new invite. A revoked phone can still read the copy already on that device, but it cannot pull or push newer ciphertext.

A member who is not the creator can leave. Leaving clears the session on that phone and removes the member token from the server. The local copy remains on the phone.

## Threat model

What the server can see:

- Household id, invite hash, member ids, token hashes, epoch, revision, blob size, and timestamps.
- Ciphertext. Without the key, the amounts and notes are not readable.

What the server cannot see:

- The household key, unless someone sends the invite link to the server. The fragment is not sent by the browser. A passphrase never leaves the phone.
- Plaintext budget data.

What this does not protect:

- Anyone who has the invite link can join and upload ciphertext until the creator rotates the key. In passphrase mode the passphrase never reaches the server, so the invite secret is enough to join; reading the amounts still needs the passphrase.
- Revoke removes that member’s current token. The invite link stays valid until the creator rotates the key, so a revoked phone does not auto-rejoin from the same link; it can join again only after confirming the join form. A new invite after key rotation can rejoin the same household.
- A phone that already joined keeps its local decrypted copy after revoke or rotation.
- A compromised phone, a copied backup file, or a person looking at an unlocked screen can read the local budget. Backups are not encrypted by this feature.
- Netlify Blobs stores are site-wide. The household function chooses the store from `context.deploy.context`: production uses `households`, and every other deploy context uses `households-<context>`. A missing deploy context does not fall back to the production store. Preview data is still only as private as the ciphertext and the invite secret.
- After revoke or key rotation, a phone rejoins automatically only when the new invite is for the same household. An invite for a different household stays on the join form until the person confirms, so a link cannot copy the local budget into another household by itself.
- Traffic is protected by HTTPS on the deployed site. The local test server is HTTP and is only for checking on this machine.

Blobs is a key-value store, not a database. The function uses strong consistency and a revision check so two phones do not silently overwrite each other's offline entries. The client merge is what keeps both sets of new ids.
