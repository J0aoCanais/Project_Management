import type { WorkDetail } from "../../api/worksApi";
import { todayIso } from "../../lib/format";
import { budgetItemProgress, budgetItemState } from "../../lib/workRules";
import Panel from "../ui/Panel";
import GanttChart, { type GanttRowData } from "./GanttChart";
import PlanningBar from "./PlanningBar";
import { WORK_STATE_TONES } from "./workStateTones";

interface Props {
  work: WorkDetail;
}

/** Separador Planeamento: prazo da obra e Gantt dos itens de orçamento. */
function WorkPlanning({ work }: Props) {
  const today = todayIso();
  const rows: GanttRowData[] = work.budgetItems.map((item) => {
    const ongoing = Boolean(item.realStartDate && !item.realEndDate);
    return {
      id: item.id,
      label: item.categoryName,
      planned: item.plannedStartDate && item.plannedEndDate ? [item.plannedStartDate, item.plannedEndDate] : undefined,
      real: item.realStartDate ? [item.realStartDate, item.realEndDate ?? today] : undefined,
      ongoing,
      tone: WORK_STATE_TONES[budgetItemState(item, today)],
      progress: budgetItemProgress(item),
    };
  });

  return (
    <div className="grid gap-3.5">
      <Panel className="p-3.5">
        <h2 className="mb-3 text-xs font-bold text-ink">Prazo da obra</h2>
        <PlanningBar work={work} today={today} />
      </Panel>
      <Panel className="overflow-hidden">
        <div className="border-b border-line px-3.5 py-3">
          <h2 className="text-xs font-bold text-ink">Planeamento dos itens de orçamento</h2>
          <p className="text-[11px] text-muted">As datas e a % concluída de cada item editam-se no separador Orçamento.</p>
        </div>
        {rows.length > 0 ? (
          <GanttChart rows={rows} noun="Itens" today={today} />
        ) : (
          <p className="px-3.5 py-6 text-center text-xs text-muted">Ainda não existem itens de orçamento nesta obra.</p>
        )}
      </Panel>
    </div>
  );
}

export default WorkPlanning;
