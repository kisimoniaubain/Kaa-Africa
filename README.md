# Homelo

Homelo keeps tenant, rental-landlord, land-seller, and platform-owner access separate.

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
│       ├── db/                  # MongoDB connection, indexes, data migration and owner bootstrap
│       ├── migrations/          # Legacy PostgreSQL schema used as the import source
│       ├── middleware/          # JWT authentication and role checks
│       ├── routes/              # REST API endpoints
│       ├── services/            # Booking locks and payment/ledger logic
│       └── jobs/                # Hold expiry and payment reconciliation
├── docker-compose.yml           # PostgreSQL source for the one-time data migration
└── .env.example                 # Local configuration template (no real secrets)
```

## Local setup

1. Copy `.env.example` to `.env`. Set a new MongoDB Atlas `MONGODB_URI`, a unique `JWT_SECRET`, owner credentials, and provider/SMTP settings. Never commit `.env`.
2. Rotate any MongoDB password that has been shared, then put the replacement URI directly in `.env` (URL-encode special characters in the password).
3. Install dependencies: `npm install`.
4. Create MongoDB collections and indexes: `npm run db:migrate`.
5. To preserve the existing PostgreSQL records, start PostgreSQL with `docker compose up -d postgres`, confirm `DATABASE_URL` points to it, then run `npm run db:migrate-data`. The migration is one-time, refuses a non-empty target, and leaves PostgreSQL unchanged.
6. Create the private owner account: `npm run db:create-owner`.
7. Start the website and API in separate terminals: `npm run dev` and `npm run dev:api`.
8. Run the expiry/reconciliation and email-retry worker with `npm run dev:worker`.

The API and worker require MongoDB Atlas transactions (available on Atlas replica sets). Do not start them until the rotated `MONGODB_URI` is configured.

The local database values in Compose are development-only. Replace them and all placeholder secrets before deploying.
Welcome emails are queued during registration and sent by the API when SMTP is configured. Failed deliveries are retried by the worker.
