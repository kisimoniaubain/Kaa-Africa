CREATE TABLE external_data_imports (
  source TEXT PRIMARY KEY,
  imported_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
