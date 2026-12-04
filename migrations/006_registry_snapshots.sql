-- Preserve the attributes visible when a distribution was recorded.
ALTER TABLE registry_allocations ADD COLUMN beneficiary_snapshot JSONB;
ALTER TABLE registry_allocations DISABLE TRIGGER USER;
UPDATE registry_allocations a SET beneficiary_snapshot=jsonb_build_object(
  'syntheticName',b.synthetic_name,'syntheticDocRef',b.synthetic_doc_ref,
  'residenceJurisdictionCode',b.residence_jurisdiction_code,'fictitiousAge',b.fictitious_age,
  'syntheticContactChannel',b.synthetic_contact_channel
) FROM beneficiaries b WHERE b.id=a.beneficiary_id;
ALTER TABLE registry_allocations ENABLE TRIGGER USER;
ALTER TABLE registry_allocations ALTER COLUMN beneficiary_snapshot SET NOT NULL;
CREATE OR REPLACE FUNCTION capture_registry_beneficiary_snapshot() RETURNS TRIGGER AS $$
BEGIN
  IF NEW.beneficiary_snapshot IS NULL THEN
    SELECT jsonb_build_object('syntheticName',b.synthetic_name,'syntheticDocRef',b.synthetic_doc_ref,
      'residenceJurisdictionCode',b.residence_jurisdiction_code,'fictitiousAge',b.fictitious_age,
      'syntheticContactChannel',b.synthetic_contact_channel)
      INTO NEW.beneficiary_snapshot FROM beneficiaries b WHERE b.id=NEW.beneficiary_id;
  END IF;
  RETURN NEW;
END; $$ LANGUAGE plpgsql;
CREATE TRIGGER trg_capture_beneficiary_snapshot BEFORE INSERT ON registry_allocations
  FOR EACH ROW EXECUTE FUNCTION capture_registry_beneficiary_snapshot();

-- Restore the exact guarded stage after a contestation is dismissed.
ALTER TABLE beneficiary_claims ADD COLUMN blocked_from_state TEXT;

-- A recorded contact relationship permits submitting representation evidence;
-- it does not authorize receiving funds without human verification.
CREATE TABLE beneficiary_guardian_designations (
  beneficiary_id TEXT NOT NULL REFERENCES beneficiaries(id),
  guardian_id TEXT NOT NULL REFERENCES guardians(id),
  designation_note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (beneficiary_id, guardian_id)
);
