// Escala do diagrama de Gantt: datas "aaaa-mm-dd" → posição em percentagem do eixo.

import { daysBetween, formatIsoDate, formatMonth, formatPercent } from "./format";

export type GanttZoom = "month" | "quarter";

/** Período de "aaaa-mm-dd" a "aaaa-mm-dd" (inclusive). */
export type DateRange = [string, string];

export interface GanttTick {
  key: string;
  label: string;
  left: number;
  width: number;
}

export interface GanttScale {
  start: string;
  end: string;
  ticks: GanttTick[];
  /** Posição de uma data no eixo, de 0 a 100. */
  at: (date: string) => number;
  /** Posição e largura de um período, em percentagem. */
  span: (range: DateRange) => { left: number; width: number };
}

/** Largura de cada coluna do eixo, em px; define a largura mínima do gráfico (scroll só dentro dele). */
export const GANTT_COLUMN_WIDTH: Record<GanttZoom, number> = { month: 88, quarter: 120 };

const pad2 = (n: number) => String(n).padStart(2, "0");
const monthStart = (year: number, month: number) => {
  const date = new Date(year, month, 1);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-01`;
};

/** Primeiro dia do mês (ou trimestre) de `date`. */
function periodStart(date: string, zoom: GanttZoom): string {
  const [year, month] = date.split("-").map(Number);
  const first = zoom === "quarter" ? Math.floor((month - 1) / 3) * 3 : month - 1;
  return monthStart(year, first);
}

function nextPeriod(date: string, zoom: GanttZoom): string {
  const [year, month] = date.split("-").map(Number);
  return monthStart(year, month - 1 + (zoom === "quarter" ? 3 : 1));
}

function tickLabel(date: string, zoom: GanttZoom): string {
  if (zoom === "month") return formatMonth(date.slice(0, 7));
  const [year, month] = date.split("-").map(Number);
  return `${Math.floor((month - 1) / 3) + 1}.º trim. ${String(year).slice(2)}`;
}

/**
 * Escala que cobre todas as datas (e hoje), alinhada ao início do mês ou trimestre.
 * Ex.: datas de 10/03 a 20/06, zoom mensal → eixo de 01/03 a 30/06 com 4 colunas.
 */
export function buildGanttScale(dates: string[], zoom: GanttZoom, today: string): GanttScale {
  const sorted = [...dates, today].sort();
  const start = periodStart(sorted[0], zoom);
  const endExclusive = nextPeriod(periodStart(sorted[sorted.length - 1], zoom), zoom);
  const totalDays = Math.max(1, daysBetween(start, endExclusive));
  const at = (date: string) => Math.max(0, Math.min(100, (daysBetween(start, date) / totalDays) * 100));

  const ticks: GanttTick[] = [];
  for (let from = start; from < endExclusive; from = nextPeriod(from, zoom)) {
    const to = nextPeriod(from, zoom);
    ticks.push({ key: from, label: tickLabel(from, zoom), left: at(from), width: at(to) - at(from) });
  }

  return {
    start,
    end: endExclusive,
    ticks,
    at,
    // O dia final conta inteiro, por isso a barra vai até ao dia seguinte.
    span: ([from, to]) => {
      const left = at(from);
      const right = Math.max(left, (Math.min(totalDays, daysBetween(start, to) + 1) / totalDays) * 100);
      return { left, width: Math.max(0.6, right - left) };
    },
  };
}

/** Texto alternativo de uma linha: "Planeado 01/03/2026–30/06/2026, real 10/03/2026–em curso". */
export function ganttRowDescription(planned?: DateRange, real?: DateRange, ongoing = false, progress?: number): string {
  const parts = [
    planned ? `Planeado ${formatIsoDate(planned[0])}–${formatIsoDate(planned[1])}` : "Sem datas planeadas",
    real ? `real ${formatIsoDate(real[0])}–${ongoing ? "em curso" : formatIsoDate(real[1])}` : "ainda sem início real",
    ...(progress === undefined ? [] : [`${formatPercent(progress, progress % 1 ? 1 : 0)} concluído`]),
  ];
  return parts.join(", ");
}
