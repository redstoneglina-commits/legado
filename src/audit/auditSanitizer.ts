export class AuditProhibitedDataError extends Error {
  readonly code = 'AUDIT_PROHIBITED_DATA';
  readonly fieldPath: string;

  constructor(message: string, fieldPath: string) {
    super(message);
    this.name = 'AuditProhibitedDataError';
    this.fieldPath = fieldPath;
  }
}

const PROHIBITED_KEY_FRAGMENTS = [
  'password',
  'senha',
  'token',
  'secret',
  'segredo',
  'apikey',
  'authorization',
  'cookie',
  'cpf',
  'rg',
  'passport',
  'passaporte',
  'ssn',
  'biometri',
  'faceimage',
  'facial',
  'rawdocument',
  'documentcontent',
  'documentocompleto',
  'filecontent',
  'base64',
  'image',
  'imagem',
  'bankaccount',
  'contabancaria',
  'iban',
  'pix',
  'cvv',
  'cardnumber',
  'privatekey',
  'connectionstring',
  'database_url',
  'email',
  'telefone',
  'phone',
  'address',
  'endereco',
];

const PROHIBITED_VALUE_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'data-uri-image', regex: /data:image\/[a-z0-9.+-]+;base64,/i },
  { label: 'bearer-token', regex: /\bBearer\s+[A-Za-z0-9\-._~+/]+=*/i },
  { label: 'postgres-uri', regex: /postgres(?:ql)?:\/\/[^\s]+:[^\s]+@/i },
  { label: 'cpf-format', regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/ },
  { label: 'email-format', regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
];

const MAX_STRING_LENGTH = 500;
const MAX_DEPTH = 4;

function isProhibitedKey(key: string): boolean {
  const normalized = key.toLowerCase().replace(/[^a-z0-9_]/g, '');
  return PROHIBITED_KEY_FRAGMENTS.some((fragment) =>
    normalized.includes(fragment)
  );
}

function findProhibitedValuePattern(value: string): string | null {
  for (const pattern of PROHIBITED_VALUE_PATTERNS) {
    if (pattern.regex.test(value)) {
      return pattern.label;
    }
  }
  return null;
}

function validateAndCleanValue(
  value: unknown,
  path: string,
  depth: number
): unknown {
  if (depth > MAX_DEPTH) {
    throw new AuditProhibitedDataError(
      `Profundidade excessiva em metadados de auditoria (${path}).`,
      path
    );
  }

  if (
    value === null ||
    typeof value === 'boolean' ||
    typeof value === 'number'
  ) {
    return value;
  }

  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) {
      throw new AuditProhibitedDataError(
        `Valor excede o tamanho máximo permitido em auditoria (${path}).`,
        path
      );
    }
    const matchedPattern = findProhibitedValuePattern(value);
    if (matchedPattern) {
      throw new AuditProhibitedDataError(
        `Conteúdo proibido detectado (${matchedPattern}) em ${path}.`,
        path
      );
    }
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (Array.isArray(value)) {
    return value.map((item, idx) =>
      validateAndCleanValue(item, `${path}[${idx}]`, depth + 1)
    );
  }

  if (typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [key, entryVal] of Object.entries(
      value as Record<string, unknown>
    )) {
      const childPath = path ? `${path}.${key}` : key;
      if (isProhibitedKey(key)) {
        throw new AuditProhibitedDataError(
          `Chave proibida em metadados de auditoria: ${childPath}.`,
          childPath
        );
      }
      if (entryVal !== undefined) {
        cleaned[key] = validateAndCleanValue(entryVal, childPath, depth + 1);
      }
    }
    return cleaned;
  }

  throw new AuditProhibitedDataError(
    `Tipo não suportado em metadados de auditoria (${path}).`,
    path
  );
}

/**
 * Valida estritamente os metadados de auditoria, rejeitando qualquer dado
 * pessoal, documental, biométrico, bancário ou segredo antes da persistência.
 */
export function assertSafeAuditMetadata(
  metadata?: Record<string, unknown>
): Record<string, unknown> {
  if (!metadata) {
    return {};
  }
  return validateAndCleanValue(metadata, 'metadata', 0) as Record<
    string,
    unknown
  >;
}

/**
 * Remove/omite chaves proibidas e mascara padrões sensíveis em objetos auxiliares
 * antes de compor metadados de auditoria não sensíveis.
 */
export function omitProhibitedMetadata(
  input: Record<string, unknown>
): Record<string, unknown> {
  const sanitized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(input)) {
    if (isProhibitedKey(key)) {
      continue;
    }
    if (typeof val === 'string') {
      if (findProhibitedValuePattern(val) !== null || val.length > MAX_STRING_LENGTH) {
        continue;
      }
      sanitized[key] = val;
    } else if (
      val === null ||
      typeof val === 'boolean' ||
      typeof val === 'number'
    ) {
      sanitized[key] = val;
    } else if (Array.isArray(val)) {
      sanitized[key] = val
        .filter((item) => typeof item !== 'string' || findProhibitedValuePattern(item) === null)
        .slice(0, 20);
    } else if (val && typeof val === 'object' && !(val instanceof Date)) {
      sanitized[key] = omitProhibitedMetadata(val as Record<string, unknown>);
    }
  }
  return sanitized;
}

