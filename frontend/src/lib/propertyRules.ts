import type { PropertyInput } from "../api/propertiesApi";
import { contactOwnsOptions, districtOptions, propertyTypeOptions, saleMotiveOptions, typologyOptions } from "../temp";
import { isValidIsoDate } from "./format";
import { MONEY, fitsRule, titleError, type NumberRule } from "./opportunityRules";

// Limites dos campos dos imóveis, iguais aos de app/schemas/properties_schema.py (o backend volta a validar).

/** Opções partilhadas pelo formulário do imóvel e pela nova lead (as mesmas do formulário do site do cliente). */
export const PROPERTY_TYPE_OPTIONS = propertyTypeOptions;
export const DISTRICT_OPTIONS = districtOptions;
export const SALE_REASON_OPTIONS = saleMotiveOptions;

/** Estado de conservação e classe do certificado energético. */
export const PROPERTY_CONDITION_OPTIONS = ["Novo", "Renovado", "Habitável", "A renovar", "Ruína"];
export const ENERGY_CERTIFICATE_OPTIONS = ["A+", "A", "B", "B-", "C", "D", "E", "F", "Isento"];

export const AREA: NumberRule = { min: 0, max: 99_999, decimals: 2 };
export const MIN_AREA = 1;
export const MIN_CONSTRUCTION_YEAR = 1800;

export const PROPERTY_TEXT_LIMITS = {
  sourceUrl: 300,
  notes: 500,
} as const;

/** Erro do URL do anúncio (opcional): tem de começar por http(s):// e ser um endereço válido. */
export function urlError(url: string): string | undefined {
  const text = url.trim();
  if (!text) return undefined;
  if (text.length > PROPERTY_TEXT_LIMITS.sourceUrl) return `Máximo de ${PROPERTY_TEXT_LIMITS.sourceUrl} caracteres.`;
  try {
    const parsed = new URL(text);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "O URL tem de começar por http:// ou https://.";
    if (!parsed.hostname.includes(".")) return "Indique um endereço válido.";
  } catch {
    return "Indique um URL válido, como https://www.idealista.pt/…";
  }
  return undefined;
}

/** Erro do ano de construção (opcional): entre 1800 e o ano atual. */
export function yearError(year: number | undefined, currentYear = new Date().getFullYear()): string | undefined {
  if (year === undefined) return undefined;
  if (!Number.isInteger(year) || year < MIN_CONSTRUCTION_YEAR || year > currentYear) return `Ano entre ${MIN_CONSTRUCTION_YEAR} e ${currentYear}.`;
  return undefined;
}

export function areaError(area: number): string | undefined {
  if (!fitsRule(area, AREA) || area < MIN_AREA) return `Área entre ${MIN_AREA} e ${AREA.max.toLocaleString("pt-PT")} m².`;
  return undefined;
}

export function priceError(value: number, label: string): string | undefined {
  if (!fitsRule(value, MONEY) || value <= 0) return `Indique ${label}.`;
  return undefined;
}

export type PropertyErrors = Partial<Record<keyof PropertyInput, string>>;

/** Erros do formulário de imóvel, por campo. Vazio quando se pode guardar.
 * Obrigatórios (os que o backend exige e que se sabem logo na lead): tipo, motivo de venda, zona e proprietário.
 * Os outros são opcionais, mas validados quando preenchidos. */
export function propertyErrors(input: PropertyInput, zoneIds: number[]): PropertyErrors {
  const optionalChoice = (value: string, options: string[], message: string) => (value && !options.includes(value) ? message : undefined);
  const errors: PropertyErrors = {
    address: input.address.trim() ? titleError(input.address) : undefined,
    propertyType: propertyTypeOptions.includes(input.propertyType) ? undefined : "Escolha o tipo de imóvel.",
    saleMotive: saleMotiveOptions.includes(input.saleMotive) ? undefined : "Indique o motivo de venda.",
    zoneId: zoneIds.includes(Number(input.zoneId)) ? undefined : "Escolha a zona.",
    contactOwns: contactOwnsOptions.includes(input.contactOwns) ? undefined : "Indique se o contacto é o proprietário.",
    typology: optionalChoice(input.typology, typologyOptions, "Escolha a tipologia."),
    district: optionalChoice(input.district, districtOptions, "Escolha o distrito."),
    listedWithAgency: optionalChoice(input.listedWithAgency, contactOwnsOptions, "Escolha Sim ou Não."),
    advertisedOnline: optionalChoice(input.advertisedOnline, contactOwnsOptions, "Escolha Sim ou Não."),
    areaM2: input.areaM2 ? areaError(input.areaM2) : undefined,
    constructionYear: yearError(input.constructionYear),
    askingPrice: input.askingPrice ? priceError(input.askingPrice, "o preço pedido") : undefined,
    vvr: input.vvr ? priceError(input.vvr, "o VVR") : undefined,
    visitDate: input.visitDate && !isValidIsoDate(input.visitDate) ? "Data de visita inválida." : undefined,
    sourceUrl: urlError(input.sourceUrl ?? ""),
    firstProposal: input.firstProposal ? priceError(input.firstProposal, "a primeira proposta") : undefined,
    maxProposal: input.maxProposal
      ? priceError(input.maxProposal, "a proposta máxima") ??
        (input.firstProposal && input.firstProposal > input.maxProposal ? "A proposta máxima não pode ser menor do que a primeira." : undefined)
      : undefined,
    notes: (input.notes ?? "").length > PROPERTY_TEXT_LIMITS.notes ? `Máximo de ${PROPERTY_TEXT_LIMITS.notes} caracteres.` : undefined,
  };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as PropertyErrors;
}

export function compactPropertyErrors(
  input: import("../api/propertiesApi").CompactPropertyValues,
  zoneIds: number[],
): Partial<Record<keyof typeof input, string>> {
  const errors = {
    propertyType: propertyTypeOptions.includes(input.propertyType) ? undefined : "Escolha o tipo de imóvel.",
    saleMotive: saleMotiveOptions.includes(input.saleMotive) ? undefined : "Indique o motivo de venda.",
    zoneId: zoneIds.includes(Number(input.zoneId)) ? undefined : "Escolha a zona.",
    contactOwns: input.contactOwns === "Sim" || input.contactOwns === "Não" ? undefined : "Indique se é proprietário.",
    typology: input.typology && !typologyOptions.includes(input.typology) ? "Escolha a tipologia." : undefined,
    address: input.address.trim() ? titleError(input.address) : undefined,
    district: input.district && !districtOptions.includes(input.district) ? "Escolha o distrito." : undefined,
    askingPrice: input.askingPrice ? priceError(input.askingPrice, "o preço pedido") : undefined,
    vvr: input.vvr ? priceError(input.vvr, "o VVR") : undefined,
    firstProposal: input.firstProposal ? priceError(input.firstProposal, "a primeira proposta") : undefined,
    maxProposal: input.maxProposal
      ? priceError(input.maxProposal, "a proposta máxima") ??
        (input.firstProposal && input.firstProposal > input.maxProposal ? "A proposta máxima não pode ser menor do que a primeira." : undefined)
      : undefined,
  };
  return Object.fromEntries(Object.entries(errors).filter(([, message]) => message)) as Partial<Record<keyof typeof input, string>>;
}
