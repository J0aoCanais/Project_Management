import { Link } from "react-router-dom";

import { formatPercent } from "../../lib/format";
import { ganttRowDescription, type GanttScale } from "../../lib/gantt";
import type { PillTone } from "../ui/Pill";
import type { GanttRowData } from "./GanttChart";

interface Props {
  row: GanttRowData;
  scale: GanttScale;
  linkState?: unknown;
}

// Barra clara = planeado; barra sólida = real. As mesmas cores dos `Pill`.
const plannedTones: Record<PillTone, string> = {
  neutral: "bg-line",
  blue: "bg-info-soft border border-info/30",
  brand: "bg-brand-soft border border-brand/30",
  amber: "bg-warning-soft border border-warning/30",
  green: "bg-success-soft border border-success/30",
  red: "bg-danger-soft border border-danger/30",
};

const realTones: Record<PillTone, string> = {
  neutral: "bg-muted",
  blue: "bg-info",
  brand: "bg-brand",
  amber: "bg-warning",
  green: "bg-success",
  red: "bg-danger",
};

// Preenchimento da % concluída dentro da barra planeada.
const progressTones: Record<PillTone, string> = {
  neutral: "bg-muted/40",
  blue: "bg-info/35",
  brand: "bg-brand/35",
  amber: "bg-warning/35",
  green: "bg-success/35",
  red: "bg-danger/35",
};

export const GANTT_LABEL_COLUMN = "grid grid-cols-[120px_minmax(0,1fr)] min-[721px]:grid-cols-[200px_minmax(0,1fr)]";

function GanttRow({ row, scale, linkState }: Props) {
  const planned = row.planned && scale.span(row.planned);
  const real = row.real && scale.span(row.real);
  const description = ganttRowDescription(row.planned, row.real, row.ongoing, row.progress);
  // A barra da % é a planeada; sem datas planeadas, usa-se a real.
  const bar = planned || real;
  const progress = row.progress === undefined ? undefined : Math.max(0, Math.min(100, row.progress));
  const barEnd = bar ? bar.left + bar.width : 0;

  const content = (
    <>
      <span className="sticky left-0 z-10 flex min-w-0 items-center border-r border-line bg-white px-3 text-xs group-hover:bg-surface">
        <span className="truncate font-semibold text-ink" title={row.label}>
          {row.label}
        </span>
        <span className="sr-only">: {description}</span>
      </span>
      <span aria-hidden="true" className="relative block h-10">
        {planned && (
          <i className={`absolute top-2.5 h-5 overflow-hidden rounded-control ${plannedTones[row.tone]}`} style={{ left: `${planned.left}%`, width: `${planned.width}%` }}>
            {progress !== undefined && <i className={`block h-full ${progressTones[row.tone]}`} style={{ width: `${progress}%` }} />}
          </i>
        )}
        {real && (
          <i className={`absolute top-[17px] h-1.5 rounded-control ${realTones[row.tone]}`} style={{ left: `${real.left}%`, width: `${real.width}%` }} />
        )}
        {bar && progress !== undefined && (
          // Ao lado da barra; perto do fim do gráfico passa para dentro, encostada ao fim.
          <b
            className={`absolute top-3 text-[11px] leading-4 font-semibold whitespace-nowrap text-ink tabular-nums ${barEnd > 90 ? "pr-1" : "pl-1.5"}`}
            style={barEnd > 90 ? { right: `${100 - barEnd}%` } : { left: `${barEnd}%` }}
          >
            {formatPercent(progress, progress % 1 ? 1 : 0)}
          </b>
        )}
      </span>
    </>
  );

  const classes = `${GANTT_LABEL_COLUMN} group border-b border-line last:border-b-0`;
  if (row.href) {
    return (
      <Link to={row.href} state={linkState} title={description} className={`${classes} hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand`}>
        {content}
      </Link>
    );
  }
  return (
    <div title={description} className={classes}>
      {content}
    </div>
  );
}

export default GanttRow;
