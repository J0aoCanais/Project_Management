import type { FinanceValues } from "../../api/opportunitiesApi";
import type { FinanceResult } from "../../lib/finance";
import { formatMoney, formatPercent } from "../../lib/format";
import ReportKpiRow, { type Kpi } from "./ReportKpiRow";

interface Props {
  values: FinanceValues;
  result: FinanceResult;
}

/** Linha de cima: a operação. Linha de baixo: na ótica do investidor passivo (a parte dele, o imposto e o que recebe). */
function ReportKpis({ values, result }: Props) {
  const share = 100 - values.investorSharePercent;
  const term = values.termMonths > 0 ? ` · ${values.termMonths} ${values.termMonths === 1 ? "mês" : "meses"}` : "";
  const operation: Kpi[] = [
    { label: "Investimento total", value: formatMoney(result.cost) },
    { label: "Venda prevista", value: formatMoney(values.expectedSalePrice) },
    { label: "Margem estimada", value: formatMoney(result.margin) },
  ];
  const investor: Kpi[] = [
    { label: `A sua parte (${formatPercent(share, 0)})`, value: formatMoney(result.companyProfit) },
    { label: `O seu imposto (${formatPercent(result.passiveTaxRate, 0)})`, value: formatMoney(-result.passiveTax || 0) },
    { label: "Quanto recebe", value: formatMoney(result.passiveNet) },
    { label: "Cash-on-cash", value: result.cost > 0 ? formatPercent(result.passiveCashOnCash) : "—" },
    { label: `ROI anualizado${term}`, value: result.cost > 0 && values.termMonths > 0 ? formatPercent(result.passiveAnnualized) : "—" },
  ];
  return (
    <div className="border-t border-line">
      <ReportKpiRow kpis={operation} className="grid-cols-2 min-[721px]:grid-cols-3 print:grid-cols-3" />
      <ReportKpiRow kpis={investor} className="grid-cols-2 min-[721px]:grid-cols-5 print:grid-cols-5" />
    </div>
  );
}

export default ReportKpis;
