CREATE TABLE IF NOT EXISTS account_invitations (
  id SERIAL PRIMARY KEY,
  token_hash TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('officer', 'complainant')),
  invited_by INTEGER NOT NULL REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pending_account_invitation_email
  ON account_invitations (lower(email))
  WHERE used_at IS NULL AND revoked_at IS NULL;
