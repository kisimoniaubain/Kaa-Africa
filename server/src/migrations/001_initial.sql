CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE user_role AS ENUM ('TENANT','LANDLORD','LAND_SELLER','ADMIN');
CREATE TYPE property_status AS ENUM ('DRAFT','PENDING_VERIFICATION','VERIFIED','SUSPENDED');
CREATE TYPE unit_status AS ENUM ('VACANT','HELD','OCCUPIED','MAINTENANCE');
CREATE TYPE booking_status AS ENUM ('AWAITING_PAYMENT','HELD_IN_ESCROW','HANDOVER_PENDING','COMPLETED','CANCELLED','EXPIRED','REFUND_PENDING','REFUNDED');
CREATE TYPE booking_tier AS ENUM ('VIEWING_HOLD','FULL_DEPOSIT');
CREATE TYPE payment_status AS ENUM ('PENDING','SUCCEEDED','FAILED','EXPIRED','REFUNDED');
CREATE TYPE ledger_direction AS ENUM ('DEBIT','CREDIT');

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role user_role NOT NULL DEFAULT 'TENANT',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE landlord_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id),
  verification_status TEXT NOT NULL DEFAULT 'PENDING',
  verified_at TIMESTAMPTZ,
  payout_account_ref TEXT
);

CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  landlord_id UUID NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  description TEXT,
  address TEXT NOT NULL,
  area TEXT,
  landmarks TEXT[],
  latitude NUMERIC(10,7),
  longitude NUMERIC(10,7),
  property_type TEXT NOT NULL,
  water_schedule TEXT,
  electricity_billing_type TEXT,
  garbage_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  security_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  wifi_ready BOOLEAN NOT NULL DEFAULT FALSE,
  parking_available BOOLEAN NOT NULL DEFAULT FALSE,
  status property_status NOT NULL DEFAULT 'DRAFT',
  last_verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  unit_code TEXT NOT NULL,
  unit_type TEXT NOT NULL,
  monthly_rent NUMERIC(12,2) NOT NULL,
  deposit_amount NUMERIC(12,2) NOT NULL,
  service_fee NUMERIC(12,2) NOT NULL DEFAULT 0,
  available_from DATE,
  status unit_status NOT NULL DEFAULT 'VACANT',
  last_verified_at TIMESTAMPTZ,
  UNIQUE(property_id, unit_code)
);

CREATE TABLE unit_media (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES units(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_id UUID NOT NULL REFERENCES units(id),
  tenant_id UUID NOT NULL REFERENCES users(id),
  tier booking_tier NOT NULL,
  status booking_status NOT NULL,
  amount_due NUMERIC(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'KES',
  hold_expires_at TIMESTAMPTZ,
  handover_code_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_bookings_active_unit
  ON bookings(unit_id)
  WHERE status IN ('AWAITING_PAYMENT','HELD_IN_ESCROW','HANDOVER_PENDING');

CREATE TABLE booking_events (
  id BIGSERIAL PRIMARY KEY,
  booking_id UUID NOT NULL REFERENCES bookings(id),
  event_type TEXT NOT NULL,
  actor_id UUID REFERENCES users(id),
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE payment_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id),
  provider TEXT NOT NULL,
  provider_merchant_ref TEXT UNIQUE,
  provider_receipt_no TEXT UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  amount NUMERIC(12,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  status payment_status NOT NULL DEFAULT 'PENDING',
  raw_callback_payload JSONB,
  callback_received_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE disputes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id),
  tenant_id UUID NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  resolution TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE ledger_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  currency CHAR(3) NOT NULL
);

CREATE TABLE ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id UUID NOT NULL REFERENCES ledger_accounts(id),
  booking_id UUID REFERENCES bookings(id),
  transaction_group_id UUID NOT NULL,
  direction ledger_direction NOT NULL,
  amount NUMERIC(12,2) NOT NULL CHECK (amount >= 0),
  currency CHAR(3) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO ledger_accounts(code,name,currency) VALUES
 ('ESCROW','Customer funds held in escrow','KES'),
 ('PROCESSOR_CLEARING','Payment processor clearing','KES'),
 ('LANDLORD_PAYABLE','Landlord payout payable','KES'),
 ('REFUND_PAYABLE','Approved refund payable','KES');
