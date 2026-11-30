import type { WorkCard } from "../../api/worksApi";
import { todayIso } from "../../lib/format";
import GanttChart, { type GanttRowData } from "./GanttChart";
import { WORK_STATE_TONES } from "./workStateTones";

interface Props {
  works: WorkCard[];
  /** Filtros da lista (`?q=…`), para o "Voltar" do detalhe. */
  listSearch: string;
}

/** Vista Planeamento da lista de obras: uma linha por obra. */
function WorksGantt({ works, listSearch }: Props) {
  const today = todayIso();
  const rows: GanttRowData[] = works.map((work) => ({
    id: work.id,
    label: work.name,
    planned: work.plannedStartDate && work.plannedEndDate ? [work.plannedStartDate, work.plannedEndDate] : undefined,
    real: work.realStartDate ? [work.realStartDate, work.realEndDate ?? today] : undefined,
    ongoing: Boolean(work.realStartDate && !work.realEndDate),
    tone: WORK_STATE_TONES[work.state],
    href: `/obras/${work.id}`,
  }));

  return <GanttChart rows={rows} noun="Obras" today={today} linkState={{ listSearch }} />;
}

export default WorksGantt;
