# Lost and found reporting

The existing `items` collection stores both Lost and Found reports. Categories come from MongoDB. Existing authentication and records are preserved.

## Start

Set `MONGODB_URI` and `JWT_SECRET` in `server/.env`. From `server`, run `npm run db:init`, then `npm run dev`. From the project root, run `npm run dev` for the frontend. Initialization is repeatable and only seeds default categories.

## API

All endpoints require the existing login cookie. Writes also require an allowed Origin and `X-Requested-With: TRACENET`; the frontend supplies these automatically.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/categories` | Active categories |
| GET | `/api/items` | Visible, nonarchived reports |
| GET | `/api/items/mine` | Current user's reports |
| GET | `/api/items/admin` | Admin report management |
| GET | `/api/items/stats` | Admin database counts |
| GET | `/api/items/:id` | Report details |
| GET | `/api/items/:id/images/:key` | Authorized report image |
| POST | `/api/items` | Create a Lost or Found report |
| PATCH | `/api/items/:id` | Owner/Admin edits |
| PATCH | `/api/items/:id/status` | Owner status changes or Admin moderation |
| DELETE | `/api/items/:id` | Owner/Admin soft deletion |

Lists accept `q`, `reportType`, `status`, `categoryId`, `location`, `page`, `limit`, and `sort` (`newest` or `oldest`). Admin lists also accept `moderationStatus`. Page size defaults to 12 and cannot exceed 50. Responses include `items`, `total`, `page`, `limit`, and `pages`. Search treats user text literally and searches title, description, brand, color, and location.

Create/edit requests accept JSON, or multipart form data containing one `data` field with the JSON body and up to six `images` files. Required creation fields are `reportType`, `title`, `description`, `categoryId`, `location.name`, and `occurredAt`. Optional fields include `brand`, `color`, location details, and `privateDetails`. Dates cannot be in the future. Report type and reporter cannot be changed. An edit may supply `retainImageKeys`; omitted means keep existing images, and an empty array removes them all.

## Permissions and status

Owners and Admins can edit and delete reports. Other users cannot read private proof, moderation reasons, hidden/flagged reports, or archived reports. Image endpoints enforce the same visibility rules.

Owners can set Active, Recovered, or Closed. Reports already Matched or Claimed require an Admin to change status. Admins can set all model statuses and moderation to Visible, Flagged, or Hidden. Status updates record the required recovery/closure timestamps; they do not create claims, matches, or recovery records.

Deletion archives the document and sets `deletedAt`, retaining its ID and relationships. It disappears from lists and detail/image endpoints, and its image files are removed. There is no restore endpoint.

## Images

Multer accepts JPEG, PNG, and WEBP files, up to 10 MiB each and six images total per report. File extension, declared type, and decoded content are checked. Corrupt, animated, and over-25-megapixel images are rejected. Sharp strips metadata, resizes to fit 2000 × 2000 pixels, and stores WebP images with random filenames. Replaced images and images from failed saves are cleaned up.

Files default to `server/uploads/items`, which is excluded from Git. Optional `UPLOAD_DIR` selects another directory; an absolute path avoids dependence on the startup directory. Deploy with writable persistent storage and back up both MongoDB and this directory. Local file storage assumes a single backend instance. Database and filesystem writes are not one atomic transaction; an abrupt process failure can leave orphan files.

## Verification

Run `npm test` from `server`. Set `TEST_MONGODB_URI` to enable isolated authentication/reporting integration tests and `SCHEMA_TEST_MONGODB_URI` for initialization tests. Generated test databases are cleaned up; no database binaries are installed by these tests.

For browser tests, start both apps against a disposable database, initialize categories, seed a test Admin, and run `npm run test:e2e` from the project root. Configure `PLAYWRIGHT_BASE_URL`, `E2E_ADMIN_EMAIL`, and `E2E_ADMIN_PASSWORD` as needed. Browser tests create test accounts/reports and must not target production.

Coverage includes uploads and rejected files, the six-image boundary, CRUD, search/filter/pagination, private-field protection, ownership, Admin moderation, status changes, image cleanup, and the browser reporting workflow. Authentication regression tests cover registration, login, logout, session persistence, and role access. Production HTTPS deployment and the user's manually configured MongoDB connection require separate environment verification.

The backend now creates missing default categories automatically at startup, so a fresh database does not leave Create Report blocked. Existing categories, including deliberately inactive ones, are preserved. `npm run db:init` remains available to initialize all domain collections and indexes.
