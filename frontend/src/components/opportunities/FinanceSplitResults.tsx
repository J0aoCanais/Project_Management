import type { FinanceValues } from "../../api/opportunitiesApi";
import type { FinanceResult } from "../../lib/finance";
import { formatMoney, formatPercent } from "../../lib/format";
import { effectivePassiveTax, netReturnWithRate } from "../../lib/taxRules";
import ResultsLine from "./ResultsLine";

interface Props {
  values: FinanceValues;
  result: FinanceResult;
}

const listClasses = "m-0 mt-3 grid list-none gap-1.5 border-t border-results-line p-0 pt-2.5";

/**
 * No cartão de resultados: a margem depois de IRC dividida entre o investidor ativo e o passivo (particular ou empresa),
 * e o retorno líquido do passivo depois do imposto dele (editável na análise).
 */
function FinanceSplitResults({ values, result }: Props) {
  const share = values.investorSharePercent;
  const passiveShare = 100 - share;
  const net = netReturnWithRate({ grossProfit: result.companyProfit, investedCapital: result.cost, termMonths: values.termMonths, taxRate: effectivePassiveTax(values.passiveInvestorKind, values.termMonths, values.passiveInvestorTax) });
  return (
    <>
      <div className="mt-5">
        <span className="block text-[11px] text-results-muted">Margens das duas partes (depois de IRC)</span>
        <ul className={listClasses}>
          <ResultsLine label={`Investidor ativo (${formatPercent(share, 0)})`} value={formatMoney(result.investorProfit)} />
          <ResultsLine label={`Investidor passivo · ${values.passiveInvestorKind} (${formatPercent(passiveShare, 0)})`} value={formatMoney(result.companyProfit)} />
        </ul>
      </div>
      <div className="mt-5">
        <span className="block text-[11px] text-results-muted">Retorno líquido do investidor passivo · {values.passiveInvestorKind}</span>
        <ul className={listClasses}>
          <ResultsLine label={`Imposto do investidor passivo (${formatPercent(effectivePassiveTax(values.passiveInvestorKind, values.termMonths, values.passiveInvestorTax), 0)})`} value={formatMoney(-result.passiveTax || 0)} />
          <ResultsLine label="Lucro líquido do investidor passivo" value={formatMoney(result.passiveNet)} strong />
          <ResultsLine label="Cash-on-cash" value={result.cost > 0 ? formatPercent(net.cashOnCash) : "—"} />
          <ResultsLine label="ROI anualizado do investidor" value={result.cost > 0 && values.termMonths > 0 ? formatPercent(net.annualized) : "—"} />
        </ul>
      </div>
    </>
  );
}

export default FinanceSplitResults;
