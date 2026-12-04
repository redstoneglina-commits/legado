-- Simulated internal mailbox only; never sends messages to real channels.
CREATE TABLE IF NOT EXISTS contact_messages (
  id TEXT PRIMARY KEY,
  sender_id TEXT NOT NULL,
  sender_role TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  recipient_role TEXT NOT NULL,
  topic TEXT NOT NULL CHECK (topic IN ('ASSISTED','ORIENTATION','CONTACT','REVIEW','RECEIVED')),
  protocol_code TEXT NOT NULL UNIQUE,
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  read_at TIMESTAMPTZ,
  CHECK (sender_id <> recipient_id)
);
CREATE INDEX IF NOT EXISTS contact_messages_recipient_idx ON contact_messages(recipient_id,created_at DESC);
CREATE INDEX IF NOT EXISTS contact_messages_sender_idx ON contact_messages(sender_id,created_at DESC);
