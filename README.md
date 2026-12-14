# Kaa Africa

Kaa Africa keeps tenant, rental-landlord, land-seller, and platform-owner access separate.

## Accounts and dashboards

- **Tenant** registers publicly and gets the tenant booking dashboard.
- **Landlord** registers publicly, gets a landlord profile, and manages rental properties and units at `/dashboard`.
- **Land seller** registers publicly and manages separate land-sale listings at `/seller-dashboard`.
- **Platform owner** uses the private `/owner` dashboard. Owner accounts cannot be created through public registration; bootstrap one using the command below.

## Folder structure

```text
Homlo/
├── src/                         # React 19 + TypeScript + Router + Tailwind website
├── server/
│   └── src/
│       ├── db/                  # PostgreSQL connection, migrations and owner bootstrap
│       ├── migrations/          # PostgreSQL relational schema
│       ├── middleware/          # JWT authentication and role checks
│       ├── routes/              # REST API endpoints
│       ├── services/            # Booking locks and payment/ledger logic
│       └── jobs/                # Hold expiry and payment reconciliation
├── docker-compose.yml           # Local PostgreSQL development database
└── .env.example                 # Local configuration template (no real secrets)
```

## Local setup

1. Copy `.env.example` to `.env`. Set a unique `JWT_SECRET`, owner credentials, and provider/SMTP settings. Never commit `.env`.
2. Start Docker Desktop, then start the project PostgreSQL service: `docker compose up -d postgres`. It uses host port `5433` to avoid conflicting with a local PostgreSQL installation.
3. Install dependencies: `npm install`.
4. Set `DATABASE_URL` to the PostgreSQL connection string (the Compose default is `postgresql://postgres:postgres@localhost:5433/homelo`).
5. Apply the schema: `npm run db:migrate`.
6. Create the private owner account: `npm run db:create-owner`.
7. Start the website and API in separate terminals: `npm run dev` and `npm run dev:api`.
8. Run the expiry/reconciliation and email-retry worker with `npm run dev:worker`.

The API and worker require the PostgreSQL schema to be applied before startup. Legacy application records have been copied to PostgreSQL; the previous MongoDB source was left unchanged.

The local database values in Compose are development-only. Replace them and all placeholder secrets before deploying.
Welcome emails are queued during registration and sent by the API when SMTP is configured. Failed deliveries are retried by the worker.

## Single-service Render deployment

- Set the service root directory to the project root.
- Use `npm install && npm run build` as the build command and `npm start` as the start command.
- Connect a Render PostgreSQL database and set `DATABASE_URL` to its internal connection URL. Set `JWT_SECRET` and any optional SMTP or payment settings in the service environment.
- The `npm start` command applies pending migrations before starting the service.

The Node service serves the built website at `/` and the API under `/api`.

## Android app

The Android app uses Capacitor to package the React client and connects to the deployed API at `VITE_API_URL`.
Its launcher icon and native launch screen use the site favicon; the in-app startup overlay plays the existing logo video.
The current debug APK is available at `/downloads/kaa-africa.apk` on the deployed website.

1. Set `VITE_API_URL` in `.env.production` to the public API base URL, ending in `/api`.
2. Deploy the server changes so it allows requests from Capacitor's Android WebView origin (`https://localhost`).
3. Run `npm run mobile:sync` to build the client and copy it into the Android project.
4. Run `npm run mobile:open` to open the project in Android Studio, or `npm run mobile:run` with an emulator/device connected.

Android Studio can generate a debug APK or a signed release bundle from the Android project. Keep the app ID in `capacitor.config.ts` stable after publishing.
