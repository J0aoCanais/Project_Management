import { Link } from "react-router-dom";

import type { PropertyDetail } from "../../api/propertiesApi";
import { formatIsoDate, formatMoney } from "../../lib/format";
import Notice from "../ui/Notice";
import RecordFields from "../ui/RecordFields";

interface Props {
  property: PropertyDetail;
}

const dash = "—";
const money = (value: number | null) => (value === null ? dash : formatMoney(value));
const yesNo = (value: boolean | null) => (value === true ? "Sim" : value === false ? "Não" : dash);

/** Dados que ainda faltam a um imóvel criado a partir de uma lead. */
function missingFields(property: PropertyDetail): string[] {
  const missing: [boolean, string][] = [
    [!property.address, "morada"],
    [!property.typology, "tipologia"],
    [property.areaM2 === null, "área"],
    [property.askingPrice === null, "preço pedido"],
    [property.vvr === null, "VVR"],
  ];
  return missing.filter(([isMissing]) => isMissing).map(([, label]) => label);
}

/** Separador "Dados" do imóvel. */
function PropertyFields({ property }: Props) {
  const missing = missingFields(property);
  return (
    <>
      {missing.length > 0 && (
        <div className="mb-2">
          <Notice tone="warning">Faltam dados do imóvel: {missing.join(", ")}. Use "Editar" para os completar.</Notice>
        </div>
      )}
      <RecordFields
        title="Ficha técnica"
        fields={[
          { label: "Código", value: property.code },
          {
            label: "Lead de origem",
            value: (
              <Link to={`/leads/${property.leadId}`} className="text-brand hover:underline">
                LEA-{property.leadId}
                {property.leadStatus ? ` · ${property.leadStatus}` : ""}
              </Link>
            ),
          },
          {
            label: "Contacto",
            value: property.contactId ? (
              <Link to={`/contactos/${property.contactId}`} className="text-brand hover:underline">
                {property.contactName ?? `#${property.contactId}`}
              </Link>
            ) : (
              dash
            ),
          },
          { label: "Tipo", value: property.propertyType || dash },
          { label: "Tipologia", value: property.typology || dash },
          { label: "Motivo de venda", value: property.saleMotive || dash },
          { label: "Zona", value: property.zone || dash },
          { label: "Distrito", value: property.district || dash },
          { label: "O contacto é proprietário", value: property.contactOwns ? "Sim" : "Não" },
          { label: "Listado com imobiliária", value: yesNo(property.listedWithAgency) },
          { label: "Anunciado online", value: yesNo(property.advertisedOnline) },
          { label: "Área", value: property.areaM2 === null ? dash : `${property.areaM2.toLocaleString("pt-PT")} m²` },
          { label: "Ano de construção", value: property.constructionYear ?? dash },
          { label: "Estado de conservação", value: property.condition ?? dash },
          { label: "Certificado energético", value: property.energyCertificate ?? dash },
          { label: "Data de visita", value: property.visitDate ? formatIsoDate(property.visitDate) : dash },
          { label: "Preço pedido", value: money(property.askingPrice) },
          { label: "VVR", value: money(property.vvr) },
          { label: "Primeira proposta", value: money(property.firstProposal) },
          { label: "Proposta máxima", value: money(property.maxProposal) },
          { label: "Lucro estimado", value: money(property.profit) },
          {
            label: "Anúncio",
            value: property.sourceUrl ? (
              <a href={property.sourceUrl} target="_blank" rel="noreferrer" className="break-all text-brand hover:underline">
                Abrir anúncio
              </a>
            ) : (
              dash
            ),
          },
        ]}
      >
        <div className="px-3 py-3">
          <h3 className="mb-1 text-[11px] font-normal text-muted">Notas</h3>
          <p className="text-xs leading-relaxed whitespace-pre-line wrap-anywhere">{property.notes ?? "Sem notas."}</p>
        </div>
      </RecordFields>
    </>
  );
}

export default PropertyFields;
