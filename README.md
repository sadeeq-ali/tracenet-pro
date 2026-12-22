# TRACENET PRO

React + Vite frontend with an Express + MongoDB backend. Use Node.js 22.13 or newer and npm.

## Run the project

Install dependencies once, or after pulling dependency changes:

```sh
npm ci
npm ci --prefix server
```

Create `server/.env` using `server/.env.example` as a guide. Keep your existing `.env` if you already have one. Set:

- `MONGODB_URI`: your MongoDB connection URI.
- `JWT_SECRET`: a random secret of at least 32 characters.
- `PORT`: backend port, normally `4000`.
- `CORS_ORIGINS`: frontend address, normally `http://localhost:5174`.

Start the backend in one terminal:

```sh
npm run dev --prefix server
```

Start the frontend in another terminal:

```sh
npm run dev
```

Open `http://localhost:5174`. Missing default report categories are added when the backend starts. Registration creates a User account; Admin creation is documented in [server/README.md](server/README.md).

## Where to edit

| What you want to change | File or folder |
| --- | --- |
| Backend entry point | `server/src/server.ts` |
| Read environment settings | `server/src/config/env.ts` |
| Connect MongoDB | `server/src/config/database.ts` |
| API URLs | `server/src/routes/index.ts` — all routes in one file |
| Handle requests | `server/src/controllers/` |
| Database fields | `server/src/models/` |
| Login and main layout | `components/tracenet-app.tsx` |
| Lost/found reporting screens | `components/reporting/report-screens.tsx` |
| Frontend styling | `app/tracenet.css` |

A backend request follows: **route → middleware → controller → service/model → response**.

Vite and TypeScript configs are required to run/build the app. PostCSS handles the existing styles. Nodemon restarts the backend during development. Environment validation, cookie protection, permissions, and upload checks are kept to protect accounts and reports. The database models also preserve the schema already designed for future features.

## Checks and further setup

```sh
npm run build
npm run build --prefix server
npm test --prefix server
```

Database integration tests need separate test database settings; see [backend documentation](server/README.md). Browser tests use `npm run test:e2e` with both apps running against a disposable database.

For the Windows Rollup fix, see [Windows development](docs/windows-development.md). Keep the Rollup WebAssembly alias and override in `package.json`; they prevent reinstalling the native Rollup file that Windows blocked.
