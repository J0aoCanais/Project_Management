import { Link } from "react-router-dom";

import type { OpportunityDetail } from "../../api/opportunitiesApi";
import { formatIsoDate, formatMoney } from "../../lib/format";
import { entityPath } from "../../lib/links";
import RecordFields from "../ui/RecordFields";

interface Props {
  detail: OpportunityDetail;
  /** Mantido por compatibilidade: as observações vêm do imóvel e já não se editam aqui. */
  editable?: boolean;
}

function OpportunitySummary({ detail }: Props) {
  const { property } = detail;
  return (
    <RecordFields
      title="Informação principal"
      fields={[
        { label: "Tipologia", value: detail.typology },
        { label: "Zona", value: detail.zone },
        { label: "Área", value: property.areaM2 ? `${property.areaM2} m²` : "—" },
        { label: "Preço pedido", value: formatMoney(detail.askingPrice) },
        { label: "VVR", value: formatMoney(detail.vvr) },
        {
          label: "Contacto",
          value:
            detail.contactId !== undefined ? (
              <Link to={entityPath({ kind: "contact", id: detail.contactId })} className="text-brand hover:underline">
                {detail.contactName ?? "Ver contacto"}
              </Link>
            ) : (
              (detail.contactName ?? "—")
            ),
        },
        {
          label: "Imóvel",
          value:
            property.id !== undefined ? (
              <Link to={entityPath({ kind: "property", id: property.id })} className="text-brand hover:underline">
                {property.code}
              </Link>
            ) : (
              property.code
            ),
        },
        { label: "Data de visita", value: property.visitDate ? formatIsoDate(property.visitDate) : "—" },
      ]}
    >
      {/* As observações são as notas do imóvel: editam-se no próprio imóvel. */}
      <div className="px-3 py-3">
        <h3 className="mb-1 text-[11px] font-normal text-muted">Observações (do imóvel)</h3>
        <p className="text-xs leading-relaxed whitespace-pre-line wrap-anywhere">{property.notes || "Sem observações."}</p>
      </div>
    </RecordFields>
  );
}

export default OpportunitySummary;
