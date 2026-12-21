import type { OperationFinance } from "../../api/operationsApi";
import { formatMoney, formatPercent } from "../../lib/format";
import FinanceResultsCard from "../opportunities/FinanceResultsCard";
import ResultsLine from "../opportunities/ResultsLine";
import Notice from "../ui/Notice";
import Panel from "../ui/Panel";

interface Props {
  /** As finanças guardadas: os resultados são os do backend, não os do formulário por guardar. */
  finance: OperationFinance;
  /** Há alterações por guardar: os números ainda não as refletem. */
  stale: boolean;
}

/** "12" → "12%", "12.5" → "12,50%". */
const rate = (value: number) => formatPercent(value, Number.isInteger(value) ? 0 : 2);

function OperationFinanceResults({ finance, stale }: Props) {
  const { values, extras, financials } = finance;
  if (!financials) {
    return (
      <Panel className="p-3.5">
        <Notice>Indique o preço anunciado para ver os resultados.</Notice>
      </Panel>
    );
  }
  const usesFinalPrice = values.finalSalePrice > 0;
  return (
    <FinanceResultsCard
      subtitle={stale ? "Valores guardados · guarde para recalcular" : "Calculada pelo servidor"}
      totalInvestment={financials.totalInvestment}
      breakdown={[
        { label: "Compra", value: values.realPurchasePrice },
        { label: "IMT, selo e escritura", value: values.imt + values.stampTax + values.registryCosts },
        { label: "Obra", value: financials.workCosts },
        { label: "Outros custos", value: extras.reduce((total, extra) => total + extra.value, 0) },
      ]}
      marginLabel="Margem (depois de IRC)"
      margin={financials.totalMargin}
      marginNote={`Depois da comissão imobiliária e do IRC (${values.ircPercent}%).`}
      marginLines={[
        { label: usesFinalPrice ? "Preço final de venda" : "Preço anunciado", value: usesFinalPrice ? values.finalSalePrice : values.advertisedPrice },
        { label: "Investimento total", value: -financials.totalInvestment || 0 },
      ]}
    >
      <div className="mt-5">
        <span className="block text-[11px] text-results-muted">Divisão da margem (depois de IRC)</span>
        <ul className="m-0 mt-3 grid list-none gap-1.5 border-t border-results-line p-0 pt-2.5">
          <ResultsLine label={`Investidores (${rate(financials.investorsPercent)})`} value={formatMoney(financials.investorsMargin)} />
          <ResultsLine label="Empresa" value={formatMoney(financials.ownerMargin)} strong />
        </ul>
      </div>
    </FinanceResultsCard>
  );
}

export default OperationFinanceResults;
