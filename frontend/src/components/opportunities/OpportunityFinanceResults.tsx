import type { FinanceValues } from "../../api/opportunitiesApi";
import type { FinanceResult } from "../../lib/finance";
import { formatMoney, formatPercent } from "../../lib/format";
import Pill from "../ui/Pill";
import FinanceResultsCard from "./FinanceResultsCard";
import FinanceSplitResults from "./FinanceSplitResults";

interface Props {
  values: FinanceValues;
  result: FinanceResult;
}

const ROI_TARGET = 15;

/** Cartão de resultados da análise financeira de uma oportunidade, calculado no browser (`calcFinance`). */
function OpportunityFinanceResults({ values, result }: Props) {
  return (
    <FinanceResultsCard
      subtitle="Atualizada em tempo real"
      totalInvestment={result.cost}
      breakdown={[
        { label: "Compra", value: values.purchasePrice },
        { label: "IMT, selo e escritura", value: values.imt + values.stampDuty + values.deedCosts },
        { label: "Obra", value: values.workCost },
        { label: "Outros custos", value: result.other },
      ]}
      marginLabel="Margem estimada (depois de IRC)"
      margin={result.marginAfterTax}
      marginNote={`${values.expectedSalePrice > 0 ? formatPercent(result.marginOnSale) : "—"} sobre a venda · antes de IRC: ${formatMoney(result.margin)}`}
      // A comissão não é investimento, mas desconta na margem: venda − investimento total − comissão − IRC.
      marginLines={[
        { label: "Venda prevista", value: values.expectedSalePrice },
        { label: "Investimento total", value: -result.cost || 0 },
        { label: "Comissão imobiliária (c/ IVA)", value: -result.commission || 0 },
        { label: `IRC (${values.ircPercent}% do lucro)`, value: -result.irc || 0 },
      ]}
    >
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
    </FinanceResultsCard>
  );
}

export default OpportunityFinanceResults;
