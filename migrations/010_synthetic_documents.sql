-- Text only; no real documents, biometrics or object storage.
CREATE TABLE IF NOT EXISTS synthetic_documents (
  evidence_id TEXT PRIMARY KEY REFERENCES evidences(id) ON DELETE RESTRICT,
  content TEXT NOT NULL CHECK (length(content) BETWEEN 1 AND 12000),
  sha256 TEXT NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
