import { phaseDisplayName } from "../lib/phases";
import { apiFetch } from "./client";

// Imóveis: endpoints do Flask em /api/properties (ver docs/api/properties.md).
// Cada imóvel nasce com uma lead (lead_id obrigatório), por isso a lista mostra também os que ainda não foram comprados.

/** Onde está o imóvel no processo: só a lead, já em oportunidade ou já em operação. */
export type PropertyStage = "lead" | "opportunity" | "operation";

export const PROPERTY_STAGE_LABELS: Record<PropertyStage, string> = {
  lead: "Lead",
  opportunity: "Oportunidade",
  operation: "Operação",
};

export interface PropertySummary {
  id: number;
  /** "IMO-12" */
  code: string;
  /** Vazio quando ainda não se sabe (imóvel criado a partir de uma lead). */
  address: string;
  zoneId: number | null;
  zone: string;
  typology: string;
  propertyType: string;
  saleMotive: string;
  contactOwns: boolean;
  district: string;
  areaM2: number | null;
  askingPrice: number | null;
  vvr: number | null;
  /** Lucro estimado guardado no imóvel. */
  profit: number | null;
  /** "aaaa-mm-dd" */
  visitDate?: string;
  stage: PropertyStage;
  /** Nome da fase atual da oportunidade ou da operação. */
  stagePhase: string | null;
  leadId: number;
  leadStatus: string | null;
  contactId: number | null;
  contactName: string | null;
}

export interface PropertyDetail extends PropertySummary {
  constructionYear?: number;
  sourceUrl?: string;
  notes?: string;
  condition?: string;
  energyCertificate?: string;
  maxProposal: number | null;
  firstProposal: number | null;
  listedWithAgency: boolean | null;
  advertisedOnline: boolean | null;
}

/** Oportunidade ou operação sobre este imóvel (GET /properties/:id/links). */
export interface PropertyRelatedRecord {
  kind: "opportunity" | "operation";
  id: number;
  name: string;
  phase: string;
}

/** Campos editáveis no formulário completo. Os opcionais vazios são enviados como null. */
export interface PropertyInput {
  address: string;
  typology: string;
  zoneId: string;
  propertyType: string;
  saleMotive: string;
  contactOwns: string;
  district: string;
  listedWithAgency: string;
  advertisedOnline: string;
  areaM2: number;
  constructionYear?: number;
  askingPrice: number;
  vvr: number;
  visitDate?: string;
  sourceUrl?: string;
  notes?: string;
  /** Primeira proposta e proposta máxima (o backend exige primeira ≤ máxima). 0 = sem valor. */
  firstProposal: number;
  maxProposal: number;
  /** Estado de conservação (`property_condition`). */
  condition: string;
  energyCertificate: string;
}

/** Campos do imóvel pedidos ao criar uma lead (tarefa 10). */
export interface CompactPropertyValues {
  propertyType: string;
  saleMotive: string;
  zoneId: string;
  contactOwns: string;
  typology: string;
  address: string;
  district: string;
  /** Valores em euros; 0 = por indicar. */
  askingPrice: number;
  vvr: number;
  firstProposal: number;
  maxProposal: number;
}

export interface PropertySearch {
  q?: string;
  zoneId?: string;
  typology?: string;
  propertyType?: string;
  saleMotive?: string;
  stage?: string;
  page?: number;
  perPage?: number;
}

export interface PropertyPage {
  properties: PropertySummary[];
  total: number;
  pages: number;
}

// ---- Formato do Flask ----

interface ApiProperty {
  id: number;
  code: string;
  zone: { id: number; name: string } | null;
  property_type: string | null;
  sale_motive: string | null;
  contact_owns: boolean | null;
  lead_id: number;
  contact_id: number | null;
  source_url: string | null;
  address: string | null;
  typology: string | null;
  area_m2: string | null;
  asking_price: string | null;
  vvr: string | null;
  profit: string | null;
  max_proposal: string | null;
  first_proposal: string | null;
  visit_date: string | null;
  notes: string | null;
  property_condition: string | null;
  construction_year: number | null;
  energy_certificate: string | null;
  district: string | null;
  listed_with_agency: boolean | null;
  advertised_online: boolean | null;
  stage: PropertyStage;
  stage_phase: string | null;
  lead_status: string | null;
  contact_name: string | null;
}

interface Paginated<T> {
  data: T[];
  pagination: { page: number; per_page: number; total: number; pages: number; has_next: boolean };
}

interface ApiLinks {
  data: {
    lead?: { id: number; code: string; status: string };
    opportunity?: { id: number; code?: string; phase?: string | { name: string } };
    operation?: { id: number; code?: string; phase?: string | { name: string } };
  };
}

/** "250000.00" → 250000; null fica null. */
const toNumber = (value: string | null): number | null => (value === null || value === undefined ? null : Number(value));
/** 250000 → "250000.00"; 0 ou vazio → null (o backend só aceita valores > 0). */
const toDecimal = (value: number | undefined): string | null => (value && value > 0 ? value.toFixed(2) : null);
const yesNo = (value: string): boolean | null => (value === "Sim" ? true : value === "Não" ? false : null);

function fromApi(item: ApiProperty): PropertyDetail {
  return {
    id: item.id,
    code: item.code,
    address: item.address ?? "",
    zoneId: item.zone?.id ?? null,
    zone: item.zone?.name ?? "",
    typology: item.typology ?? "",
    propertyType: item.property_type ?? "",
    saleMotive: item.sale_motive ?? "",
    contactOwns: !!item.contact_owns,
    district: item.district ?? "",
    areaM2: toNumber(item.area_m2),
    askingPrice: toNumber(item.asking_price),
    vvr: toNumber(item.vvr),
    profit: toNumber(item.profit),
    visitDate: item.visit_date ? item.visit_date.slice(0, 10) : undefined,
    stage: item.stage ?? "lead",
    stagePhase: item.stage_phase ? phaseDisplayName(item.stage_phase) : null,
    leadId: item.lead_id,
    leadStatus: item.lead_status ?? null,
    contactId: item.contact_id ?? null,
    contactName: item.contact_name ?? null,
    constructionYear: item.construction_year ?? undefined,
    sourceUrl: item.source_url ?? undefined,
    notes: item.notes ?? undefined,
    condition: item.property_condition ?? undefined,
    energyCertificate: item.energy_certificate ?? undefined,
    maxProposal: toNumber(item.max_proposal),
    firstProposal: toNumber(item.first_proposal),
    listedWithAgency: item.listed_with_agency ?? null,
    advertisedOnline: item.advertised_online ?? null,
  };
}

/** Corpo do PATCH no formato do backend. */
function toApi(input: PropertyInput): Record<string, unknown> {
  return {
    address: input.address.trim() || null,
    typology: input.typology || null,
    zone_id: Number(input.zoneId),
    property_type: input.propertyType,
    sale_motive: input.saleMotive,
    contact_owns: input.contactOwns === "Sim",
    district: input.district || null,
    listed_with_agency: yesNo(input.listedWithAgency),
    advertised_online: yesNo(input.advertisedOnline),
    area_m2: toDecimal(input.areaM2),
    construction_year: input.constructionYear ?? null,
    asking_price: toDecimal(input.askingPrice),
    vvr: toDecimal(input.vvr),
    visit_date: input.visitDate || null,
    // O backend não aceita null num URL; um URL vazio simplesmente não é enviado.
    ...(input.sourceUrl?.trim() ? { source_url: input.sourceUrl.trim() } : {}),
    notes: input.notes?.trim() || null,
    first_proposal: toDecimal(input.firstProposal),
    max_proposal: toDecimal(input.maxProposal),
    property_condition: input.condition || null,
    energy_certificate: input.energyCertificate || null,
  };
}

/** Valores do imóvel no formulário completo. */
export function propertyToInput(property: PropertyDetail): PropertyInput {
  const yesNoText = (value: boolean | null) => (value === true ? "Sim" : value === false ? "Não" : "");
  return {
    address: property.address,
    typology: property.typology,
    zoneId: property.zoneId ? String(property.zoneId) : "",
    propertyType: property.propertyType,
    saleMotive: property.saleMotive,
    contactOwns: property.contactOwns ? "Sim" : "Não",
    district: property.district,
    listedWithAgency: yesNoText(property.listedWithAgency),
    advertisedOnline: yesNoText(property.advertisedOnline),
    areaM2: property.areaM2 ?? 0,
    constructionYear: property.constructionYear,
    askingPrice: property.askingPrice ?? 0,
    vvr: property.vvr ?? 0,
    visitDate: property.visitDate,
    sourceUrl: property.sourceUrl,
    notes: property.notes,
    firstProposal: property.firstProposal ?? 0,
    maxProposal: property.maxProposal ?? 0,
    condition: property.condition ?? "",
    energyCertificate: property.energyCertificate ?? "",
  };
}

// ---- Pedidos ----

/** Pesquisa com filtros e paginação do backend (GET /api/properties/search). */
export async function searchProperties({ q = "", zoneId, typology, propertyType, saleMotive, stage, page = 1, perPage = 20 }: PropertySearch = {}): Promise<PropertyPage> {
  const params = new URLSearchParams({ page: String(page), per_page: String(perPage) });
  // O backend recusa pesquisas com um só carácter.
  if (q.trim().length >= 2) params.set("q", q.trim());
  if (zoneId) params.set("zone_id", zoneId);
  if (typology) params.set("typology", typology);
  if (propertyType) params.set("property_type", propertyType);
  if (saleMotive) params.set("sale_motive", saleMotive);
  if (stage) params.set("stage", stage);
  const result = await apiFetch<Paginated<ApiProperty>>(`/properties/search?${params}`);
  return { properties: result.data.map(fromApi), total: result.pagination.total, pages: result.pagination.pages };
}

/** Todos os imóveis (todas as páginas). Só para listas de escolha. */
export async function getProperties(): Promise<PropertySummary[]> {
  const all: PropertySummary[] = [];
  for (let page = 1; ; page += 1) {
    const result = await apiFetch<Paginated<ApiProperty>>(`/properties/?page=${page}&per_page=100`);
    all.push(...result.data.map(fromApi));
    if (!result.pagination.has_next) return all;
  }
}

export async function getProperty(id: number): Promise<PropertyDetail> {
  return fromApi(await apiFetch<ApiProperty>(`/properties/${id}`));
}

/** Oportunidade e operação ligadas ao imóvel. */
export async function getPropertyRelated(id: number): Promise<PropertyRelatedRecord[]> {
  const result = await apiFetch<ApiLinks>(`/properties/${id}/links`);
  const phaseName = (phase: string | { name: string } | undefined) => (typeof phase === "string" ? phase : phase?.name ?? "—");
  const records: PropertyRelatedRecord[] = [];
  for (const kind of ["opportunity", "operation"] as const) {
    const link = result.data[kind];
    if (link?.id) records.push({ kind, id: link.id, name: link.code ?? `#${link.id}`, phase: phaseDisplayName(phaseName(link.phase)) });
  }
  return records;
}

export async function updateProperty(id: number, input: PropertyInput): Promise<PropertyDetail> {
  return fromApi(await apiFetch<ApiProperty>(`/properties/${id}`, { method: "PATCH", body: JSON.stringify(toApi(input)) }));
}
