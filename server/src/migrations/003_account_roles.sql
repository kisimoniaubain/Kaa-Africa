DROP TABLE IF EXISTS caretaker_assignments;

ALTER TYPE user_role RENAME TO user_role_previous;
CREATE TYPE user_role AS ENUM ('TENANT','LANDLORD','LAND_SELLER','ADMIN');

ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
ALTER TABLE users
  ALTER COLUMN role TYPE user_role
  USING (
    CASE role::text
      WHEN 'CARETAKER' THEN 'TENANT'
      ELSE role::text
    END
  )::user_role;
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'TENANT';

DROP TYPE user_role_previous;
