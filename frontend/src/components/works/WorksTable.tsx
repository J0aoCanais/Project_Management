import { useMemo } from "react";

import type { WorkCard } from "../../api/worksApi";
import { formatIsoDate, formatMoney } from "../../lib/format";
import Pill from "../ui/Pill";
import Table, { type TableColumn } from "../ui/Table";
import PlanningBar from "./PlanningBar";
import { WORK_STATE_TONES } from "./workStateTones";

interface Props {
  works: WorkCard[];
  onRowClick?: (work: WorkCard) => void;
  hideOperationColumn?: boolean;
}

function WorksTable({ works, onRowClick, hideOperationColumn = false }: Props) {
  const columns = useMemo<TableColumn<WorkCard>[]>(() => {
    const cols: TableColumn<WorkCard>[] = [
      {
        key: "name",
        header: "Obra",
        render: (work) => <strong className="font-semibold text-ink">{work.name}</strong>,
      },
    ];

    if (!hideOperationColumn) {
      cols.push({
        key: "operation",
        header: "Operação",
        render: (work) => <span className="text-muted">{work.operationCode}</span>,
      });
    }

    cols.push(
      {
        key: "state",
        header: "Estado",
        render: (work) => <Pill tone={WORK_STATE_TONES[work.state]}>{work.state}</Pill>,
      },
      {
        key: "plannedStart",
        header: "Início previsto",
        render: (work) => (work.plannedStartDate ? formatIsoDate(work.plannedStartDate) : "—"),
      },
      {
        key: "plannedEnd",
        header: "Fim previsto",
        render: (work) => (work.plannedEndDate ? formatIsoDate(work.plannedEndDate) : "—"),
      },
      {
        key: "budget",
        header: "Orçamento",
        align: "right",
        render: (work) => <span className="tabular-nums font-semibold">{formatMoney(work.totalBudget)}</span>,
      },
      {
        key: "planning",
        header: "Prazo · executado",
        align: "right",
        render: (work) => <PlanningBar work={work} compact />,
      },
    );

    return cols;
  }, [hideOperationColumn]);

  return <Table columns={columns} rows={works} getRowKey={(work) => work.id} onRowClick={onRowClick} />;
}

export default WorksTable;
