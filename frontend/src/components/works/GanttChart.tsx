import { useState } from "react";
import { Link } from "react-router-dom";

import { todayIso } from "../../lib/format";
import { GANTT_COLUMN_WIDTH, buildGanttScale, type DateRange, type GanttZoom } from "../../lib/gantt";
import type { PillTone } from "../ui/Pill";
import SegmentedChoice from "../ui/SegmentedChoice";
import GanttRow, { GANTT_LABEL_COLUMN } from "./GanttRow";

export interface GanttRowData {
  id: string | number;
  label: string;
  planned?: DateRange;
  /** Período real; numa linha em curso, termina hoje. */
  real?: DateRange;
  /** O período real ainda não terminou (o texto alternativo diz "em curso"). */
  ongoing?: boolean;
  tone: PillTone;
  href?: string;
  /** % concluída (0–100): preenche a barra até aí e aparece ao lado dela e no texto alternativo. */
  progress?: number;
}

interface Props {
  rows: GanttRowData[];
  /** Nome das linhas para os textos, como "obras" ou "itens". */
  noun: string;
  today?: string;
  /** `state` das ligações das linhas, por exemplo os filtros da lista para o "Voltar" do detalhe. */
  linkState?: unknown;
}

const zoomOptions: { value: GanttZoom; label: string }[] = [
  { value: "month", label: "Mês" },
  { value: "quarter", label: "Trimestre" },
];

const legend = [
  { label: "Planeado", className: "h-3 w-5 bg-line" },
  { label: "Real", className: "h-1.5 w-5 bg-muted" },
];

/** Diagrama de Gantt em CSS grid. Em telemóvel faz scroll horizontal só dentro do gráfico. */
function GanttChart({ rows, noun, today = todayIso(), linkState }: Props) {
  const [zoom, setZoom] = useState<GanttZoom>("month");

  const dated = rows.filter((row) => row.planned || row.real);
  const undated = rows.filter((row) => !row.planned && !row.real);

  const scale = buildGanttScale(dated.flatMap((row) => [...(row.planned ?? []), ...(row.real ?? [])]), zoom, today);
  const minWidth = scale.ticks.length * GANTT_COLUMN_WIDTH[zoom];
  const todayLeft = scale.at(today);

  return (
    <div className="grid gap-3 pb-3">
      <div className="flex flex-wrap items-center gap-3 px-3.5 pt-3">
        <div className="flex flex-wrap gap-4 text-[11px] text-muted">
          {legend.map((item) => (
            <span key={item.label} className="flex items-center gap-1.5">
              <i className={`rounded-control ${item.className}`} />
              {item.label}
            </span>
          ))}
          {rows.some((row) => row.progress !== undefined) && (
            <span className="flex items-center gap-1.5">
              <i className="h-3 w-5 rounded-control bg-line">
                <i className="block h-full w-3 rounded-control bg-muted/40" />
              </i>
              % concluída
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <i className="h-3 w-px bg-brand" />
            Hoje
          </span>
        </div>
        <div className="ml-auto w-[190px]">
          <SegmentedChoice label="Zoom do planeamento" options={zoomOptions} value={zoom} onChange={setZoom} />
        </div>
      </div>

      {dated.length > 0 ? (
        <div className="overflow-x-auto border-y border-line">
          <div className="relative" style={{ minWidth: `calc(${minWidth}px + 200px)` }}>
            <div className={`${GANTT_LABEL_COLUMN} border-b border-line bg-surface`}>
              <span className="sticky left-0 z-10 border-r border-line bg-surface px-3 py-2 text-[11px] font-semibold tracking-[.5px] text-muted uppercase">
                {noun}
              </span>
              <span aria-hidden="true" className="relative block h-[30px]">
                {scale.ticks.map((tick) => (
                  <span
                    key={tick.key}
                    className="absolute inset-y-0 flex items-center border-l border-line px-2 text-[11px] whitespace-nowrap text-muted"
                    style={{ left: `${tick.left}%`, width: `${tick.width}%` }}
                  >
                    {tick.label}
                  </span>
                ))}
              </span>
            </div>
            <div className="relative">
              {dated.map((row) => (
                <GanttRow key={row.id} row={row} scale={scale} linkState={linkState} />
              ))}
              {/* Linhas das colunas e de hoje, por cima das linhas mas sem apanhar cliques. */}
              <div aria-hidden="true" className={`${GANTT_LABEL_COLUMN} pointer-events-none absolute inset-0`}>
                <span />
                <span className="relative">
                  {scale.ticks.map((tick) => (
                    <i key={tick.key} className="absolute inset-y-0 border-l border-line/70" style={{ left: `${tick.left}%` }} />
                  ))}
                  <i className="absolute inset-y-0 w-px bg-brand" style={{ left: `${todayLeft}%` }} />
                </span>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <p className="px-3.5 text-xs text-muted">Ainda não há {noun.toLowerCase()} com datas para mostrar no planeamento.</p>
      )}

      {undated.length > 0 && (
        <div className="px-3.5">
          <h3 className="mb-1.5 text-[11px] font-semibold tracking-[.5px] text-muted uppercase">Sem datas definidas</h3>
          <ul className="m-0 flex list-none flex-wrap gap-1.5 p-0">
            {undated.map((row) => (
              <li key={row.id} className="rounded-control border border-line px-2 py-1 text-xs">
                {row.href ? (
                  <Link to={row.href} state={linkState} className="text-brand hover:underline">
                    {row.label}
                  </Link>
                ) : (
                  row.label
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export default GanttChart;
