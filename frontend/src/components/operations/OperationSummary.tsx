import { Link } from "react-router-dom";

import type { OperationDetail } from "../../api/operationsApi";
import { formatIsoDate, formatMoney } from "../../lib/format";
import RecordFields from "../ui/RecordFields";
import { calculateIrcBreakdown, IRC_RATE_PERCENT } from "../../lib/taxRules";

interface Props {
  operation: OperationDetail;
}

function OperationSummary({ operation }: Props) {
  const tax = calculateIrcBreakdown(operation.expectedPrice - operation.realPurchasePrice);
  return (
    <RecordFields
      title="Informação principal"
      fields={[
        { label: "Código", value: operation.code },
        { label: "Imóvel", value: `${operation.typology} · ${operation.title}` },
        { label: "Contacto comprador", value: operation.buyerName || "—" },
        { label: "Preço de compra real", value: formatMoney(operation.realPurchasePrice) },
        { label: "Preço previsto", value: formatMoney(operation.expectedPrice) },
        { label: "Margem antes de IRC", value: formatMoney(tax.preTaxMargin) },
        { label: `IRC (${IRC_RATE_PERCENT}%)`, value: formatMoney(tax.irc) },
        { label: "Margem prevista (após IRC)", value: formatMoney(tax.afterIrcMargin) },
        { label: "Preço final de venda", value: operation.finalSalePrice ? formatMoney(operation.finalSalePrice) : "—" },
        { label: "Data da escritura", value: operation.saleDeedDate ? formatIsoDate(operation.saleDeedDate) : "—" },
        {
          label: "Oportunidade de origem",
          value: operation.opportunityId ? <Link className="text-brand hover:underline" to={`/oportunidades/${operation.opportunityId}`}>Ver oportunidade</Link> : "—",
        },
      ]}
    />
  );
}

export default OperationSummary;
