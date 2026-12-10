import { todayIso } from "../../lib/format";
import { budgetItemErrors, normalizeBudgetCategory, weightedProgress, workFormErrors, workPeriod } from "../../lib/workRules";
import { workOptionsFixture, worksFixture } from "../../temp";
import { ApiError } from "../client";
import type {
  BudgetImportMode,
  NewBudgetItem,
  NewWorkInput,
  UpdateWorkInput,
  WorkCard,
  WorkDetail,
  WorkFilterParams,
  WorkStatsSummary,
} from "../worksApi";

import { respond } from "./respond";

let nextBudgetId = 100;

function recalculateTotals(work: WorkDetail): void {
  const items = work.budgetItems;
  work.totalBudget = items.reduce((sum, item) => sum + (item.budgetedValue || 0), 0);
  work.totalContracted = items.reduce((sum, item) => sum + (item.contractedValue || 0), 0);
  work.totalExecuted = items.reduce((sum, item) => sum + (item.executedValue || 0), 0);
  work.totalInvoiced = items.reduce((sum, item) => sum + (item.invoicedValue || 0), 0);
  work.totalPaid = items.reduce((sum, item) => sum + (item.paidValue || 0), 0);
  // % executada = média das etapas pesada pelo valor orçamentado.
  work.executedPercent = weightedProgress(items);
}

function find(id: number): WorkDetail {
  const work = worksFixture.find((item) => item.id === id);
  if (!work) throw new ApiError(404, "Obra não encontrada");
  recalculateTotals(work);
  return work;
}

function toCard(work: WorkDetail): WorkCard {
  recalculateTotals(work);
  return {
    id: work.id,
    name: work.name,
    state: work.state,
    plannedStartDate: work.plannedStartDate,
    plannedEndDate: work.plannedEndDate,
    realStartDate: work.realStartDate,
    realEndDate: work.realEndDate,
    operationId: work.operationId,
    operationCode: work.operationCode,
    operationName: work.operationName,
    totalBudget: work.totalBudget,
    totalContracted: work.totalContracted,
    totalExecuted: work.totalExecuted,
    totalInvoiced: work.totalInvoiced,
    totalPaid: work.totalPaid,
    executedPercent: work.executedPercent,
  };
}

export async function listWorks(filters?: WorkFilterParams): Promise<WorkCard[]> {
  await respond(null);

  let result = [...worksFixture];

  if (filters?.query) {
    const q = filters.query.toLowerCase().trim();
    result = result.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.operationCode.toLowerCase().includes(q) ||
        w.operationName.toLowerCase().includes(q),
    );
  }

  if (filters?.state) {
    result = result.filter((w) => w.state === filters.state);
  }

  if (filters?.operation) {
    const op = filters.operation.toLowerCase().trim();
    result = result.filter(
      (w) =>
        String(w.operationId) === filters.operation ||
        w.operationCode.toLowerCase() === op ||
        w.operationName.toLowerCase() === op,
    );
  }

  return result.map(toCard);
}

export async function findWork(id: number): Promise<WorkDetail> {
  await respond(null);
  return structuredClone(find(id));
}

export async function getStats(): Promise<WorkStatsSummary> {
  await respond(null);

  const works = worksFixture;
  works.forEach(recalculateTotals);

  const activeCount = works.filter((w) => w.state === "Em curso" || w.state === "Atrasada").length;
  const totalBudget = works.reduce((sum, w) => sum + w.totalBudget, 0);
  const totalPaid = works.reduce((sum, w) => sum + w.totalPaid, 0);
  // A mesma média pesada das etapas, agora com as etapas de todas as obras.
  const executedPercent = weightedProgress(works.flatMap((w) => w.budgetItems));

  return {
    activeCount,
    totalBudget,
    executedPercent,
    totalPaid,
  };
}

export function listOptions() {
  return respond(workOptionsFixture);
}

export async function addWork(input: NewWorkInput): Promise<WorkDetail> {
  await respond(null);

  const errors = workFormErrors({
    name: input.name,
    operationId: input.operationId,
    plannedStartDate: input.plannedStartDate,
    plannedEndDate: input.plannedEndDate,
    notes: input.notes,
  });

  if (Object.keys(errors).length > 0) {
    throw new ApiError(422, Object.values(errors)[0]);
  }

  const op = workOptionsFixture.operations.find((o) => o.id === Number(input.operationId));
  if (!op) {
    throw new ApiError(422, "Operação inválida");
  }

  const id = Math.max(0, ...worksFixture.map((w) => w.id)) + 1;
  const newWork: WorkDetail = {
    id,
    name: input.name.trim(),
    state: input.state ?? "Planeada",
    plannedStartDate: input.plannedStartDate || undefined,
    plannedEndDate: input.plannedEndDate || undefined,
    operationId: op.id,
    operationCode: op.code,
    operationName: op.name.includes("·") ? op.name.split("·")[1].trim() : op.name,
    notes: input.notes?.trim() || undefined,
    totalBudget: 0,
    totalContracted: 0,
    totalExecuted: 0,
    totalInvoiced: 0,
    totalPaid: 0,
    executedPercent: 0,
    budgetItems: [],
  };

  worksFixture.unshift(newWork);
  return structuredClone(newWork);
}

export async function updateWork(id: number, input: UpdateWorkInput): Promise<WorkDetail> {
  await respond(null);
  const work = find(id);

  const errors = workFormErrors({
    name: input.name ?? work.name,
    operationId: input.operationId ?? work.operationId,
    plannedStartDate: input.plannedStartDate ?? work.plannedStartDate,
    plannedEndDate: input.plannedEndDate ?? work.plannedEndDate,
    realStartDate: input.realStartDate ?? work.realStartDate,
    realEndDate: input.realEndDate ?? work.realEndDate,
    notes: input.notes ?? work.notes,
  });

  if (Object.keys(errors).length > 0) {
    throw new ApiError(422, Object.values(errors)[0]);
  }

  if (input.operationId !== undefined) {
    const op = workOptionsFixture.operations.find((o) => o.id === Number(input.operationId));
    if (!op) throw new ApiError(422, "Operação inválida");
    work.operationId = op.id;
    work.operationCode = op.code;
    work.operationName = op.name.includes("·") ? op.name.split("·")[1].trim() : op.name;
  }

  if (input.name !== undefined) work.name = input.name.trim();
  if (input.state !== undefined) work.state = input.state;
  if (input.plannedStartDate !== undefined) work.plannedStartDate = input.plannedStartDate || undefined;
  if (input.plannedEndDate !== undefined) work.plannedEndDate = input.plannedEndDate || undefined;
  if (input.realStartDate !== undefined) work.realStartDate = input.realStartDate || undefined;
  if (input.realEndDate !== undefined) work.realEndDate = input.realEndDate || undefined;
  if (input.notes !== undefined) work.notes = input.notes.trim() || undefined;

  recalculateTotals(work);
  return structuredClone(work);
}

export async function markCompleted(id: number): Promise<WorkDetail> {
  await respond(null);
  const work = find(id);

  work.state = "Concluída";
  if (!work.realEndDate) {
    work.realEndDate = new Date().toISOString().slice(0, 10);
  }
  if (!work.realStartDate && work.plannedStartDate) {
    work.realStartDate = work.plannedStartDate;
  }

  recalculateTotals(work);
  return structuredClone(work);
}

/** Valida e grava um item na obra (sem esperar pela resposta simulada). */
function storeBudgetItem(work: WorkDetail, input: NewBudgetItem): void {
  const item = { ...input, categoryName: normalizeBudgetCategory(input.categoryName) };
  const errors = budgetItemErrors(item, workPeriod(work, todayIso()));
  if (Object.keys(errors).length > 0) {
    throw new ApiError(422, Object.values(errors)[0]);
  }

  const clean = {
    ...item,
    plannedStartDate: item.plannedStartDate || undefined,
    plannedEndDate: item.plannedEndDate || undefined,
    realStartDate: item.realStartDate || undefined,
    realEndDate: item.realEndDate || undefined,
  };
  const existingIndex = item.id ? work.budgetItems.findIndex((b) => b.id === item.id) : -1;
  if (existingIndex >= 0) {
    work.budgetItems[existingIndex] = { ...work.budgetItems[existingIndex], ...clean, id: work.budgetItems[existingIndex].id };
  } else {
    work.budgetItems.push({ ...clean, id: item.id ?? nextBudgetId++ });
  }
}

export async function saveBudgetItem(workId: number, item: NewBudgetItem): Promise<WorkDetail> {
  await respond(null);
  const work = find(workId);
  storeBudgetItem(work, item);
  recalculateTotals(work);
  return structuredClone(work);
}

/**
 * Importação do template Excel. Enquanto não existe POST /api/works/:id/budget-items/import,
 * valida tudo primeiro (nada é gravado se uma linha falhar) e depois grava linha a linha.
 */
export async function importBudgetItems(workId: number, items: NewBudgetItem[], mode: BudgetImportMode): Promise<WorkDetail> {
  await respond(null);
  const work = find(workId);
  const period = workPeriod(work, todayIso());

  items.forEach((item, index) => {
    const errors = budgetItemErrors(item, period);
    const first = Object.values(errors)[0];
    if (first) throw new ApiError(422, `Item ${index + 1}: ${first}`);
  });

  if (mode === "replace") work.budgetItems = [];
  items.forEach((item) => storeBudgetItem(work, { ...item, id: undefined }));
  recalculateTotals(work);
  return structuredClone(work);
}

export async function setBudgetItemCompleted(workId: number, itemId: number, completed: boolean): Promise<WorkDetail> {
  await respond(null);
  const work = find(workId);
  const item = work.budgetItems.find((b) => b.id === itemId);
  if (!item) throw new ApiError(404, "Categoria de orçamento não encontrada");
  item.completed = completed;
  recalculateTotals(work);
  return structuredClone(work);
}

export async function deleteBudgetItem(workId: number, itemId: number): Promise<WorkDetail> {
  await respond(null);
  const work = find(workId);

  work.budgetItems = work.budgetItems.filter((b) => b.id !== itemId);
  recalculateTotals(work);
  return structuredClone(work);
}
