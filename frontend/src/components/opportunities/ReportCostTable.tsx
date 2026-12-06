import type { ExtraCost, FinanceValues } from "../../api/opportunitiesApi";
import type { FinanceResult } from "../../lib/finance";
import { formatMoney, formatPercent } from "../../lib/format";

interface Props {
  values: FinanceValues;
  extras: ExtraCost[];
  result: FinanceResult;
}

interface Row {
  label: string;
  value: number;
}

const rowClasses = "flex justify-between gap-3 border-b border-line py-1.5 text-xs";

function ReportCostTable({ values, extras, result }: Props) {
  const commission = values.commissionPercent;
  const rows: Row[] = [
    { label: "Preço de compra", value: values.purchasePrice },
    { label: "IMT, selo e escritura", value: values.imt + values.stampDuty + values.deedCosts },
    { label: "Obra", value: values.workCost },
    ...extras.filter((extra) => extra.value).map((extra) => ({ label: extra.label || "Outro custo", value: extra.value })),
  ];
  // Fora do investimento total: a comissão desconta na margem e o IRC é sobre o lucro.
  const outside: Row[] = [
    { label: `Comissão imobiliária (${formatPercent(commission, Number.isInteger(commission) ? 0 : 2)} + IVA)`, value: result.commission },
    { label: `IRC (${values.ircPercent}% do lucro)`, value: result.irc },
  ];
  return (
    <div className="mb-[18px] tabular-nums">
      <dl className="m-0">
        {rows.map((row, index) => (
          <div key={index} className={rowClasses}>
            <dt className="text-muted">{row.label}</dt>
            <dd className="m-0 text-right font-semibold">{formatMoney(row.value)}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t-2 border-ink py-1.5 text-[13px]">
          <dt className="font-bold">Investimento total</dt>
          <dd className="m-0 text-right font-semibold">{formatMoney(result.cost)}</dd>
        </div>
      </dl>
      <p className="mt-2.5 text-[10px] text-muted">Fora do investimento total</p>
      <dl className="m-0">
        {outside.map((row) => (
          <div key={row.label} className={rowClasses}>
            <dt className="text-muted italic">{row.label}</dt>
            <dd className="m-0 text-right font-semibold">{formatMoney(row.value)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default ReportCostTable;
