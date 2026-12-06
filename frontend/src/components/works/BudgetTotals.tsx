import type { BudgetItem } from "../../api/worksApi";
import { formatMoney } from "../../lib/format";

interface Props {
  items: BudgetItem[];
}

const sum = (items: BudgetItem[], key: "budgetedValue" | "contractedValue" | "executedValue" | "invoicedValue" | "paidValue") =>
  items.reduce((acc, item) => acc + (item[key] || 0), 0);

/** Linha de totais do orçamento, com quantas categorias já estão concluídas (ex.: "6 de 10 concluídas"). */
function BudgetTotals({ items }: Props) {
  const completedCount = items.filter((item) => item.completed).length;
  return (
    <div className="border-t-2 border-line bg-surface px-3 py-2.5 text-xs">
      <div className="grid grid-cols-2 gap-2 font-bold min-[721px]:grid-cols-8 min-[721px]:items-center">
        <span className="col-span-2 flex flex-wrap items-baseline gap-x-2 text-ink">
          Totais da obra
          <span className="text-[11px] font-semibold text-muted tabular-nums">
            {completedCount} de {items.length} {items.length === 1 ? "concluída" : "concluídas"}
          </span>
        </span>
        <span className="text-right tabular-nums text-muted">{formatMoney(sum(items, "budgetedValue"))}</span>
        <span className="text-right tabular-nums text-ink">{formatMoney(sum(items, "contractedValue"))}</span>
        <span className="text-right tabular-nums text-muted">{formatMoney(sum(items, "executedValue"))}</span>
        <span className="text-right tabular-nums text-muted">{formatMoney(sum(items, "invoicedValue"))}</span>
        <span className="text-right tabular-nums text-success">{formatMoney(sum(items, "paidValue"))}</span>
      </div>
    </div>
  );
}

export default BudgetTotals;
