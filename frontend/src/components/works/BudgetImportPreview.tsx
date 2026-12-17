import { formatMoney } from "../../lib/format";
import type { ParsedBudgetRow } from "../../lib/budgetImport";
import Panel from "../ui/Panel";
import Table, { type TableColumn } from "../ui/Table";

interface Props {
  rows: ParsedBudgetRow[];
}

const cell = (row: ParsedBudgetRow, content: string) => (
  <span className={row.errors.length ? "text-danger" : undefined}>{content || "—"}</span>
);

const columns: TableColumn<ParsedBudgetRow>[] = [
  { key: "category", header: "Categoria", truncate: true, render: (row) => cell(row, row.item.categoryName) },
  {
    key: "errors",
    header: "Validação",
    render: (row) =>
      row.errors.length ? (
        <ul className="m-0 list-none p-0 text-[11px] whitespace-normal text-danger">
          {row.errors.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      ) : (
        <span className="text-[11px] text-success">Linha {row.line}: sem erros</span>
      ),
  },
  { key: "contractor", header: "Empreiteiro", truncate: true, render: (row) => cell(row, row.item.contractorName ?? "") },
  { key: "contracted", header: "Contratado", align: "right", render: (row) => cell(row, formatMoney(row.item.contractedValue)) },
];

/** Linhas lidas do Excel antes de gravar; as linhas com erro ficam a vermelho, com a mensagem ao lado. */
function BudgetImportPreview({ rows }: Props) {
  const withErrors = rows.filter((row) => row.errors.length).length;
  return (
    <div className="grid gap-2">
      <p className="text-xs text-muted">
        {rows.length} {rows.length === 1 ? "linha lida" : "linhas lidas"}
        {withErrors > 0 && <strong className="text-danger"> · {withErrors} com erros</strong>}
      </p>
      <Panel className="overflow-hidden">
        <Table columns={columns} rows={rows} getRowKey={(row) => row.line} />
      </Panel>
    </div>
  );
}

export default BudgetImportPreview;
