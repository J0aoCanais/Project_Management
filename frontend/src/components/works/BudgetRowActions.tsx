import type { BudgetItem } from "../../api/worksApi";
import Icon from "../ui/Icon";

interface Props {
  item: BudgetItem;
  busy?: boolean;
  onEdit: (item: BudgetItem) => void;
  onToggleCompleted: (item: BudgetItem) => void;
  onDelete: (item: BudgetItem) => void;
}

const iconButton = "rounded p-1 text-muted hover:bg-surface hover:text-ink";

/** Ações de uma linha do orçamento: marcar como concluída (100%) / reabrir (abre o formulário para a nova %), editar e remover. */
function BudgetRowActions({ item, busy = false, onEdit, onToggleCompleted, onDelete }: Props) {
  const toggleLabel = item.completed ? "Reabrir" : "Marcar como concluída";
  return (
    <div className="flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        disabled={busy}
        title={`${toggleLabel}: ${item.categoryName}`}
        aria-label={`${toggleLabel}: ${item.categoryName}`}
        className={`flex items-center gap-1 rounded px-1.5 py-1 text-xs font-semibold whitespace-nowrap disabled:opacity-50 ${
          item.completed ? "text-muted hover:bg-surface hover:text-ink" : "text-success hover:bg-success-soft"
        }`}
        onClick={() => onToggleCompleted(item)}
      >
        <Icon name={item.completed ? "clock" : "check"} size={14} />
        <span className="max-[720px]:sr-only">{toggleLabel}</span>
      </button>
      <button type="button" aria-label={`Editar ${item.categoryName}`} className={iconButton} onClick={() => onEdit(item)}>
        <Icon name="edit" size={14} />
      </button>
      <button
        type="button"
        aria-label={`Remover ${item.categoryName}`}
        className="rounded p-1 text-muted hover:bg-danger-soft hover:text-danger"
        onClick={() => onDelete(item)}
      >
        <Icon name="trash" size={14} />
      </button>
    </div>
  );
}

export default BudgetRowActions;
