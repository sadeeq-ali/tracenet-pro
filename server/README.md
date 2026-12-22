# TRACENET PRO backend

Database schemas, relationships, constraints, and initialization are documented in [docs/database-schema.md](docs/database-schema.md). After setting `MONGODB_URI`, run `npm run db:init` from this directory to create collections/indexes and seed only default item categories.

Independent Node.js/Express backend using Mongoose. Requires Node.js 22.13+ and a running MongoDB instance. The React/Vite frontend keeps its existing commands and dependencies.

## Run locally

```sh
cd server
npm install
cp .env.example .env
# Set MONGODB_URI to your database URI and JWT_SECRET to a random secret.
npm run db:init
npm run dev
```

Nodemon restarts on source and environment changes. Run `npm run typecheck` to check types. For production, run `npm run build` followed by `npm start`; the build converts TypeScript in `src` to JavaScript in `dist`. Environment variables supplied by the process override `.env`; the file is always loaded from the server directory.

The default port is 4000. `CORS_ORIGINS` is a comma-separated allowlist, defaulting to Vite's `http://localhost:5174`. Add the actual frontend origin if Vite uses another host or port. CORS is a browser policy, not authentication.

```sh
curl http://localhost:4000/api/health
```

The health endpoint returns HTTP 200 with `status: "ok"` and `database: "connected"` after a successful database ping, or HTTP 503 if MongoDB becomes unavailable. Startup waits for MongoDB and exits with a nonzero code if it cannot connect. SIGINT/SIGTERM close HTTP connections and disconnect Mongoose.

## Structure

```text
src/
  server.ts       Express setup, routes, startup, and shutdown
  config/         Validated environment and database connection
  controllers/    HTTP request handlers
  routes/         API route registration
  middleware/     Central JSON error handling and 404 responses
  models/         Authentication and domain Mongoose schemas
  services/       Sessions, report permissions, and image storage
  utils/          Shared utilities and AppError
```

JSON bodies are limited to 1 MB. Unknown routes, malformed JSON, oversized bodies, disallowed origins, and unexpected errors receive centralized JSON error responses. Internal error details are not returned to clients. Authentication uses local MongoDB records, bcrypt and JWT cookies; no external authentication services or APIs are used.

Implementation references: [Express error handling](https://expressjs.com/en/guide/error-handling/) and [Mongoose connections](https://mongoosejs.com/docs/connections.html).

## Where to start reading

Start with `src/server.ts`: it creates Express, adds middleware, registers routes, calls `await connectDB()`, and starts listening with `app.listen()`. Database connection, startup indexes, default categories, and startup error handling live in `src/config/database.ts`. The `connectDB()` function prepares these before the API starts; the admin seed uses the connection-only `connectDatabase()` function. Safe shutdown is handled separately in `src/utils/shutdown.ts`. `express()` creates the application, `app.use()` adds a step for handling requests, and `app.listen()` starts the server on your chosen port.

Express uses Node's HTTP server internally. We do not need to import `node:http` or create that server ourselves. Some projects separate the Express setup into `app.ts` for testing, but this project keeps it in `server.ts` to make the flow easier to follow.

For the health endpoint, a request travels through `server.ts`, then `routes/index.ts`, then `controllers/healthController.ts`, which sends a JSON response. The `config` folder handles settings and MongoDB. The `middleware` folder handles authentication, roles, request checks and errors. `models` defines database records; `services` handles password checks, sessions, report permissions, and image storage.

## TypeScript basics

Backend files use `.ts`. React components use `.tsx` because they contain JSX (HTML-like markup). This backend does not need JSX. The development tool named `tsx` runs TypeScript files; it does not mean the files need a `.tsx` extension.

Types such as `message: string` describe what a value should contain and help catch mistakes before running the code. Imports use `.js` endings because those are the filenames Node runs after the production build; TypeScript finds the matching `.ts` source files automatically.

## Authentication setup

Provide `MONGODB_URI` yourself in `server/.env` (or the process environment). The app does not install MongoDB or configure Atlas. The database user needs permission to create the users/sessions collections and their indexes. `JWT_SECRET` must be a random secret of at least 32 characters. Generate one locally:

```sh
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Keep the secret only in the server environment, never in a `VITE_` variable. Existing `server/.env` files are not overwritten automatically.

Run the frontend with `npm run dev` from the project root, and the backend with `npm run dev` from `server`. Vite uses port 5174 and forwards `/api` to port 4000. It reports an error if 5174 is occupied instead of silently changing ports. If that port is occupied, set backend `PORT` and frontend `API_PROXY_TARGET` (see the root `.env.example`) to matching values. Set `CORS_ORIGINS` to the actual frontend origin, including its port. Use the same hostname consistently (for example `localhost` in both URLs).

| Method | Endpoint | Access |
| --- | --- | --- |
| POST | `/api/auth/register` | Public; name, email, password; always creates User |
| POST | `/api/auth/login` | Public; email, password, optional boolean rememberMe |
| POST | `/api/auth/logout` | Revokes the current session and clears its cookie |
| GET | `/api/auth/me` | Signed-in user; returns id, name, email, role |
| GET | `/api/users?page=1` | Admin only; 20 safe user records per page |

Passwords require at least 12 characters and at most 72 UTF-8 bytes, and are hashed with bcrypt cost 12. Email addresses are normalized and uniquely indexed. Request bodies cannot choose a role. Registration also signs the new user in. Login errors use the same message for an unknown email and incorrect password. Login and registration share a per-IP limit of 30 attempts per 15 minutes.

JWTs are stored only in HttpOnly, SameSite=Lax cookies, with Secure enabled in production. The default session lasts up to 8 hours; Remember me uses a persistent 30-day cookie and token. A MongoDB Session record enables immediate logout revocation. Each authenticated request checks session expiry and reads the current role from MongoDB. Logout affects the current session; other devices remain signed in. Expired Session records are cleaned up by MongoDB's TTL index.

Requests that change data must include JSON (or multipart form data for report uploads), an allowed `Origin`, and `X-Requested-With: TRACENET`. The frontend supplies these automatically. CORS permits credentials only for configured origins.

In production, use HTTPS and `NODE_ENV=production`. Serve the frontend and `/api` through the same origin, or use same-site HTTPS subdomains and set `VITE_API_URL` plus `CORS_ORIGINS`. Unrelated frontend/backend domains are not supported by the SameSite=Lax cookie policy. The production cookie uses the `__Host-` prefix with no Domain attribute. The in-memory rate limiter is intended for a single backend instance; multiple instances need a shared limiter store. Reverse proxies require an explicit trusted-proxy configuration appropriate to the deployment before relying on per-client IP limits.

## Create an Admin

Set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your private terminal environment or ignored `server/.env`, then run from `server`:

```sh
npm run seed:admin
```

There are no default Admin credentials. The seed applies registration validation and bcrypt hashing, creates an Admin only for a new email, leaves an existing Admin unchanged, and refuses to promote an existing User. Remove `ADMIN_PASSWORD` from the environment/file after seeding. Do not put passwords in command arguments, source code, or version control.

Users land on `/overview`; Admins land on `/admin`. The former demo role switch now displays the database role and cannot change it. Reloading restores the account through `/auth/me`; focus and periodic checks refresh the session. The top-bar logout button signs out. Browse Items, Item Details, My Reports, and Admin report management now use MongoDB records. Unrelated dashboard features still use demonstration data. Profile updates, password reset, account deletion, and role editing are not implemented; the corresponding controls do not perform account changes.

## Tests

From `server`, `npm test` builds TypeScript and runs validation tests. To run the full API suite, set `TEST_MONGODB_URI` to a test MongoDB instance before running it. The authentication and reporting integration suites create uniquely named `tracenet_test_*` and `tracenet_reports_test_*` databases and delete only those databases afterward. Reporting tests also use a temporary image directory. Without this variable it explicitly skips integration tests. No MongoDB binaries are installed or downloaded by the tests.

For browser tests, start the frontend and backend against a disposable test database, seed a test Admin, then run `npm run test:e2e` from the project root. Set `PLAYWRIGHT_BASE_URL` if the frontend is not at `http://localhost:5174`, and set `E2E_ADMIN_EMAIL` / `E2E_ADMIN_PASSWORD` for the Admin test. Tests use an existing Google Chrome installation and create test User accounts in that database. The Admin browser test and reporting moderation section are skipped when credentials are absent. Do not point browser tests at a production database.

References: [bcrypt](https://github.com/kelektiv/node.bcrypt.js), [jsonwebtoken](https://github.com/auth0/node-jsonwebtoken), and [Express cookie parser](https://expressjs.com/en/resources/middleware/cookie-parser/).

## Lost and found reporting

See [docs/item-reporting.md](docs/item-reporting.md) for endpoints, upload limits, permissions, and testing. Run `npm run db:init` after configuring your MongoDB URI so the report forms have their default categories. Report images are saved locally under `server/uploads/items` by default; use `UPLOAD_DIR` to choose a persistent directory for deployment.

The backend now creates missing default categories automatically at startup, so a fresh database does not leave Create Report blocked. Existing categories, including deliberately inactive ones, are preserved. `npm run db:init` remains available to initialize all domain collections and indexes.
