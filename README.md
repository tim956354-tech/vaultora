# ![Logo](public/logo.svg) Vaultora

A private team library with immutable file versions, scoped downloads and time-limited sharing.

[**Open the live app →**](https://vaultora-tim956354.netlify.app/)

Create an account or sign in to store files across devices. Netlify Blobs stores file contents and PostgreSQL tracks versions and access. Files must be smaller than 3 MiB each.

[**Open the interactive demo →**](https://tim956354-tech.github.io/vaultora/)

The GitHub Pages edition runs in your browser using sample data and IndexedDB. Changes stay on this device. Use Reset to start over. Try a file upload, a new version and a restore. Public sharing and cloud storage require the server.

Build this edition with `npm run build:pages`. The default build below uses the full Express API and PostgreSQL.

![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-336791)

![Desktop session](docs/screenshots/1366.png)

[Phone](docs/screenshots/375.png) · [Tablet](docs/screenshots/768.png) · [Wide desktop](docs/screenshots/1920.png)

## Features

Browse personal and shared drives, upload by drop or picker, move through folders, search tags and categories, preview media and PDF, manage viewers and editors, restore files and revoke links. The seed draws original PNG landscapes and creates a production brief and notes.

## Stack

React, React Router, TanStack Query, React Hook Form, Zod, Lucide, Vite, Tailwind CSS, Express 5, TypeScript, PostgreSQL and Prisma 7. The AWS SDK talks to a private S3 bucket.

## Architecture

One origin serves the browser client and REST API. [Request flow](docs/architecture.md) · [Schema](prisma/schema.prisma)

```mermaid
erDiagram
  User ||--o{ Session : opens
  User ||--o{ Member : joins
  Space ||--o{ Member : grants
  Space ||--o{ Item : contains
  Item ||--o{ Version : versions
  Item ||--o{ Star : favorites
  Item ||--o{ Share : exposes
  Space ||--o{ Activity : records
```

## Local demo

Run **docker compose up --build** from this folder with Docker Compose v2. Open [http://127.0.0.1:4412](http://127.0.0.1:4412) and choose **Explore demo**. The first start creates isolated credentials and persistent volumes. Use **docker compose down** to stop. Never expose the demo to a public network.

## Native development

Use Node 24.12+ and an empty local PostgreSQL database. Start a private S3-compatible service first. Copy .env.example to .env. Set DATABASE_URL to your connection string and ORIGIN to the exact browser origin without a trailing slash. PORT must match it. For local fixtures only set DEMO=true and generate a unique DEMO_PASSWORD of at least 12 characters. Set PW_CHANNEL=chrome to use installed Chrome.
Configure S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_KEY and S3_SECRET. Use a dedicated private bucket.

```sh
npm ci
npm run generate
npm run migrate
npm run seed
npm run build
npm start
```

Rebuild the client after edits. Use npm run dev to watch the API. The seed command is for demo mode only.

## API and tests

[API notes](docs/api.md) · [OpenAPI](docs/openapi.json) · [Deployment](docs/deployment.md)

Use a disposable demo database for tests. Tests insert data. Run npm run lint, npm run check, npm test, npm run build, npx playwright install chromium and npm run e2e. Playwright starts the server if needed. Stop older local instances before testing server changes.

## Decisions

Random object keys prevent filename collisions. The API checks membership before reading private bytes. Restore creates a new pointer to the immutable original. Links contain random tokens whose hashes expire. Folder moves serialize on the workspace row.

## Known limitations

Local uploads support JPG, PNG, WebP, PDF, TXT, WAV, MP3 and MP4 up to 16 MiB. MIME and signature checks do not replace malware scanning. Usage sums version sizes including restored references. File previews buffer whole objects. Sharing grants access to the latest version. Membership is workspace-wide. Demo email invitations are in-app only.

## Roadmap

Add resumable streaming uploads, automated quarantine, orphan cleanup and verified email.

## Netlify deployment

The production build runs `npm run generate` and `npm run build:cloud` with Node 24. The publish directory is `dist-cloud`. Netlify Functions forwards `/api/*` to Express. Each site has a separate managed PostgreSQL database. The function uses the platform-provided `NETLIFY_DB_URL` and canonical site URL, with demo sign-in disabled.

Deploy a clean checkout with `netlify deploy --prod` after linking the correct site. Keep database changes in sync between Prisma and `netlify/database/migrations`. Check `/api/health` and `/api/config` after deployment. GitHub Pages builds the independent browser demo.
