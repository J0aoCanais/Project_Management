import { useState } from "react";

import type { BudgetItem, WorkDetail } from "../../api/worksApi";
import { downloadBudgetTemplate } from "../../lib/budgetExcel";
import { formatMoney, todayIso } from "../../lib/format";
import { workPeriod } from "../../lib/workRules";
import Button from "../ui/Button";
import EmptyState from "../ui/EmptyState";
import Notice from "../ui/Notice";
import Panel from "../ui/Panel";
import Pill from "../ui/Pill";
import Table, { type TableColumn } from "../ui/Table";
import BudgetImportDrawer from "./BudgetImportDrawer";
import BudgetRowActions from "./BudgetRowActions";
import BudgetTotals from "./BudgetTotals";
import NewBudgetItemDrawer from "./NewBudgetItemDrawer";
import { useDeleteBudgetItem, useSetBudgetItemCompleted } from "../../hooks/useWorks";

interface Props {
  work: WorkDetail;
}

function BudgetTable({ work }: Props) {
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const deleteMutation = useDeleteBudgetItem(work.id);
  const completedMutation = useSetBudgetItemCompleted(work.id);

  const handleDelete = (item: BudgetItem) => {
    if (window.confirm(`Tem a certeza que deseja remover a categoria "${item.categoryName}"?`)) {
      deleteMutation.mutate(item.id);
    }
  };

  const toggleCompleted = (item: BudgetItem) => completedMutation.mutate({ itemId: item.id, completed: !item.completed });

  const money = (key: "budgetedValue" | "executedValue" | "invoicedValue", item: BudgetItem) => (
    <span className="tabular-nums">{formatMoney(item[key])}</span>
  );

  const columns: TableColumn<BudgetItem>[] = [
    {
      key: "category",
      header: "Categoria",
      render: (item) => (
        <span className="flex min-w-0 flex-wrap items-center gap-1.5">
          <strong className="truncate font-semibold text-ink">{item.categoryName}</strong>
          {item.completed && <Pill tone="green">Concluída</Pill>}
        </span>
      ),
    },
    {
      key: "contractor",
      header: "Empreiteiro",
      render: (item) => <span className="text-muted">{item.contractorName}</span>,
    },
    { key: "budgeted", header: "Previsto", align: "right", render: (item) => money("budgetedValue", item) },
    {
      key: "contracted",
      header: "Contratado",
      align: "right",
      render: (item) => <span className="tabular-nums font-semibold">{formatMoney(item.contractedValue)}</span>,
    },
    { key: "executed", header: "Executado", align: "right", render: (item) => money("executedValue", item) },
    { key: "invoiced", header: "Faturado", align: "right", render: (item) => money("invoicedValue", item) },
    {
      key: "paid",
      header: "Pago",
      align: "right",
      render: (item) => <span className="tabular-nums text-success">{formatMoney(item.paidValue)}</span>,
    },
    {
      key: "actions",
      header: "",
      align: "right",
      render: (item) => (
        <BudgetRowActions
          item={item}
          busy={completedMutation.isPending}
          onEdit={setEditingItem}
          onToggleCompleted={toggleCompleted}
          onDelete={handleDelete}
        />
      ),
    },
  ];

  return (
    <Panel className="overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-line px-3.5 py-3 min-[721px]:flex-row min-[721px]:items-center">
        <div>
          <h2 className="text-xs font-bold text-ink">Orçamento por categoria</h2>
          <p className="text-[11px] text-muted">Controlo de custos por empreiteiro e rúbrica da obra</p>
        </div>
        <div className="flex flex-wrap gap-2 min-[721px]:ml-auto">
          <Button icon="download" onClick={() => void downloadBudgetTemplate()}>
            Descarregar template
          </Button>
          <Button icon="upload" onClick={() => setIsImporting(true)}>
            Importar orçamento
          </Button>
          <Button variant="primary" icon="plus" onClick={() => setIsAdding(true)}>
            Nova categoria
          </Button>
        </div>
      </div>

      {completedMutation.isError && (
        <div role="alert" className="p-2.5">
          <Notice tone="warning">Não foi possível alterar o estado da categoria. Tente novamente.</Notice>
        </div>
      )}

      {work.budgetItems.length > 0 ? (
        <>
          <Table
            columns={columns}
            rows={work.budgetItems}
            getRowKey={(item) => item.id}
            onRowClick={(item) => setEditingItem(item)}
          />
          <BudgetTotals items={work.budgetItems} />
        </>
      ) : (
        <EmptyState
          message="Ainda não existem categorias de orçamento nesta obra."
          action={
            <Button variant="primary" icon="plus" onClick={() => setIsAdding(true)}>
              Adicionar categoria
            </Button>
          }
        />
      )}

      {(isAdding || editingItem) && (
        <NewBudgetItemDrawer
          workId={work.id}
          itemToEdit={editingItem}
          period={workPeriod(work, todayIso())}
          onClose={() => {
            setIsAdding(false);
            setEditingItem(null);
          }}
        />
      )}
      {isImporting && <BudgetImportDrawer work={work} onClose={() => setIsImporting(false)} />}
    </Panel>
  );
}

export default BudgetTable;
