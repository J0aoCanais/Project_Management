import { formatMoney } from "../../lib/format";

interface Props {
  rows: { label: string; value: number }[];
  totalLabel: string;
  total: number;
}

function ReportCostTable({ rows, totalLabel, total }: Props) {
  return (
    <dl className="m-0 mb-[18px] tabular-nums">
      {rows.map((row, index) => (
        <div key={`${row.label}-${index}`} className="flex justify-between gap-3 border-b border-line py-1.5 text-xs">
          <dt className="text-muted">{row.label}</dt>
          <dd className="m-0 text-right font-semibold">{formatMoney(row.value)}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-3 border-t-2 border-ink py-1.5 text-[13px]">
        <dt className="font-bold">{totalLabel}</dt>
        <dd className="m-0 text-right font-semibold">{formatMoney(total)}</dd>
      </div>
    </dl>
  );
}

export default ReportCostTable;
