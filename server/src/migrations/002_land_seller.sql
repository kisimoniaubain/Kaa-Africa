ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'LAND_SELLER';

CREATE TABLE IF NOT EXISTS land_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT,
  location TEXT NOT NULL,
  land_size TEXT NOT NULL,
  price NUMERIC(14,2) NOT NULL CHECK (price > 0),
  currency CHAR(3) NOT NULL DEFAULT 'KES',
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','PENDING_REVIEW','PUBLISHED','SOLD')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_land_listings_published
  ON land_listings(status, location);
