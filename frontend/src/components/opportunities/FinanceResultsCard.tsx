import type { FinanceValues } from "../../api/opportunitiesApi";
import type { FinanceResult } from "../../lib/finance";
import { formatMoney, formatPercent } from "../../lib/format";
import Pill from "../ui/Pill";
import FinanceSplitResults from "./FinanceSplitResults";
import ResultsLine from "./ResultsLine";

interface Props {
  values: FinanceValues;
  result: FinanceResult;
}

const ROI_TARGET = 15;

function FinanceResultsCard({ values, result }: Props) {
  const breakdown = [
    { label: "Compra", value: values.purchasePrice },
    { label: "IMT, selo e escritura", value: values.imt + values.stampDuty + values.deedCosts },
    { label: "Obra", value: values.workCost },
    { label: "Outros custos", value: result.other },
  ];
  return (
    <aside className="min-w-0 rounded-panel bg-results p-[22px] wrap-anywhere text-white tabular-nums">
      <h2 className="text-sm font-semibold">Análise de rentabilidade</h2>
      <small className="text-[11px] text-results-muted">Atualizada em tempo real</small>

      <div className="mt-5">
        <span className="mb-1 block text-[11px] text-results-muted">Investimento total</span>
        <strong className="text-lg">{formatMoney(result.cost)}</strong>
      </div>
      <ul className="m-0 mt-3 grid list-none gap-1.5 border-t border-results-line p-0 pt-2.5">
        {breakdown.map((item) => (
          <ResultsLine key={item.label} label={item.label} value={formatMoney(item.value)} />
        ))}
      </ul>

      <div className="mt-5 rounded-panel border border-results-line bg-results-raised p-[15px]">
        <span className="mb-1 block text-[11px] text-results-muted">Margem estimada (depois de IRC)</span>
        <strong className="block text-[26px] leading-tight text-results-accent">{formatMoney(result.marginAfterTax)}</strong>
        <small className="block text-[11px] text-results-muted">
          {values.expectedSalePrice > 0 ? formatPercent(result.marginOnSale) : "—"} sobre a venda · antes de IRC: {formatMoney(result.margin)}
        </small>
        {/* A comissão não é investimento, mas desconta na margem: venda − investimento total − comissão − IRC. */}
        <ul className="m-0 mt-3 grid list-none gap-1.5 border-t border-results-line p-0 pt-2.5">
          <ResultsLine label="Venda prevista" value={formatMoney(values.expectedSalePrice)} />
          <ResultsLine label="Investimento total" value={formatMoney(-result.cost || 0)} />
          <ResultsLine label="Comissão imobiliária (c/ IVA)" value={formatMoney(-result.commission || 0)} />
          <ResultsLine label={`IRC (${values.ircPercent}% do lucro)`} value={formatMoney(-result.irc || 0)} />
        </ul>
      </div>

      <FinanceSplitResults values={values} result={result} />

      <div className="mt-5 grid grid-cols-2 gap-[15px]">
        <div>
          <span className="mb-1 block text-[11px] text-results-muted">ROI (após IRC)</span>
          <strong className="text-lg">{result.cost > 0 ? formatPercent(result.roi) : "—"}</strong>
        </div>
        <div>
          <span className="mb-1 block text-[11px] text-results-muted">ROI anualizado (após IRC)</span>
          <strong className="text-lg">{result.cost > 0 && values.termMonths > 0 ? formatPercent(result.annualRoi) : "—"}</strong>
        </div>
      </div>

      <div className="mt-5">
        <Pill tone={result.roi > ROI_TARGET ? "green" : "amber"}>{result.roi > ROI_TARGET ? "Rentabilidade acima do objetivo" : "Rever pressupostos"}</Pill>
      </div>
    </aside>
  );
}

export default FinanceResultsCard;
