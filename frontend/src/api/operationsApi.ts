import { apiFetch } from "./client";
import * as store from "./fixtures/operationsStore";
import type { InvestmentReturnType } from "./investorsApi";

export interface OperationCard {
  id: number;
  code: string;
  title: string;
  zone: string;
  typology: string;
  realPurchasePrice: number;
  expectedPrice: number;
  finalSalePrice?: number;
  expectedMargin: number;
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
  returnType: InvestmentReturnType;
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
  cancellation?: { reason: string; date: string };
}

export interface NewOperation {
  opportunityId: number;
  buyerName: string;
  realPurchasePrice: number;
  expectedPrice: number;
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

/** Todas as operações do backend (lê as páginas todas). O resto deste ficheiro ainda usa dados de exemplo. */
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

export async function getOperations(): Promise<OperationCard[]> {
  return store.listOperations();
}

export async function getOperation(id: number): Promise<OperationDetail> {
  return store.findOperation(id);
}

export async function getOperationOptions(): Promise<OperationOptions> {
  return store.listOptions();
}

export async function createOperation(input: NewOperation): Promise<OperationDetail> {
  return store.addOperation(input);
}

export async function moveOperationPhase(id: number, phaseIndex: number): Promise<OperationDetail> {
  return store.movePhase(id, phaseIndex);
}

export async function cancelOperation(id: number, reason: string): Promise<OperationDetail> {
  return store.cancel(id, reason);
}
