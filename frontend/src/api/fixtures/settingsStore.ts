import {
  leadSourceNameError,
  maxDaysError,
  movementCategoryErrors,
} from "../../lib/settingsRules";
import {
  movementCategoriesFixture,
  settingsLeadSourcesFixture,
  settingsPhasesFixture,
} from "../../temp";
import { ApiError } from "../client";
import type {
  LeadSource,
  LeadSourceInput,
  MovementCategory,
  MovementCategoryInput,
  PhaseSetting,
} from "../settingsApi";

const LATENCY_MS = 150;
let nextLeadSourceId = Math.max(...settingsLeadSourcesFixture.map((source) => source.id)) + 1;
let nextMovementCategoryId = Math.max(...movementCategoriesFixture.map((category) => category.id)) + 1;

const respond = async <T,>(value: T): Promise<T> => {
  await new Promise((resolve) => setTimeout(resolve, LATENCY_MS));
  return structuredClone(value);
};

export async function listLeadSources() {
  return respond(settingsLeadSourcesFixture);
}

export async function saveLeadSource(id: number | undefined, input: LeadSourceInput) {
  await respond(null);
  if (id === undefined) {
    const error = leadSourceNameError(input.name ?? "");
    if (error) throw new ApiError(422, error);
    if (settingsLeadSourcesFixture.some((source) => source.name.toLocaleLowerCase() === input.name?.trim().toLocaleLowerCase())) {
      throw new ApiError(409, "Já existe uma origem com esse nome");
    }
    const source: LeadSource = { id: nextLeadSourceId++, name: input.name!.trim(), isActive: true };
    settingsLeadSourcesFixture.push(source);
    return structuredClone(source);
  }
  const source = settingsLeadSourcesFixture.find((item) => item.id === id);
  if (!source) throw new ApiError(404, "Origem de lead não encontrada");
  if (input.isActive !== undefined) source.isActive = input.isActive;
  return structuredClone(source);
}

export async function listPhases() {
  return respond(settingsPhasesFixture);
}

export async function editPhase(id: number, maxDaysStalled: number) {
  await respond(null);
  const phase = settingsPhasesFixture.find((item) => item.id === id);
  if (!phase) throw new ApiError(404, "Fase não encontrada");
  const error = maxDaysError(maxDaysStalled);
  if (error) throw new ApiError(422, error);
  phase.maxDaysStalled = maxDaysStalled;
  return structuredClone(phase);
}

export async function listMovementCategories() {
  return respond(movementCategoriesFixture);
}

export async function addMovementCategory(input: MovementCategoryInput) {
  await respond(null);
  const errors = movementCategoryErrors(input);
  if (Object.values(errors).some(Boolean)) throw new ApiError(422, Object.values(errors).find(Boolean) ?? "Dados inválidos");
  if (movementCategoriesFixture.some((category) => category.name.toLocaleLowerCase() === input.name.trim().toLocaleLowerCase())) {
    throw new ApiError(409, "Já existe uma categoria com esse nome");
  }
  const category: MovementCategory = { id: nextMovementCategoryId++, name: input.name.trim(), direction: input.direction };
  movementCategoriesFixture.push(category);
  return structuredClone(category);
}
