import { notifyNotConnected } from "../lib/backendNotice";
import { calcFinance } from "../lib/finance";
import { OPPORTUNITY_PHASES, phaseDisplayName } from "../lib/phases";
import { IRC_RATE, effectivePassiveTax, suggestedPassiveTax, type InvestorKind } from "../lib/taxRules";
import { ApiError, apiFetch } from "./client";
import * as store from "./fixtures/opportunitiesStore";
import { getLead, listLeads } from "./leadsApi";
import { listZones } from "./zonesApi";

// Oportunidades: endpoints do Flask em /api/opportunities (ver docs/api/opportunities.md).
// Uma oportunidade nasce sempre de uma lead com imóvel; os dados do imóvel (morada, tipologia, preços)
// são editados no próprio imóvel (/api/properties).

export interface OpportunityCard {
  id: number;
  /** Morada ou nome do imóvel. */
  title: string;
  zone: string;
  /** T1, T2… */
  typology: string;
  askingPrice: number;
  vvr: number;
  /**
   * Margem do investidor ativo: margem depois de IRC × % do investidor ativo (`calcFinance().investorProfit`),
   * igual à do detalhe. `null` quando não foi possível ler a análise financeira.
   */
  activeInvestorMargin: number | null;
  /** 0–7, índice em OPPORTUNITY_PHASES. */
  phaseIndex: number;
  daysInPhase: number;
  owner: { name: string };
}

export interface FinanceValues {
  purchasePrice: number;
  imt: number;
  stampDuty: number;
  deedCosts: number;
  workCost: number;
  expectedSalePrice: number;
  commissionPercent: number;
  commissionVatPercent: number;
  termMonths: number;
  /**
   * Parte do lucro (depois de IRC) que vai para o investidor ativo, em percentagem inteira de 0 a 100
   * (`Opportunity.active_investor_percentage`, Integer no backend). O resto fica para a empresa.
   */
  investorSharePercent: number;
  /** IRC da oportunidade, em percentagem (`Opportunity.irc`). Aplica-se a todo o lucro, antes da divisão. */
  ircPercent: number;
  /** O investidor passivo (fica com o resto do lucro) é particular ou empresa (`passive_investor_profile`). */
  passiveInvestorKind: InvestorKind;
  /**
   * Imposto do investidor passivo, em percentagem (`passive_investor_tax`), aplicado só à parte dele.
   * Editável; o sugerido vem do tipo e do CAEP, que se deduz do prazo previsto.
   */
  passiveInvestorTax: number;
}

/** Campos numéricos da análise (todos menos o tipo de investidor passivo). */
export type FinanceNumberKey = Exclude<keyof FinanceValues, "passiveInvestorKind">;

export interface ExtraCost {
  id: string;
  label: string;
  value: number;
}

export interface OpportunityDetail extends OpportunityCard {
  property: {
    /** Imóvel em /imoveis. */
    id?: number;
    code: string;
    areaM2: number;
    visitDate?: string;
    notes?: string;
    constructionYear?: number;
    condition?: string;
    energyCertificate?: string;
    photos?: { url: string; caption: string }[];
  };
  /** Nome do contacto associado (vem da lead). */
  contactName?: string;
  /** Contacto em /contactos. */
  contactId?: number;
  /** Observações da oportunidade (`Opportunity.notes`), editáveis no Resumo. */
  notes?: string;
  updatedAt: string;
  finance: FinanceValues;
  extraCosts: ExtraCost[];
  phaseHistory: { from: string; to: string; date: string; note?: string }[];
  activity: { date: string; text: string }[];
  /** Preenchido quando foi marcada como rejeitada/perdida; sai do quadro. */
  rejection?: { reason: string; date: string };
  /** Preenchido quando foi convertida em operação; sai do quadro. */
  operationId?: number;
}

export interface NewOpportunity {
  title: string;
  typology: string;
  zone: string;
  askingPrice: number;
  vvr: number;
  /** Contacto associado: no backend vem sempre da lead. */
  contactId?: number;
  /** Lead de origem: obrigatória no backend (a lead tem de ter imóvel). */
  leadId?: number;
  /** Imóvel já registado de onde foi criada. */
  propertyId?: number;
}

/** Dados que se podem editar depois de criada (a lead e o imóvel de origem não mudam). */
export type OpportunityChanges = Omit<NewOpportunity, "leadId" | "propertyId">;

export interface OpportunityOptions {
  zones: string[];
  managers: string[];
  leads: { id: number; name: string }[];
}

// ---- Formato do Flask ----

interface ApiPhase {
  id: number;
  name: string;
  max_days_stalled?: number | null;
}

interface ApiPropertySummary {
  id: number;
  code?: string;
  address?: string | null;
  property_type?: string | null;
  typology: string | null;
  zone: { id: number; name: string } | null;
  area_m2: string | null;
  asking_price: string | null;
  vvr: string | null;
  visit_date: string | null;
  notes: string | null;
}

interface ApiListItem {
  id: number;
  code: string;
  phase: ApiPhase;
  property: ApiPropertySummary;
  contact?: { id: number; name: string } | null;
  expected_sale_price: string | null;
  purchase_price: string | null;
  days_in_phase: number | null;
  /** Lucro calculado pelo backend com regras próprias: não se usa, para a lista e o detalhe darem o mesmo valor. */
  profit: string | null;
}

interface ApiSummary {
  id: number;
  code: string;
  notes?: string | null;
  last_activity_at: string | null;
  phase: ApiPhase;
  property: ApiPropertySummary;
  contact: { id: number; name: string } | null;
  recent_activity?: { id: number; type: string; created_at: string }[];
}

interface ApiFinance {
  id: number;
  purchase_price: string | null;
  work_cost: string | null;
  expected_sale_price: string | null;
  imt: string | null;
  stamp_tax: string | null;
  registry_costs: string | null;
  term_months: number | null;
  irc: number | null;
  active_investor_percentage: number | null;
  passive_investor_profile: string | null;
  passive_investor_tax: number | null;
  commission_percentage: string | null;
  commission_vat_percentage: string | null;
  other_costs: { id: number; name: string; cost: string }[];
}

interface ApiHistoryRow {
  previous_phase: string | null;
  phase: string;
  changed_at: string;
  note: string | null;
}

interface Paginated<T> {
  data: T[];
  pagination: { has_next: boolean };
}

const num = (value: string | number | null | undefined): number => (value === null || value === undefined ? 0 : Number(value));
const money = (value: number): string => (Number.isFinite(value) && value > 0 ? value.toFixed(2) : "0.00");

/** As fases do backend têm id = posição (1 a 8 nas oportunidades); o frontend usa o índice 0 a 7. */
const phaseIndexOf = (phase: ApiPhase) => Math.min(OPPORTUNITY_PHASES.length - 1, Math.max(0, phase.id - 1));
const phaseLabel = phaseDisplayName;

function titleOf(property: ApiPropertySummary, code: string) {
  return property.address || [property.property_type, property.typology, property.zone?.name].filter(Boolean).join(" · ") || code;
}

function toCard(item: ApiListItem, activeInvestorMargin: number | null): OpportunityCard {
  return {
    id: item.id,
    title: titleOf(item.property, item.code),
    zone: item.property.zone?.name ?? "",
    typology: item.property.typology ?? "",
    askingPrice: num(item.purchase_price),
    vvr: num(item.expected_sale_price),
    activeInvestorMargin,
    phaseIndex: phaseIndexOf(item.phase),
    daysInPhase: item.days_in_phase ?? 0,
    // O backend ainda não tem responsável (gestor) da oportunidade.
    owner: { name: "—" },
  };
}

function financeFromApi(finance: ApiFinance): { finance: FinanceValues; extraCosts: ExtraCost[] } {
  const termMonths = finance.term_months ?? 6;
  const passiveInvestorKind: InvestorKind = finance.passive_investor_profile === "Empresa" ? "Empresa" : "Particular";
  return {
    finance: {
      purchasePrice: num(finance.purchase_price),
      imt: num(finance.imt),
      stampDuty: num(finance.stamp_tax),
      deedCosts: num(finance.registry_costs),
      workCost: num(finance.work_cost),
      expectedSalePrice: num(finance.expected_sale_price),
      commissionPercent: num(finance.commission_percentage),
      commissionVatPercent: finance.commission_vat_percentage === null ? 23 : num(finance.commission_vat_percentage),
      termMonths,
      investorSharePercent: finance.active_investor_percentage ?? 0,
      ircPercent: finance.irc ?? IRC_RATE,
      passiveInvestorKind,
      passiveInvestorTax: effectivePassiveTax(passiveInvestorKind, termMonths, finance.passive_investor_tax ?? suggestedPassiveTax(passiveInvestorKind, termMonths)),
    },
    extraCosts: finance.other_costs.map((cost) => ({ id: String(cost.id), label: cost.name, value: num(cost.cost) })),
  };
}

function financeToApi(finance: FinanceValues, extraCosts: ExtraCost[]) {
  return {
    purchase_price: money(finance.purchasePrice),
    imt: money(finance.imt),
    stamp_tax: money(finance.stampDuty),
    registry_costs: money(finance.deedCosts),
    work_cost: money(finance.workCost),
    expected_sale_price: money(finance.expectedSalePrice),
    commission_percentage: finance.commissionPercent.toFixed(2),
    commission_vat_percentage: finance.commissionVatPercent.toFixed(2),
    term_months: Math.max(1, Math.round(finance.termMonths)),
    irc: Math.round(finance.ircPercent),
    active_investor_percentage: Math.round(finance.investorSharePercent),
    passive_investor_profile: finance.passiveInvestorKind,
    passive_investor_tax: Math.round(effectivePassiveTax(finance.passiveInvestorKind, finance.termMonths, finance.passiveInvestorTax)),
    // Os custos com id numérico já existem no backend; os novos (id local) vão sem id.
    other_costs: extraCosts.map((cost) => ({ ...(/^\d+$/.test(cost.id) ? { id: Number(cost.id) } : {}), name: cost.label.trim(), cost: money(cost.value) })),
  };
}

// ---- Pedidos ----

/**
 * A lista do backend não traz os custos (IMT, obra, comissão, outros custos…) nem as percentagens, por isso lê-se
 * a análise de cada oportunidade e a margem sai do mesmo `calcFinance` do detalhe.
 * TODO: quando a lista do backend trouxer estes campos, deixar de fazer um pedido por oportunidade.
 */
async function activeInvestorMargin(id: number): Promise<number | null> {
  try {
    const { data } = await apiFetch<{ data: ApiFinance }>(`/opportunities/${id}/finance`);
    const { finance, extraCosts } = financeFromApi(data);
    return calcFinance(finance, extraCosts).investorProfit;
  } catch {
    return null;
  }
}

export async function getOpportunities(): Promise<OpportunityCard[]> {
  const items: ApiListItem[] = [];
  for (let page = 1; ; page += 1) {
    const result = await apiFetch<Paginated<ApiListItem>>(`/opportunities/?page=${page}&per_page=100`);
    items.push(...result.data);
    if (!result.pagination.has_next) break;
  }
  const margins = await Promise.all(items.map((item) => activeInvestorMargin(item.id)));
  return items.map((item, index) => toCard(item, margins[index]));
}

export async function getOpportunity(id: number): Promise<OpportunityDetail> {
  const [summary, finance, history] = await Promise.all([
    apiFetch<{ data: ApiSummary }>(`/opportunities/${id}`),
    apiFetch<{ data: ApiFinance }>(`/opportunities/${id}/finance`),
    apiFetch<{ data: ApiHistoryRow[] }>(`/opportunities/${id}/phase-history`),
  ]);
  const data = summary.data;
  const { finance: values, extraCosts } = financeFromApi(finance.data);
  const enteredAt = history.data[0]?.changed_at ?? data.last_activity_at;
  return {
    id: data.id,
    title: titleOf(data.property, data.code),
    zone: data.property.zone?.name ?? "",
    typology: data.property.typology ?? "",
    askingPrice: num(data.property.asking_price),
    vvr: num(data.property.vvr),
    activeInvestorMargin: calcFinance(values, extraCosts).investorProfit,
    phaseIndex: phaseIndexOf(data.phase),
    daysInPhase: enteredAt ? Math.max(0, Math.floor((Date.now() - new Date(enteredAt).getTime()) / 86_400_000)) : 0,
    owner: { name: "—" },
    property: {
      id: data.property.id,
      code: data.property.code ?? `IMO-${data.property.id}`,
      areaM2: num(data.property.area_m2),
      visitDate: data.property.visit_date?.slice(0, 10),
      notes: data.property.notes ?? undefined,
    },
    contactName: data.contact?.name,
    contactId: data.contact?.id,
    notes: data.notes ?? undefined,
    updatedAt: data.last_activity_at ?? new Date().toISOString(),
    finance: values,
    extraCosts,
    phaseHistory: history.data.map((row) => ({ from: phaseLabel(row.previous_phase), to: phaseLabel(row.phase), date: row.changed_at, note: row.note ?? undefined })),
    activity: (data.recent_activity ?? []).map((item) => ({ date: item.created_at, text: item.type })),
  };
}

export async function getOpportunityOptions(): Promise<OpportunityOptions> {
  const [options, leads, zones] = await Promise.all([store.listOptions(), listLeads(), listZones()]);
  return {
    ...options,
    zones: zones.map((zone) => zone.name),
    leads: leads
      .filter((lead) => lead.status !== "Convertida" && lead.status !== "Descartada" && lead.property)
      .map((lead) => ({ id: lead.id, name: lead.contactName })),
  };
}

/** Converte uma lead (com imóvel) em oportunidade. Os dados do imóvel alterados no formulário são gravados no imóvel. */
export async function createOpportunity(input: NewOpportunity): Promise<OpportunityDetail> {
  if (!input.leadId) throw new ApiError(422, "Escolha a lead de origem: uma oportunidade é criada a partir de uma lead com imóvel.");
  // Primeiro grava no imóvel da lead o que foi escrito (morada, preços…): a oportunidade copia daí o preço de compra e o de venda.
  const lead = await getLead(input.leadId);
  if (!lead.property) throw new ApiError(422, "Esta lead ainda não tem imóvel. Crie o imóvel na lead antes de a converter.");
  await saveProperty(lead.property.id, input);
  const created = await apiFetch<ApiSummary>("/opportunities/", { method: "POST", body: JSON.stringify({ lead_id: input.leadId }) }).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 409) throw new ApiError(409, "Esta lead já foi convertida numa oportunidade.");
    throw error;
  });
  return getOpportunity(created.id);
}

/** Título, tipologia, zona e preços são do imóvel: grava-os em /api/properties. */
async function saveProperty(propertyId: number, changes: OpportunityChanges) {
  const zones = changes.zone ? await listZones() : [];
  const zone = zones.find((item) => item.name === changes.zone);
  const body: Record<string, unknown> = {};
  if (changes.title?.trim()) body.address = changes.title.trim();
  if (changes.typology) body.typology = changes.typology;
  if (zone) body.zone_id = zone.id;
  if (changes.askingPrice > 0) body.asking_price = money(changes.askingPrice);
  if (changes.vvr > 0) body.vvr = money(changes.vvr);
  if (Object.keys(body).length) await apiFetch(`/properties/${propertyId}`, { method: "PATCH", body: JSON.stringify(body) });
}

export async function updateOpportunity(id: number, changes: OpportunityChanges): Promise<OpportunityDetail> {
  const current = await getOpportunity(id);
  if (current.property.id) await saveProperty(current.property.id, changes);
  return getOpportunity(id);
}

export async function moveOpportunityPhase(id: number, phaseIndex: number, note = ""): Promise<OpportunityDetail> {
  // As fases do backend têm id = posição; só se avança uma fase de cada vez.
  await apiFetch(`/opportunities/${id}/phase`, {
    method: "PATCH",
    body: JSON.stringify({ phase_id: phaseIndex + 1, ...(note.trim() ? { note: note.trim() } : {}) }),
  }).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 409) throw new ApiError(409, "Só é possível avançar uma fase de cada vez (sem saltar nem recuar).");
    throw error;
  });
  return getOpportunity(id);
}

/** Editar a nota de uma linha do histórico: ainda não há endpoint. */
export async function updatePhaseNote(_id: number, _index: number, _note: string): Promise<OpportunityDetail> {
  notifyNotConnected("Editar notas do histórico de fases", true);
  throw new ApiError(501, "Editar notas do histórico ainda não está ligado ao backend.");
}

export async function saveOpportunityFinance(id: number, finance: FinanceValues, extraCosts: ExtraCost[]): Promise<OpportunityDetail> {
  await apiFetch(`/opportunities/${id}`, { method: "PATCH", body: JSON.stringify(financeToApi(finance, extraCosts)) });
  return getOpportunity(id);
}

/** Observações da oportunidade (`Opportunity.notes`, PATCH /api/opportunities/:id). */
export async function updateOpportunityNotes(id: number, notes: string): Promise<OpportunityDetail> {
  await apiFetch(`/opportunities/${id}`, { method: "PATCH", body: JSON.stringify({ notes: notes.trim() || null }) });
  return getOpportunity(id);
}

/** Marcar como rejeitada/perdida é eliminar (soft delete) no backend. O motivo ainda não é guardado. */
export async function rejectOpportunity(id: number, reason: string): Promise<OpportunityDetail> {
  const current = await getOpportunity(id);
  await apiFetch(`/opportunities/${id}`, { method: "DELETE" });
  return { ...current, rejection: { reason, date: new Date().toISOString() } };
}

/** As operações ainda usam dados de teste: converter ainda não é possível. */
export async function convertOpportunity(_id: number): Promise<{ operationId: number }> {
  notifyNotConnected("Converter em operação", true);
  throw new ApiError(501, "Converter em operação ainda não está ligado ao backend (as operações usam dados de teste).");
}
