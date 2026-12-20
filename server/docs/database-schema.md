# TRACENET PRO database schema

The schema follows the existing React report form, browse filters, match score cards, private claims, chats, notification list, recovery timeline, and administration panels. Authentication and item reporting now use these schemas through the backend and frontend. See [item-reporting.md](item-reporting.md) for the reporting module. Matching, claims, messaging, notifications, recoveries, disputes, and audit logging remain schema-only.

## Initialize the database

Set `MONGODB_URI` in `server/.env` or the process environment, then run:

```sh
cd server
npm run db:init
```

For compiled deployments, run `npm run build` followed by `node dist/scripts/initDatabase.js`.

Initialization creates the 12 collections below, adds declared indexes with `createIndexes()`, and seeds seven item categories. It never calls `syncIndexes()`, drops collections/indexes, deletes documents, creates users, or inserts reports. Repeating it preserves existing category IDs, names, settings and timestamps. Categories are reused by slug, case-insensitive canonical name, or known mock-data alias. Missing defaults are inserted with `$setOnInsert`. Existing application User and Session models are reused, not redefined.

Existing conflicting indexes or duplicate values can prevent a new unique index from being built. In that case initialization exits unsuccessfully and names the affected collection; it does not attempt destructive repairs. Earlier successful additions remain, and initialization can be rerun after the conflict is reviewed. Database credentials need collection/index creation and category read/write permissions. The script requires only `MONGODB_URI`, not `JWT_SECRET` or Admin credentials. It does not install or provision MongoDB.

## Conventions

- ObjectId `_id` and `createdAt`/`updatedAt` dates are used throughout, except existing Session `_id` values remain UUID strings for JWT compatibility.
- Dates are stored as UTC instants; presentation formats such as “Today” and “Jun 15” are not stored.
- New models reject unknown fields and use optimistic concurrency for document `save()`. Automatic collection/index creation is disabled on new models; run initialization explicitly.
- References use `...Id`/`...Ids` and Mongoose `ref`. A polymorphic link stores `{ model, id }`; its model enum identifies the target collection. Notification/audit links are resolved explicitly by model name. Dispute uses `refPath` for automatic population.
- Optional human references (`TR-…`, `CL-…`, `RC-…`, `DS-…`) have partial unique indexes. Item reporting generates TR references; other reference generation is left to future application code. ObjectIds always identify records.
- `select: false` excludes private fields from ordinary queries, not from raw MongoDB reads, aggregation, or serialization of a newly constructed document. Future APIs must use authorized projections/response objects and must never expose private proof or passwords.
- No cross-collection cascade deletion is defined. Referenced historical records should be retained; account deletion/anonymization needs a deliberate future workflow.

## Collections and fields

### users — existing `User`

Preserved without changes: `name` (required, trimmed, 2–80 characters), `email` (required, normalized lowercase, maximum 254), `passwordHash` (required, excluded from normal queries), and `role` (`User` or `Admin`, default `User`). A unique email index supports existing authentication. Password strength validation and bcrypt hashing remain in the existing authentication services. The frontend's additional profile fields are still demonstrations; no new profile fields are required for existing accounts.

### sessions — existing `Session`

Preserved without changes: `_id` (UUID string), `userId → User` (required, indexed), and `expiresAt` (required Date). The existing TTL index on `expiresAt` expires records after their date. Authentication additionally checks expiration immediately rather than waiting for MongoDB's TTL cleanup. Initialization does not change or revoke active sessions; ordinary expiration behavior remains in place.

### categories — `Category`

`name` (required, 2–80), `slug` (required lowercase hyphenated identifier, maximum 80), `description` (maximum 500), `aliases` (up to ten unique names, maximum 80 each), `isActive` (default true), `sortOrder` (nonnegative integer).

Indexes: unique slug; case-insensitive unique name; `(isActive, sortOrder)` for dropdown ordering. Deactivating a category retains historical item references.

Only these defaults are seeded:

| Name | Slug | Mock-data alias |
| --- | --- | --- |
| Electronics | electronics | — |
| Bags & backpacks | bags-backpacks | Bags |
| Personal items | personal-items | — |
| Documents & ID | documents-id | Documents |
| Books & notes | books-notes | Books |
| Accessories | accessories | — |
| Other | other | — |

### items — `Item`

One collection stores both report types. Required fields: immutable `reporterId → User`, immutable `reportType` (`Lost` or `Found`), `title` (3–160), `description` (10–5,000), `categoryId → Category`, `location`, and `occurredAt` (nonfuture Date). `occurredAt` means last-seen time for Lost and found time for Found.

Optional fields: `referenceCode`, `brand` (100), `color` (80), and up to six `images`. Every file contains a URL, name, MIME type and size; item images permit JPEG/PNG/WEBP only, at most 10 MiB each. Files store references, not image bytes. `storageKey` identifies locally stored report images, served through authenticated item image endpoints.

`location` contains campus (default `KUST`), required location `name`, optional `area`, `details`, and GeoJSON `point`. Coordinates are `[longitude, latitude]` with geographic range validation. No geocoding is implemented.

`privateDetails` holds characteristics, serial number, verification question and answer and is excluded from normal queries. Moderation fields are `moderationStatus` (`Visible`, `Flagged`, `Hidden`), private `moderationReason`, `moderatedBy → User`, and `moderatedAt`.

`status`: `Active` (default), `Matched`, `Claimed`, `Recovered`, `Closed`, `Archived`. Recovered requires `recoveredAt`; Closed requires `closedAt`. Neither may precede `occurredAt`. Report type and lifecycle status are deliberately different fields; the mock item `status: 'Lost'` maps to `reportType`, not lifecycle status.

`deletedAt` defaults to null. Reporting deletion sets it and archives the document, removes its uploaded files, and excludes it from API results while preserving references from other collections.

Indexes: unique optional reference; reporter/status/creation time; type/moderation/status/category/event time; campus/location/event time; `2dsphere` point; text search across title, description, brand and color. Private information is never part of the text index.

### matches — `Match`

Required immutable `lostItemId → Item` and `foundItemId → Item` must differ. `score` is required (0–100). Optional `scores` stores image, description, category, color, location, and dateTime component scores (each 0–100). `source` is required (`Manual` or `System`), with optional `algorithmVersion`. These are result-storage fields only; no score calculation or AI is implemented.

`status`: `New` (default), `Reviewed`, `Dismissed`, `Confirmed`. Non-New statuses require `reviewedBy → User` and `reviewedAt`; private `reviewNote` is optional. This is a single review state for the report pair, not separate per-user dismissal preferences.

Indexes: unique `(lostItemId, foundItemId)`; each report plus status/descending score; status/creation time for review queues.

### claims — `Claim`

Required immutable `foundItemId → Item` and `claimantId → User`; optional immutable `lostItemId → Item`, `matchId → Match`, and optional `referenceCode`. Required private `evidence` contains a description (10–5,000), optional verification answer, and up to five files (images/PDF, maximum 10 MiB each).

`status`: `Pending` (default), `UnderReview`, `NeedsInformation`, `Approved`, `Rejected`, `Withdrawn`. Approved/Rejected require `reviewedBy → User` and `reviewedAt`; optional `decisionReason` is private. A claimant cannot review their own claim. Lost and found IDs must differ.

Indexes: unique optional reference; unique `(foundItemId, claimantId)` so subsequent attempts reuse the original claim; partial unique found-item index for Approved status (at most one approved owner); claimant/status/date and found-item/status/date indexes; status/date review queue.

### conversations — `Conversation`

Required immutable `itemId → Item` and exactly two distinct immutable `participantIds → User`; optional immutable `claimId → Claim`. A validation hook derives `participantKey` by sorting the two participant IDs. The unique `(itemId, participantKey)` index prevents duplicate chats regardless of participant order, without applying incorrect multikey uniqueness to the participants array.

`status`: `Open` (default) or `Closed`; Closed requires `closedAt`. Optional `lastMessageAt` supports inbox sorting. Additional indexes: participants/status/last-message time and optional claim. Messages live separately, so conversation documents do not grow with chat history.

### messages — `Message`

Required immutable `conversationId → Conversation` and `senderId → User`. Optional `body` (10,000), up to five attachments (images/PDF, 10 MiB each), `editedAt`, and `deletedAt`. A nondeleted message needs text or an attachment; a deleted tombstone can have neither.

`readBy` stores up to two distinct `{ userId → User, readAt }` receipts. The sender cannot add their own read receipt. Conversation membership and sender authorization require future service checks. Indexes: `(conversationId, createdAt descending, _id descending)` for stable chat pagination; sender/date for moderation lookups. There is no content text index or TTL.

### notifications — `Notification`

Required immutable `recipientId → User`, optional immutable `actorId → User`, required `type` (`Match`, `Claim`, `Message`, `Report`, `Recovery`, `Dispute`, `System`), `title` (160), and `body` (2,000). Optional `relatedEntity: { model, id }` links a domain record. `readAt` defaults to null, meaning unread. Optional `deduplicationKey` identifies one delivered event.

Indexes: recipient/readAt/date; recipient/date; partial unique `(recipientId, deduplicationKey)` when a key is supplied. No email/push delivery or notification generation is implemented.

### recoveries — `Recovery`

Required immutable `claimId → Claim`, `foundItemId → Item`, `ownerId → User`, and `finderId → User`; optional immutable `lostItemId → Item`, optional `conversationId → Conversation` and `referenceCode`. Owner and finder must differ, as must the two report IDs.

`status`: `Pending` (default), `Arranged`, `Returned`, `Closed`, `Cancelled`, `Disputed`. Arranged requires private `handoffLocation` and `scheduledAt`. Returned/Closed require `ownerConfirmedAt`, `finderConfirmedAt` and `returnedAt`; Closed also requires `closedAt`, no earlier than return.

Up to 100 `milestones` store `{ stage, at, actorId?, note? }`. Stages match the UI: `ItemReported`, `MatchIdentified`, `ClaimSubmitted`, `OwnershipVerified`, `CommunicationEstablished`, `HandoffArranged`, `ItemReturned`, `CaseClosed`. History entries are explicit; status changes do not create them automatically. Detailed long-term action history belongs in auditlogs.

Indexes: unique optional reference; unique claim; partial unique found-item index for every status except Cancelled; owner/status/update time and finder/status/update time. A cancelled recovery is retained but does not prevent a later recovery under a different approved claim.

### disputes — `Dispute`

Required immutable `openedBy → User`, optional immutable `respondentId → User`, required immutable `targetModel` (`Item`, `Claim`, `Recovery`) and `targetId` (ObjectId using refPath), optional `referenceCode`. The opener and respondent cannot be the same user.

Required `reason`: `Ownership`, `SuspiciousListing`, `UnsafeHandoff`, `Misconduct`, `Other`. Required private `description` (10–5,000) and up to five private evidence files. `status`: `Open` (default), `UnderReview`, `Resolved`, `Dismissed`, `Withdrawn`. Optional `assignedTo → User`. Resolved/Dismissed require an independent `resolvedBy → User`, `resolvedAt`, and private `resolution` (3,000).

Indexes: unique optional reference; partial unique `(targetModel, targetId, openedBy)` for Open/UnderReview disputes; reviewer/status/date; opener/date; status/date. Admin role verification requires a future authorization service.

### auditlogs — `AuditLog`

Required immutable `actorType` (`User`, `System`), `action` (dot-separated identifier such as `claim.approved`), `outcome` (`Success`, `Failure`), `summary` (1,000), and `occurredAt` (defaults to now). User actions require `actorId → User`; system actions cannot claim a user actor. Optional immutable target link, UUID `sessionId`, `requestId`, and up to 50 distinct `changedFields` names.

Store field names and a safe summary, not password hashes, JWTs, private proof, request bodies, or arbitrary before/after document snapshots. Audit fields are immutable through normal Mongoose document updates; this is not a tamper-proof log. Append-only database permissions and retention policy must be applied when audit writing is implemented. Raw MongoDB access can bypass Mongoose and delete records. No TTL or automatic audit writer is added.

Indexes: actor/date; target model/ID/date; action/date; optional request ID.

## Relationship map

```mermaid
erDiagram
  User ||--o{ Session : authenticates
  User ||--o{ Item : reports
  Category ||--o{ Item : classifies
  Item ||--o{ Match : lost_or_found
  Item ||--o{ Claim : found_or_lost
  User ||--o{ Claim : submits
  Match o|--o{ Claim : supports
  Item ||--o{ Conversation : concerns
  User }o--o{ Conversation : participates
  Conversation ||--o{ Message : contains
  User ||--o{ Message : sends
  User ||--o{ Notification : receives
  Claim ||--o| Recovery : authorizes
  User ||--o{ Recovery : owner_or_finder
  User ||--o{ Dispute : opens
  User o|--o{ AuditLog : acts
```

Disputes target an Item, Claim or Recovery; notification/audit links can target any supported domain entity. Sessions use a separate UUID audit field rather than the ObjectId link.

## Constraints and future service responsibilities

Mongoose validation is not a foreign-key system. ObjectId casting checks shape, not existence. The following must be checked by future application code, using transactions where multiple documents change:

- Match IDs actually identify a Lost and a Found item; claims and recoveries refer to the same items as their match/claim.
- Claimants own any linked Lost report, do not claim their own Found report, and reviewers are authorized reporters/Admins.
- Recovery claims are Approved; owner/finder match their records; confirmations belong to those participants.
- Conversation participants are appropriate for the item/claim; message senders/read-receipt users belong to the conversation.
- Dispute reviewers have the Admin role; notification recipients may view linked resources.
- State transitions, temporal ordering across separate records, deletion/anonymization, and history updates are authorized and atomic where required.

Document-level cross-field validation runs with `await document.validate()` / `save()`. `validateSync()` does not run validation middleware. For lifecycle changes, load a document and use `save()` so those hooks and optimistic concurrency run. Query updates need `runValidators: true` for field validation but do not provide the same cross-field checks. Bulk/raw driver writes can bypass Mongoose; indexes remain the database-enforced uniqueness constraints. `unique` is an index declaration, not a Mongoose validator. Only a successful index build makes uniqueness effective. Partial indexes using `$in` require MongoDB 6.0 or newer.

## Verification

```sh
cd server
npm run typecheck
npm run test:schema
```

Model tests construct documents in memory and never persist fake users/reports. Initialization integration tests are opt-in: set `SCHEMA_TEST_MONGODB_URI` to a test instance before running `npm run test:schema`. That test creates a unique `tracenet_schema_test_*` database, seeds categories only, checks all collections/indexes, verifies repeated initialization preserves category values/timestamps and custom indexes, and drops only its generated test database. Without that variable, the integration test is explicitly skipped. The suite never uses the application's `MONGODB_URI` for test data. No MongoDB download or installation occurs in these tests.
