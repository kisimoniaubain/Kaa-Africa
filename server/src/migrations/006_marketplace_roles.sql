ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'PROPERTY_SELLER';
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'REAL_ESTATE_AGENT';
ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'REAL_ESTATE_AGENCY';

CREATE TABLE property_seller_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  verification_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE agent_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  license_number TEXT,
  verification_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE agencies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  registration_number TEXT,
  verification_status TEXT NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE agency_members (
  agency_id UUID NOT NULL REFERENCES agencies(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  member_role TEXT NOT NULL CHECK (member_role IN ('OWNER', 'AGENT')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (agency_id, user_id)
);

CREATE TABLE property_marketplace_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES users(id),
  agency_id UUID REFERENCES agencies(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT,
  listing_type TEXT NOT NULL CHECK (listing_type IN ('RENT', 'SALE')),
  property_type TEXT NOT NULL,
  location TEXT NOT NULL,
  price NUMERIC(14,2) NOT NULL CHECK (price > 0),
  currency CHAR(3) NOT NULL DEFAULT 'KES',
  bedrooms SMALLINT NOT NULL DEFAULT 0 CHECK (bedrooms >= 0),
  bathrooms SMALLINT NOT NULL DEFAULT 0 CHECK (bathrooms >= 0),
  size_sqft NUMERIC(12,2) CHECK (size_sqft IS NULL OR size_sqft > 0),
  status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
    CHECK (status IN ('PENDING_REVIEW', 'APPROVED', 'REJECTED')),
  reviewed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_property_marketplace_listings_owner
  ON property_marketplace_listings(created_by, created_at DESC);
CREATE INDEX idx_property_marketplace_listings_agency
  ON property_marketplace_listings(agency_id, created_at DESC);
CREATE INDEX idx_property_marketplace_listings_status
  ON property_marketplace_listings(status, created_at DESC);

CREATE TABLE property_enquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES property_marketplace_listings(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id),
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'RESPONDED', 'CLOSED')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_property_enquiries_listing ON property_enquiries(listing_id, created_at DESC);
