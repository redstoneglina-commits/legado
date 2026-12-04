import type { ActorRole } from '../db/types.js';

export type JurisdictionCode = string;

export interface BeneficiaryAllocationInput {
  beneficiaryId?: string;
  syntheticName: string;
  syntheticDocRef: string;
  residenceJurisdictionCode: JurisdictionCode;
  fictitiousAge: number;
  syntheticContactChannel: string;
  percentage: number;
  unawareOfInvestment?: boolean;
  instructionNote?: string;
}

export interface SaveDistributionInput {
  structureId: string;
  instructionsNote: string;
  allocations: BeneficiaryAllocationInput[];
  trustedPersonIds?: [string, string, string];
  expectedVersionNumber?: number;
}

export class RegistryValidationError extends Error {
  readonly code = 'REGISTRY_VALIDATION_ERROR';
  readonly httpStatus = 422;
  readonly details?: Record<string, unknown>;

  constructor(message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'RegistryValidationError';
    this.details = details;
  }
}

export class RegistryPermissionError extends Error {
  readonly code = 'REGISTRY_PERMISSION_DENIED';
  readonly httpStatus = 403;

  constructor(message: string) {
    super(message);
    this.name = 'RegistryPermissionError';
  }
}

export class RegistryLockedError extends Error {
  readonly code = 'REGISTRY_LOCKED_BY_CASE';
  readonly httpStatus = 409;

  constructor(message: string) {
    super(message);
    this.name = 'RegistryLockedError';
  }
}

export class RegistryNotFoundError extends Error {
  readonly code = 'REGISTRY_NOT_FOUND';
  readonly httpStatus = 404;

  constructor(message: string) {
    super(message);
    this.name = 'RegistryNotFoundError';
  }
}

const REAL_PII_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'CPF real', regex: /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\b\d{11}\b/ },
  { label: 'e-mail real', regex: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i },
  { label: 'telefone real', regex: /\+\d{2}\s?\(?\d{2}\)?\s?\d{4,5}-?\d{4}/ },
];

const ALLOWED_JURISDICTIONS: ReadonlySet<string> = new Set([
  'LUMINA_A',
  'BRUMALIA_B',
]);

export function assertCanEditRegistry(role: ActorRole): void {
  if (role !== 'HOLDER' && role !== 'ADVISOR') {
    throw new RegistryPermissionError(
      `Perfil ${role} não tem permissão para cadastrar ou editar beneficiários.`
    );
  }
}

function assertSyntheticText(value: string, fieldLabel: string): string {
  if (typeof value !== 'string' || value.trim().length < 2) {
    throw new RegistryValidationError(
      `Campo obrigatório inválido ou vazio: ${fieldLabel}.`,
      { field: fieldLabel }
    );
  }
  const trimmed = value.trim();
  for (const pat of REAL_PII_PATTERNS) {
    if (pat.regex.test(trimmed)) {
      throw new RegistryValidationError(
        `Uso de ${pat.label} é proibido em ${fieldLabel}. Utilize apenas identificadores sintéticos.`,
        { field: fieldLabel }
      );
    }
  }
  return trimmed;
}

function toBasisPoints(percentage: unknown, index: number): number {
  if (typeof percentage !== 'number' || !Number.isFinite(percentage)) {
    throw new RegistryValidationError(
      `Beneficiário #${index + 1}: percentual deve ser um número válido.`,
      { index }
    );
  }
  if (percentage <= 0) {
    throw new RegistryValidationError(
      `Beneficiário #${index + 1}: percentual deve ser maior que 0% (recebido ${percentage}%).`,
      { index, percentage }
    );
  }
  if (percentage > 100) {
    throw new RegistryValidationError(
      `Beneficiário #${index + 1}: percentual não pode exceder 100% (recebido ${percentage}%).`,
      { index, percentage }
    );
  }
  const bps = Math.round(percentage * 100);
  if (Math.abs(percentage * 100 - bps) > 0.001) {
    throw new RegistryValidationError(
      `Beneficiário #${index + 1}: informe no máximo duas casas decimais no percentual.`,
      { index, percentage }
    );
  }
  return bps;
}

export interface NormalizedAllocation {
  beneficiaryId?: string;
  syntheticName: string;
  syntheticDocRef: string;
  residenceJurisdictionCode: JurisdictionCode;
  fictitiousAge: number;
  syntheticContactChannel: string;
  percentageBps: number;
  percentageFormatted: string;
  unawareOfInvestment: boolean;
  instructionNote: string;
}

export function validateDistributionInput(
  input: SaveDistributionInput,
  holderId?: string,
  allowedJurisdictions: ReadonlySet<string> = ALLOWED_JURISDICTIONS
): {
  instructionsNote: string;
  allocations: NormalizedAllocation[];
  totalBps: number;
} {
  if (!input || !Array.isArray(input.allocations) || input.allocations.length === 0) {
    throw new RegistryValidationError(
      'A lista de beneficiários não pode estar vazia. Adicione ao menos um beneficiário totalizando 100%.'
    );
  }

  if(input.allocations.length>100 || (input.instructionsNote!==undefined && typeof input.instructionsNote!=='string')) throw new RegistryValidationError('Instruções inválidas ou limite de 100 beneficiários excedido.');
  const seenIds = new Set<string>();
  const seenDocs = new Set<string>();
  const normalized: NormalizedAllocation[] = [];
  let totalBps = 0;

  for (let i = 0; i < input.allocations.length; i++) {
    const item = input.allocations[i]!;
    if(!item||typeof item!=='object'||Array.isArray(item)||(item.beneficiaryId!==undefined&&typeof item.beneficiaryId!=='string')||(item.instructionNote!==undefined&&typeof item.instructionNote!=='string')||(item.unawareOfInvestment!==undefined&&typeof item.unawareOfInvestment!=='boolean'))throw new RegistryValidationError(`Beneficiário #${i+1}: estrutura de campos inválida.`);
    const syntheticName = assertSyntheticText(
      item.syntheticName,
      `nome do beneficiário #${i + 1}`
    );
    const syntheticDocRef = assertSyntheticText(
      item.syntheticDocRef,
      `identificador sintético do beneficiário #${i + 1}`
    );
    const syntheticContactChannel = assertSyntheticText(
      item.syntheticContactChannel,
      `canal sintético do beneficiário #${i + 1}`
    );

    if (!allowedJurisdictions.has(item.residenceJurisdictionCode)) {
      throw new RegistryValidationError(
        `Beneficiário #${i + 1}: jurisdição inválida (${String(item.residenceJurisdictionCode)}). Escolha uma jurisdição cadastrada.`,
        { index: i }
      );
    }

    if (
      typeof item.fictitiousAge !== 'number' ||
      !Number.isInteger(item.fictitiousAge) ||
      item.fictitiousAge < 0 ||
      item.fictitiousAge > 130
    ) {
      throw new RegistryValidationError(
        `Beneficiário #${i + 1}: idade fictícia deve ser um inteiro entre 0 e 130.`,
        { index: i }
      );
    }

    const bps = toBasisPoints(item.percentage, i);
    totalBps += bps;

    const cleanId = item.beneficiaryId?.trim() || undefined;
    if (cleanId) {
      if (seenIds.has(cleanId)) {
        throw new RegistryValidationError(
          `Beneficiário duplicado na lista (${syntheticName}). Cada beneficiário pode aparecer apenas uma vez.`,
          { beneficiaryId: cleanId }
        );
      }
      seenIds.add(cleanId);
    }

    const docKey = syntheticDocRef.toUpperCase();
    if (seenDocs.has(docKey)) {
      throw new RegistryValidationError(
        `Beneficiário duplicado com mesmo identificador sintético (${syntheticDocRef}).`,
        { syntheticDocRef }
      );
    }
    seenDocs.add(docKey);

    normalized.push({
      beneficiaryId: cleanId,
      syntheticName,
      syntheticDocRef,
      residenceJurisdictionCode: item.residenceJurisdictionCode,
      fictitiousAge: item.fictitiousAge,
      syntheticContactChannel,
      percentageBps: bps,
      percentageFormatted: (bps / 100).toFixed(2),
      unawareOfInvestment: Boolean(item.unawareOfInvestment),
      instructionNote: (item.instructionNote ?? '').trim().slice(0, 300),
    });
  }

  if (totalBps !== 10000) {
    const currentPct = (totalBps / 100).toFixed(2);
    if (totalBps < 10000) {
      const missingPct = ((10000 - totalBps) / 100).toFixed(2);
      throw new RegistryValidationError(
        `A soma dos percentuais deve ser exatamente 100%. Soma atual: ${currentPct}% (faltam ${missingPct}%).`,
        { totalPercent: Number(currentPct), missingPercent: Number(missingPct) }
      );
    }
    const excessPct = ((totalBps - 10000) / 100).toFixed(2);
    throw new RegistryValidationError(
      `A soma dos percentuais deve ser exatamente 100%. Soma atual: ${currentPct}% (excedeu ${excessPct}%).`,
      { totalPercent: Number(currentPct), excessPercent: Number(excessPct) }
    );
  }

  if (input.trustedPersonIds !== undefined) {
    if(!Array.isArray(input.trustedPersonIds)||input.trustedPersonIds.length!==3||input.trustedPersonIds.some(id=>typeof id!=='string'||!id.trim()))throw new RegistryValidationError('Informe três pessoas de confiança válidas.');
    const uniqueWitnesses = new Set(input.trustedPersonIds);
    if (uniqueWitnesses.size !== 3) {
      throw new RegistryValidationError(
        'São necessárias exatamente 3 pessoas de confiança distintas.'
      );
    }
    for (const wId of uniqueWitnesses) {
      if (seenIds.has(wId) || (holderId && wId === holderId)) {
        throw new RegistryValidationError(
          `Pessoa de confiança (${wId}) não pode coincidir com titular ou beneficiário.`
        );
      }
    }
  }

  return {
    instructionsNote: (input.instructionsNote ?? '').trim().slice(0, 500),
    allocations: normalized,
    totalBps,
  };
}

