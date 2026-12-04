-- A case freezes a rule version. That version's parameters must never be edited.
-- Publish a new row/version to change policy; is_active controls new cases only.
CREATE OR REPLACE FUNCTION protect_jurisdiction_rule_version()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Versões de regras são imutáveis; desative a versão para novos casos.';
  END IF;
  IF (to_jsonb(OLD) - 'is_active') IS DISTINCT FROM (to_jsonb(NEW) - 'is_active') THEN
    RAISE EXCEPTION 'Parâmetros de regra são imutáveis; registre uma nova versão.';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER jurisdiction_rules_immutable
BEFORE UPDATE OR DELETE ON jurisdiction_rule_sets
FOR EACH ROW EXECUTE FUNCTION protect_jurisdiction_rule_version();
