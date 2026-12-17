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
import { useCompleteBudgetItem, useDeleteBudgetItem } from "../../hooks/useWorks";

interface Props {
  work: WorkDetail;
}

function BudgetTable({ work }: Props) {
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const deleteMutation = useDeleteBudgetItem(work.id);
  const completeMutation = useCompleteBudgetItem(work.id);
  // Uma obra concluída fica fechada: o backend recusa (409) qualquer alteração ao orçamento.
  const readOnly = work.state === "Concluída";
  const actionError = completeMutation.error ?? deleteMutation.error;

  const handleDelete = (item: BudgetItem) => {
    if (window.confirm(`Tem a certeza que deseja remover a categoria "${item.categoryName}"?`)) {
      completeMutation.reset();
      deleteMutation.mutate(item.id);
    }
  };

  // Concluir põe a % a 100; reabrir abre o formulário do item para indicar a nova %.
  const toggleCompleted = (item: BudgetItem) => {
    if (item.completed) {
      setEditingItem(item);
      return;
    }
    deleteMutation.reset();
    completeMutation.mutate(item.id);
  };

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
  ];
  if (!readOnly) {
    columns.push({
      key: "actions",
      header: "",
      align: "right",
      render: (item) => (
        <BudgetRowActions
          item={item}
          busy={completeMutation.isPending || deleteMutation.isPending}
          onEdit={setEditingItem}
          onToggleCompleted={toggleCompleted}
          onDelete={handleDelete}
        />
      ),
    });
  }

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
          {!readOnly && (
            <>
              <Button icon="upload" onClick={() => setIsImporting(true)}>
                Importar orçamento
              </Button>
              <Button variant="primary" icon="plus" onClick={() => setIsAdding(true)}>
                Nova categoria
              </Button>
            </>
          )}
        </div>
      </div>

      {actionError && (
        <div role="alert" className="p-2.5">
          <Notice tone="warning">{actionError.message}</Notice>
        </div>
      )}

      {work.budgetItems.length > 0 ? (
        <>
          <Table
            columns={columns}
            rows={work.budgetItems}
            getRowKey={(item) => item.id}
            onRowClick={readOnly ? undefined : (item) => setEditingItem(item)}
          />
          <BudgetTotals items={work.budgetItems} />
        </>
      ) : (
        <EmptyState
          message="Ainda não existem categorias de orçamento nesta obra."
          action={
            readOnly ? undefined : (
              <Button variant="primary" icon="plus" onClick={() => setIsAdding(true)}>
                Adicionar categoria
              </Button>
            )
          }
        />
      )}

      {!readOnly && (isAdding || editingItem) && (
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
      {!readOnly && isImporting && <BudgetImportDrawer work={work} onClose={() => setIsImporting(false)} />}
    </Panel>
  );
}

export default BudgetTable;
