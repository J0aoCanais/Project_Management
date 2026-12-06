// Nomes e limites das fases, num único sítio. Alinhado com `Phase` em app/models.py.

export interface Phase {
  name: string;
  /** Limite de dias na fase; o registo é assinalado quando o excede. */
  maxDaysStalled?: number;
}

export const DEFAULT_MAX_DAYS_STALLED = 10;

export const OPPORTUNITY_PHASES: Phase[] = [
  { name: "Novo", maxDaysStalled: 1 },
  { name: "Contactado", maxDaysStalled: 1 },
  { name: "Análise financeira", maxDaysStalled: 2 },
  { name: "Informação pendente", maxDaysStalled: 2 },
  { name: "Due diligence", maxDaysStalled: 7 },
  { name: "Negociação", maxDaysStalled: 3 },
  { name: "CPCV", maxDaysStalled: 3 },
  { name: "Aprovado", maxDaysStalled: 3 },
];

/** Numeradas a partir de 9, a seguir às oportunidades. */
export const OPERATION_PHASES: Phase[] = [
  { name: "Em aquisição" },
  { name: "Adquirido" },
  { name: "Em obra" },
  { name: "Em preparação para venda" },
  { name: "À venda" },
  { name: "Vendido" },
  { name: "Fechado" },
];

/** Nome da fase como vem do backend ("analise financeira") → nome do frontend ("Análise financeira"). */
export function phaseDisplayName(name: string | null | undefined): string {
  if (!name) return "—";
  const plain = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const known = [...OPPORTUNITY_PHASES, ...OPERATION_PHASES].find((phase) => plain(phase.name) === plain(name));
  return known?.name ?? name.charAt(0).toUpperCase() + name.slice(1);
}

export const LAST_OPPORTUNITY_PHASE = OPPORTUNITY_PHASES.length - 1;

export function isStalled(phase: Phase, daysInPhase: number): boolean {
  return daysInPhase > (phase.maxDaysStalled ?? DEFAULT_MAX_DAYS_STALLED);
}

export function formatStalledDuration(daysInPhase: number): string {
  if (daysInPhase <= 0) return "0 dias";
  const totalHours = Math.floor(daysInPhase * 24);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days === 0) return `${hours} ${hours === 1 ? "hora" : "horas"}`;
  if (hours === 0) return `${days} ${days === 1 ? "dia" : "dias"}`;
  return `${days} ${days === 1 ? "dia" : "dias"} e ${hours} ${hours === 1 ? "hora" : "horas"}`;
}
