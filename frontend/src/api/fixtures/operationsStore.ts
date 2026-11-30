import { cancellationReasonError, operationErrors } from "../../lib/operationRules";
import { calculateIrcBreakdown } from "../../lib/taxRules";
import { OPERATION_PHASES, LAST_OPPORTUNITY_PHASE } from "../../lib/phases";
import { opportunitiesFixture, operationsFixture, opportunityOptionsFixture } from "../../temp";
import { ApiError } from "../client";
import type { NewOperation, OperationCard, OperationDetail } from "../operationsApi";

import { respond } from "./respond";

function find(id: number): OperationDetail {
  const operation = operationsFixture.find((item) => item.id === id);
  if (!operation) throw new ApiError(404, "Operação não encontrada");
  return operation;
}

function toCard(operation: OperationDetail): OperationCard {
  const { phaseHistory: _history, activity: _activity, constructionWorks: _works, investments: _investments, ...card } = operation;
  return card;
}

/** Regista uma linha na atividade da operação (também usado pelos documentos). */
export function recordActivity(id: number, text: string): void {
  const operation = operationsFixture.find((item) => item.id === id);
  if (operation) record(operation, text);
}

function record(operation: OperationDetail, text: string) {
  const date = new Date().toISOString();
  operation.activity.unshift({ date, text });
}

function getNextCode(): string {
  const year = new Date().getFullYear();
  const highestSequence = operationsFixture.reduce((highest, item) => {
    const match = new RegExp(`^OP-${year}-(\\d+)$`).exec(item.code);
    return match ? Math.max(highest, Number(match[1])) : highest;
  }, 0);
  return `OP-${year}-${String(highestSequence + 1).padStart(3, "0")}`;
}

function createFromOpportunity(opportunityId: number, values?: Pick<NewOperation, "buyerName" | "realPurchasePrice" | "expectedPrice">): OperationDetail {
  const opportunity = opportunitiesFixture.find((item) => item.id === opportunityId);
  if (!opportunity) throw new ApiError(422, "Oportunidade de origem inválida");
  if (opportunity.phaseIndex !== LAST_OPPORTUNITY_PHASE) throw new ApiError(409, "Só uma oportunidade aprovada pode ser convertida");
  if (opportunity.operationId) {
    const existing = operationsFixture.find((item) => item.id === opportunity.operationId);
    if (existing) return existing;
  }

  const id = Math.max(0, ...operationsFixture.map((item) => item.id)) + 1;
  const realPurchasePrice = values?.realPurchasePrice ?? opportunity.askingPrice;
  const expectedPrice = values?.expectedPrice ?? opportunity.vvr;
  const tax = calculateIrcBreakdown(expectedPrice - realPurchasePrice);
  const date = new Date().toISOString();
  const operation: OperationDetail = {
    id,
    code: getNextCode(),
    title: opportunity.title,
    zone: opportunity.zone,
    typology: opportunity.typology,
    realPurchasePrice,
    expectedPrice,
    expectedMargin: tax.afterIrcMargin,
    phaseIndex: 0,
    daysInPhase: 0,
    owner: { name: opportunity.owner.name },
    propertyCode: opportunity.property.code,
    areaM2: opportunity.property.areaM2,
    opportunityId: opportunity.id,
    buyerName: values?.buyerName ?? opportunity.contactName ?? "",
    phaseHistory: [],
    activity: [{ date, text: `Operação criada a partir de ${opportunity.title}` }],
    constructionWorks: [],
    investments: [],
  };
  opportunity.operationId = id;
  operationsFixture.push(operation);
  return operation;
}

export async function listOperations() {
  return respond(operationsFixture.filter((operation) => !operation.cancellation).map(toCard));
}

export async function findOperation(id: number) {
  await respond(null);
  return structuredClone(find(id));
}

export async function listOptions() {
  const approvedOpportunities = opportunitiesFixture
    .filter((opportunity) => opportunity.phaseIndex === LAST_OPPORTUNITY_PHASE && !opportunity.operationId && !opportunity.rejection)
    .map((opportunity) => ({
      id: opportunity.id,
      title: opportunity.title,
      zone: opportunity.zone,
      askingPrice: opportunity.askingPrice,
      vvr: opportunity.vvr,
      buyerName: opportunity.contactName ?? "",
    }));
  return respond({
    zones: opportunityOptionsFixture.zones,
    managers: opportunityOptionsFixture.managers,
    buyers: [...new Set(opportunitiesFixture.map((opportunity) => opportunity.contactName).filter((name): name is string => !!name))],
    nextCode: getNextCode(),
    approvedOpportunities,
  });
}

export async function addOperation(input: NewOperation) {
  await respond(null);
  const errors = operationErrors(input);
  if (Object.keys(errors).length) throw new ApiError(422, Object.values(errors)[0] ?? "Dados inválidos");
  const opportunity = opportunitiesFixture.find((item) => item.id === input.opportunityId);
  if (!opportunity || opportunity.phaseIndex !== LAST_OPPORTUNITY_PHASE || opportunity.operationId) {
    throw new ApiError(409, "A oportunidade já não está disponível para converter");
  }
  const knownBuyers = new Set(opportunitiesFixture.map((item) => item.contactName).filter((name): name is string => !!name));
  if (!knownBuyers.has(input.buyerName)) {
    throw new ApiError(422, "Contacto comprador inválido");
  }
  return structuredClone(createFromOpportunity(input.opportunityId, input));
}

export async function createOperationFromOpportunity(opportunityId: number) {
  await respond(null);
  return structuredClone(createFromOpportunity(opportunityId));
}

export async function movePhase(id: number, phaseIndex: number) {
  await respond(null);
  const operation = find(id);
  const target = OPERATION_PHASES[phaseIndex];
  if (!target) throw new ApiError(422, "Fase inválida");
  operation.phaseHistory.unshift({
    from: OPERATION_PHASES[operation.phaseIndex].name,
    to: target.name,
    date: new Date().toISOString(),
  });
  operation.phaseIndex = phaseIndex;
  operation.daysInPhase = 0;
  record(operation, `Fase alterada para ${target.name}`);
  return structuredClone(operation);
}

export async function cancel(id: number, reason: string) {
  await respond(null);
  const operation = find(id);
  const error = cancellationReasonError(reason);
  if (error) throw new ApiError(422, error);
  operation.cancellation = { reason: reason.trim(), date: new Date().toISOString() };
  record(operation, `Operação cancelada: ${reason.trim()}`);
  return structuredClone(operation);
}

export { createFromOpportunity };
