import { Link } from "react-router-dom";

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

export const GANTT_LABEL_COLUMN = "grid grid-cols-[120px_minmax(0,1fr)] min-[721px]:grid-cols-[200px_minmax(0,1fr)]";

function GanttRow({ row, scale, linkState }: Props) {
  const planned = row.planned && scale.span(row.planned);
  const real = row.real && scale.span(row.real);
  const description = ganttRowDescription(row.planned, row.real, row.ongoing);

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
          <i className={`absolute top-2.5 h-5 rounded-control ${plannedTones[row.tone]}`} style={{ left: `${planned.left}%`, width: `${planned.width}%` }} />
        )}
        {real && (
          <i className={`absolute top-[17px] h-1.5 rounded-control ${realTones[row.tone]}`} style={{ left: `${real.left}%`, width: `${real.width}%` }} />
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
