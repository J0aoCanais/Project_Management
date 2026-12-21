import { apiFetch } from "./client";
import type { ExtraCost } from "./opportunitiesApi";
import type { FinanceDraft } from "../hooks/useFinanceDraft";
import { operationFinanceChanges, operationFinanceFromApi } from "../lib/operationFinance";
import { phaseDisplayName } from "../lib/phases";

export interface OperationCard {
  id: number;
  code: string;
  title: string;
  zone: string;
  typology: string;
  realPurchasePrice: number;
  expectedPrice: number;
  finalSalePrice?: number;
  expectedMargin: number | null;
  phaseIndex: number;
  daysInPhase: number;
  owner: { name: string };
}

export interface ConstructionWork {
  id: number;
  code: string;
  name: string;
  status: string;
  startDate?: string;
  endDate?: string;
  budget: number;
  spent: number;
}

export interface OperationInvestment {
  investorId: number;
  investor: string;
  amount: number;
  sharePercent: number;
  returnType: string;
  rate: number;
}

export interface OperationDetail extends OperationCard {
  propertyCode: string;
  areaM2: number;
  opportunityId?: number;
  buyerName?: string;
  saleDeedDate?: string;
  phaseHistory: { from: string; to: string; date: string; note?: string }[];
  activity: { date: string; text: string }[];
  constructionWorks: ConstructionWork[];
  investments: OperationInvestment[];
  totalInvested?: number;
  numberOfInvestments?: number;
  cancellation?: { reason: string; date: string };
}

export interface NewOperation {
  opportunityId: number;
  buyerContactId?: number;
  /** Compatibilidade temporária com fixtures; o frontend novo usa buyerContactId. */
  buyerName?: string;
  realPurchasePrice: number;
  expectedPrice: number;
  code?: string;
}

export interface OperationOptions {
  zones: string[];
  managers: string[];
  buyers: string[];
  nextCode: string;
  approvedOpportunities: { id: number; title: string; zone: string; askingPrice: number; vvr: number; buyerName: string }[];
}

/** Operação real do backend, para a escolher num formulário. */
export interface OperationChoice {
  id: number;
  code: string;
  zone: string;
  /** Margem total prevista (0 sem preços). */
  margin: number;
}

interface ApiOperationPage {
  data: { id: number; code: string; property: { zone: { name: string } | null } | null; financials: { total_margin: string } | null }[];
  pagination: { has_next: boolean };
}

/** Todas as operações do backend (lê as páginas todas). */
export async function listOperationChoices(): Promise<OperationChoice[]> {
  const operations: OperationChoice[] = [];
  for (let page = 1; ; page++) {
    const result = await apiFetch<ApiOperationPage>(`/operations/?page=${page}&per_page=100`);
    for (const { id, code, property, financials } of result.data) {
      operations.push({ id, code, zone: property?.zone?.name ?? "", margin: Number(financials?.total_margin ?? 0) });
    }
    if (!result.pagination.has_next) return operations;
  }
}

/** Campos editáveis da aba "Detalhes financeiros". Dinheiro a 0 = vazio; data vazia = "". */
export interface OperationFinanceValues {
  realPurchasePrice: number;
  advertisedPrice: number;
  /** Quando existe, conta em vez do preço anunciado. */
  finalSalePrice: number;
  /** `aaaa-mm-dd` ou "". */
  saleDeedDate: string;
  imt: number;
  stampTax: number;
  registryCosts: number;
  ircPercent: number;
  commissionPercent: number;
  commissionVatPercent: number;
}

export type OperationFinanceNumberKey = Exclude<keyof OperationFinanceValues, "saleDeedDate">;

/** Resultados calculados pelo backend (não se calculam no browser). */
export interface OperationFinancials {
  /** Soma das obras: contratado de cada item, ou orçamentado quando não há contratado. */
  workCosts: number;
  totalInvestment: number;
  /** Margem depois de IRC. */
  totalMargin: number;
  /** Soma da partilha de lucros dos investimentos da operação. */
  investorsPercent: number;
  investorsMargin: number;
  ownerMargin: number;
}

export interface OperationFinance {
  values: OperationFinanceValues;
  extras: ExtraCost[];
  /** `null` quando falta o preço anunciado. */
  financials: OperationFinancials | null;
}

type ApiMoney = string | number | null;

export interface ApiOperationFinance {
  id: number;
  real_purchase_price: ApiMoney;
  advertised_price: ApiMoney;
  final_sale_price: ApiMoney;
  sale_deed_date: string | null;
  imt: ApiMoney;
  stamp_tax: ApiMoney;
  registry_costs: ApiMoney;
  irc: number | null;
  commission_percentage: ApiMoney;
  commission_vat_percentage: ApiMoney;
  other_costs: { id: number; name: string; cost: ApiMoney }[];
  financials: {
    work_costs: ApiMoney;
    total_investment: ApiMoney;
    total_margin: ApiMoney;
    passive_investors_percentage: ApiMoney;
    passive_investors_margin: ApiMoney;
    owner_margin: ApiMoney;
  } | null;
}

interface ApiPhase { id: number; name: string }
interface ApiOperation {
  id: number;
  code: string;
  phase: ApiPhase;
  property: { id: number; code?: string | null; address?: string | null; typology?: string | null; zone?: { name?: string } | string | null };
  real_purchase_price: string | number | null;
  advertised_price?: string | number | null;
  final_sale_price?: string | number | null;
  sale_deed_date?: string | null;
  buyer_contact?: { id: number; name: string } | null;
  financials?: { total_margin?: string | number | null } | null;
  days_in_phase?: number | null;
  recent_activity?: { id: number; type: string; created_at: string }[];
  last_activity_at?: string | null;
}

interface Paginated<T> { data: T[]; pagination: { has_next: boolean } }

const numberOf = (value: string | number | null | undefined): number =>
  value === null || value === undefined || value === "" ? 0 : Number(value);

const nullableNumber = (value: string | number | null | undefined): number | null =>
  value === null || value === undefined || value === "" ? null : Number(value);

function zoneName(property: ApiOperation["property"]): string {
  return typeof property.zone === "string" ? property.zone : property.zone?.name ?? "";
}

function operationTitle(data: ApiOperation): string {
  return [data.code, zoneName(data.property), data.property.typology].filter(Boolean).join(" · ");
}

function operationPhaseIndex(phase: ApiPhase): number {
  return Math.min(6, Math.max(0, phase.id - 9));
}

function cardFromApi(data: ApiOperation): OperationCard {
  return {
    id: data.id,
    code: data.code,
    title: operationTitle(data),
    zone: zoneName(data.property),
    typology: data.property.typology ?? "",
    realPurchasePrice: numberOf(data.real_purchase_price),
    expectedPrice: numberOf(data.advertised_price),
    finalSalePrice: nullableNumber(data.final_sale_price) ?? undefined,
    expectedMargin: nullableNumber(data.financials?.total_margin),
    phaseIndex: operationPhaseIndex(data.phase),
    daysInPhase: data.days_in_phase ?? 0,
    owner: { name: "—" },
  };
}

export async function getOperations(): Promise<OperationCard[]> {
  const items: ApiOperation[] = [];
  for (let page = 1; ; page += 1) {
    const result = await apiFetch<Paginated<ApiOperation>>(`/operations/?page=${page}&per_page=100`);
    items.push(...result.data);
    if (!result.pagination.has_next) break;
  }
  return items.map(cardFromApi);
}

interface ApiOpportunity {
  id: number;
  code: string;
  phase: ApiPhase;
  property: { address?: string | null; typology?: string | null; zone?: { name?: string } | string | null };
  purchase_price: string | number | null;
  expected_sale_price: string | number | null;
  contact?: { id: number; name: string } | null;
}

export async function getOperationOptions(): Promise<OperationOptions> {
  const opportunities: ApiOpportunity[] = [];
  for (let page = 1; ; page += 1) {
    const result = await apiFetch<Paginated<ApiOpportunity>>(`/opportunities/?page=${page}&per_page=100`);
    opportunities.push(...result.data);
    if (!result.pagination.has_next) break;
  }
  const approved = opportunities.filter((item) => item.phase.id === 8);
  return {
    zones: [],
    managers: [],
    buyers: [],
    nextCode: "",
    approvedOpportunities: approved.map((item) => ({
      id: item.id,
      title: item.property.address || item.code,
      zone: typeof item.property.zone === "string" ? item.property.zone : item.property.zone?.name ?? "",
      askingPrice: numberOf(item.purchase_price),
      vvr: numberOf(item.expected_sale_price),
      buyerName: item.contact?.name ?? "",
    })),
  };
}

export async function getOperationPrefill(opportunityId: number): Promise<{ opportunity_id: number; code: string; real_purchase_price: string | null; advertised_price: string | null }> {
  return apiFetch(`/operations/prefill/${opportunityId}`);
}

export async function getOperation(id: number): Promise<OperationDetail> {
  const [operationResult, worksResult, investmentsResult, historyResult] = await Promise.all([
    apiFetch<{ data: ApiOperation }>(`/operations/${id}`),
    apiFetch<{ data: unknown[] }>(`/operations/${id}/works`).catch(() => ({ data: [] })),
    apiFetch<{ data: { investments: unknown[]; total_invested?: string | number; number_of_investments?: number } }>(`/operations/${id}/investments`).catch(() => ({ data: { investments: [], total_invested: 0, number_of_investments: 0 } })),
    apiFetch<{ data: { previous_phase: string | null; phase: string; changed_at: string; note: string | null }[] }>(`/operations/${id}/phase-history`).catch((error: unknown) => ({ data: [], error })),
  ]);
  const data = operationResult.data;
  const card = cardFromApi(data);
  const works = (worksResult.data as { id: number; name: string; state: string; planned_start_date?: string | null; planned_end_date?: string | null; real_start_date?: string | null; real_end_date?: string | null; executed_percentage?: number; budget_totals?: { contracted_value?: string | number; budgeted_value?: string | number; executed_value?: string | number } }[])
    .map((work) => {
      const contracted = numberOf(work.budget_totals?.contracted_value);
      const budgeted = numberOf(work.budget_totals?.budgeted_value);
      return {
        id: work.id,
        code: "",
        name: work.name,
        status: work.state,
        startDate: work.real_start_date ?? work.planned_start_date ?? undefined,
        endDate: work.real_end_date ?? work.planned_end_date ?? undefined,
        budget: contracted > 0 ? contracted : budgeted,
        spent: numberOf(work.budget_totals?.executed_value),
      };
    });
  const investmentsData = investmentsResult.data as { investments: { id: number; investor: { id: number; name: string }; committed_value: string | number; profit_division: string | number; return_type: string; return_rate: string | number }[]; total_invested?: string | number; number_of_investments?: number };
  const investments = investmentsData.investments.map((investment) => ({
    investorId: investment.investor.id,
    investor: investment.investor.name,
    amount: numberOf(investment.committed_value),
    sharePercent: numberOf(investment.profit_division),
    returnType: investment.return_type,
    rate: numberOf(investment.return_rate),
  }));
  const history = (historyResult as { data: { previous_phase: string | null; phase: string; changed_at: string; note: string | null }[] }).data;
  return {
    ...card,
    propertyCode: data.property.code ?? `IMO-${data.property.id}`,
    areaM2: 0,
    buyerName: data.buyer_contact?.name,
    saleDeedDate: data.sale_deed_date ?? undefined,
    phaseHistory: history.map((row) => ({ from: phaseDisplayName(row.previous_phase), to: phaseDisplayName(row.phase), date: row.changed_at, note: row.note ?? undefined })),
    activity: (data.recent_activity ?? []).map((item) => ({ date: item.created_at, text: item.type })),
    constructionWorks: works,
    investments,
    totalInvested: numberOf(investmentsData.total_invested),
    numberOfInvestments: investmentsData.number_of_investments,
  };
}

export async function getOperationFinance(id: number): Promise<OperationFinance> {
  const { data } = await apiFetch<{ data: ApiOperationFinance }>(`/operations/${id}/finance`);
  return operationFinanceFromApi(data);
}

/** Envia só os campos que mudaram e devolve as finanças tal como o servidor as recalculou. */
export async function saveOperationFinance(
  id: number,
  saved: FinanceDraft<OperationFinanceValues>,
  current: FinanceDraft<OperationFinanceValues>,
): Promise<OperationFinance> {
  const body = operationFinanceChanges(saved, current);
  if (Object.keys(body).length === 0) return getOperationFinance(id);
  const { data } = await apiFetch<{ data: ApiOperationFinance }>(`/operations/${id}`, { method: "PATCH", body: JSON.stringify(body) });
  return operationFinanceFromApi(data);
}

export async function createOperation(input: NewOperation): Promise<OperationDetail> {
  const body: Record<string, unknown> = {
    opportunity_id: input.opportunityId,
    buyer_contact_id: input.buyerContactId,
    real_purchase_price: input.realPurchasePrice,
  };
  if (input.expectedPrice) body.advertised_price = input.expectedPrice;
  if (input.code) body.code = input.code;
  const created = await apiFetch<ApiOperation>("/operations/", { method: "POST", body: JSON.stringify(body) });
  return getOperation(created.id);
}

export async function moveOperationPhase(id: number, phaseIndex: number): Promise<OperationDetail> {
  await apiFetch(`/operations/${id}/phase`, { method: "PATCH", body: JSON.stringify({ phase_id: phaseIndex + 9, note: "" }) });
  return getOperation(id);
}

export async function cancelOperation(id: number, _reason: string): Promise<void> {
  await apiFetch<void>(`/operations/${id}`, { method: "DELETE" });
}
