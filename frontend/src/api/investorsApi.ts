import { investmentToApi } from "../lib/investmentPayload";
import { emptyInvestorProfile, normalizeRelationStatus } from "../lib/investorRules";
import { INVESTOR_KINDS, type CaepTerm, type InvestorKind } from "../lib/taxRules";
import { ApiError, apiFetch } from "./client";
import { contactInputToApi, type ContactInput } from "./contactsApi";
import { findZoneId, listZones, type Zone } from "./zonesApi";

// Investidores: endpoints do Flask em /api/investors (ver docs/api/investors.md).
// Um investidor é um contacto com perfil de investidor, mas são dois registos com ids diferentes:
// `id` é o do perfil (o das rotas) e `contactId` é o do contacto.

export interface InvestorProfile {
  /** Particular ou Empresa: decide o imposto sobre o lucro (IRS ou IRC). "" enquanto não se escolhe. */
  investorKind: InvestorKind | "";
  /** Prazo do CAEP. Só conta numa empresa. Ainda não é guardado no backend: vem sempre o valor por defeito. */
  caepTerm: CaepTerm;
  availableCapital: number;
  /** Conservador, Moderado ou Agressivo. */
  riskProfile: string;
  /** Nomes das zonas (tabela de zonas). */
  preferredZones: string[];
  /** Montante mínimo por investimento, em euros. Só aparece no perfil (não na listagem). */
  minAmount: number;
  /** Montante máximo por investimento, em euros: mínimo ≤ máximo ≤ capital disponível. */
  maxAmount: number;
  preferredTerms: string;
  /** Por contactar, Inativo, Qualificado ou Ativo (`RELATION_STATUSES`). */
  relationStatus: string;
  notes: string;
}

/** Dados do contacto mostrados com o investidor. */
export interface InvestorContact {
  name: string;
  email: string;
  phone: string;
  company: string;
  zone: string;
}

export interface Investor extends InvestorContact {
  /** Id do perfil de investidor, usado nas rotas. */
  id: number;
  /** Id do contacto em /contactos. */
  contactId: number;
  profile: InvestorProfile;
  /** Soma dos valores comprometidos nos investimentos. */
  committedCapital: number;
}

export type InvestmentReturnType = "Juro fixo" | "Participação nos lucros";

export interface Investment {
  id: number;
  operationId?: number;
  operationCode: string;
  committedValue: number;
  /** Partilha de lucros, em percentagem (número inteiro, 0–100). */
  profitSharePercent: number;
  participationPercent: number;
  /** Juro fixo ou Participação nos lucros. */
  returnType: string;
  returnRate: number;
  /** "2026-11-08" */
  agreementDate: string;
}

/** Investimento novo: a operação vai pelo id (`null` enquanto não se escolhe). */
export type InvestmentInput = Omit<Investment, "id" | "operationId" | "operationCode"> & { operationId: number | null };

export interface InvestorDetail extends Investor {
  investments: Investment[];
}

/** Novo investidor a partir de um contacto existente (sem o duplicar) ou de um contacto novo. */
export type NewInvestorInput = { profile: InvestorProfile } & ({ contactId: number } | { contact: ContactInput });

// ---- Formato do Flask ----

/** Dinheiro e percentagens vêm como texto ("180000.00"), ou null sem valor. */
type ApiDecimal = string | null;

interface ApiInvestment {
  id: number;
  committed_value: ApiDecimal;
  participation_percentage: ApiDecimal;
  return_type: string | null;
  return_rate: ApiDecimal;
  agreement_date: string | null;
  /** Partilha de lucros: o backend só guarda um número inteiro. */
  profit_division: number | null;
  operation: { id: number; code: string } | null;
}

interface ApiInvestor {
  id: number;
  type: string;
  available_capital: ApiDecimal;
  risk_profile: string | null;
  preferred_zones: Zone[];
  min_amount: ApiDecimal;
  max_amount: ApiDecimal;
  preferred_terms: string | null;
  relation_status: string;
  notes: string | null;
  committed_capital: ApiDecimal;
  contact: {
    id: number;
    name: string;
    email: string | null;
    phone_number: string | null;
    company_name: string | null;
    zone: Zone | null;
  };
}

interface ApiInvestorDetail extends ApiInvestor {
  investments: ApiInvestment[];
}

interface ApiInvestorPage {
  data: ApiInvestor[];
  pagination: { has_next: boolean };
}

const toNumber = (value: ApiDecimal) => Number(value ?? 0);

function fromApi(investor: ApiInvestor): Investor {
  const { contact } = investor;
  return {
    id: investor.id,
    contactId: contact.id,
    name: contact.name,
    email: contact.email ?? "",
    phone: contact.phone_number ?? "",
    company: contact.company_name ?? "",
    zone: contact.zone?.name ?? "",
    committedCapital: toNumber(investor.committed_capital),
    profile: {
      investorKind: INVESTOR_KINDS.find((kind) => kind === investor.type) ?? "",
      // TODO: ler do backend quando houver coluna para o prazo do CAEP. Até lá, o valor por defeito.
      caepTerm: emptyInvestorProfile.caepTerm,
      availableCapital: toNumber(investor.available_capital),
      riskProfile: investor.risk_profile ?? "",
      preferredZones: investor.preferred_zones.map((zone) => zone.name),
      minAmount: toNumber(investor.min_amount),
      maxAmount: toNumber(investor.max_amount),
      preferredTerms: investor.preferred_terms ?? "",
      relationStatus: normalizeRelationStatus(investor.relation_status),
      notes: investor.notes ?? "",
    },
  };
}

function detailFromApi(investor: ApiInvestorDetail): InvestorDetail {
  return {
    ...fromApi(investor),
    investments: investor.investments.map((investment) => ({
      id: investment.id,
      operationId: investment.operation?.id,
      operationCode: investment.operation?.code ?? "",
      committedValue: toNumber(investment.committed_value),
      profitSharePercent: investment.profit_division ?? 0,
      participationPercent: toNumber(investment.participation_percentage),
      returnType: investment.return_type ?? "",
      returnRate: toNumber(investment.return_rate),
      agreementDate: investment.agreement_date ?? "",
    })),
  };
}

/** Ids das zonas pelo nome. Uma zona que já não existe é recusada, em vez de se perder sem aviso. */
async function zoneIds(names: string[]): Promise<number[]> {
  if (!names.length) return [];
  const zones = await listZones();
  return names.map((name) => {
    const id = findZoneId(zones, name);
    if (id === undefined) throw new ApiError(400, "Zona inexistente", { preferred_zone_ids: ["One or more zones do not exist."] });
    return id;
  });
}

/** Perfil completo: no PATCH, `preferred_zone_ids` substitui a lista toda ([] tira todas). O CAEP não tem coluna. */
async function profileToApi(profile: InvestorProfile): Promise<Record<string, unknown>> {
  return {
    type: profile.investorKind,
    available_capital: profile.availableCapital,
    risk_profile: profile.riskProfile,
    preferred_zone_ids: await zoneIds(profile.preferredZones),
    min_amount: profile.minAmount,
    max_amount: profile.maxAmount,
    preferred_terms: profile.preferredTerms,
    relation_status: profile.relationStatus,
    notes: profile.notes,
  };
}

// ---- Pedidos ----

/** Todos os investidores (lê as páginas todas): os totais e o relatório da oportunidade precisam da lista completa. */
export async function listInvestors(): Promise<Investor[]> {
  const investors: Investor[] = [];
  for (let page = 1; ; page++) {
    const result = await apiFetch<ApiInvestorPage>(`/investors/?page=${page}&per_page=100`);
    investors.push(...result.data.map(fromApi));
    if (!result.pagination.has_next) return investors;
  }
}

export async function getInvestor(id: number): Promise<InvestorDetail> {
  return detailFromApi(await apiFetch<ApiInvestorDetail>(`/investors/${id}`));
}

export async function createInvestor(input: NewInvestorInput): Promise<InvestorDetail> {
  const body = await profileToApi(input.profile);
  if ("contactId" in input) body.contact_id = input.contactId;
  // Sem `roles`: o backend recusa `role_ids` e junta o papel Investidor sozinho.
  else body.new_contact = await contactInputToApi({ ...input.contact, roles: undefined });
  return detailFromApi(await apiFetch<ApiInvestorDetail>("/investors/add", { method: "POST", body: JSON.stringify(body) }));
}

export async function updateInvestorProfile(id: number, profile: InvestorProfile): Promise<InvestorDetail> {
  const body = await profileToApi(profile);
  return detailFromApi(await apiFetch<ApiInvestorDetail>(`/investors/${id}`, { method: "PATCH", body: JSON.stringify(body) }));
}

/** Soft delete do perfil e também do contacto: os dois deixam de aparecer. */
export async function deleteInvestor(id: number): Promise<void> {
  await apiFetch<void>(`/investors/${id}`, { method: "DELETE" });
}

/** Associa o investidor a uma operação. A resposta é o detalhe completo, já com o novo investimento. */
export async function createInvestment(investorId: number, input: InvestmentInput): Promise<InvestorDetail> {
  return detailFromApi(await apiFetch<ApiInvestorDetail>(`/investors/${investorId}/investments`, { method: "POST", body: JSON.stringify(investmentToApi(input)) }));
}
