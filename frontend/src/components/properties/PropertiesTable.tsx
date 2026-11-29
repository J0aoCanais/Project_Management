import { useLocation, useNavigate } from "react-router-dom";

import type { PropertySummary } from "../../api/propertiesApi";
import { formatIsoDate, formatMoney } from "../../lib/format";
import Table, { type TableColumn } from "../ui/Table";
import PropertyStagePill from "./PropertyStagePill";

interface Props {
  properties: PropertySummary[];
}

const dash = "—";
const money = (value: number | null) => (value === null ? dash : formatMoney(value));

const columns: TableColumn<PropertySummary>[] = [
  {
    key: "address",
    header: "Morada / Zona",
    render: (property) => (
      <span className="block max-w-[320px] wrap-anywhere whitespace-normal">
        {property.address || <span className="text-muted">Morada por indicar</span>} · {property.zone || dash}
      </span>
    ),
  },
  { key: "stage", header: "Fase", render: (property) => <PropertyStagePill stage={property.stage} phase={property.stagePhase} /> },
  { key: "typology", header: "Tipologia", render: (property) => [property.typology, property.propertyType].filter(Boolean).join(" · ") || dash },
  { key: "motive", header: "Motivo de venda", truncate: true, render: (property) => property.saleMotive || dash },
  { key: "area", header: "Área (m²)", align: "right", render: (property) => (property.areaM2 === null ? dash : property.areaM2.toLocaleString("pt-PT")) },
  { key: "asking", header: "Preço pedido", align: "right", render: (property) => money(property.askingPrice) },
  { key: "vvr", header: "VVR", align: "right", render: (property) => money(property.vvr) },
  {
    key: "profit",
    header: "Lucro estimado",
    align: "right",
    render: (property) => <span className={(property.profit ?? 0) < 0 ? "text-danger" : ""}>{money(property.profit)}</span>,
  },
  { key: "visit", header: "Visita", render: (property) => (property.visitDate ? formatIsoDate(property.visitDate) : dash) },
];

function PropertiesTable({ properties }: Props) {
  const navigate = useNavigate();
  const { search } = useLocation();
  return (
    <Table
      columns={columns}
      rows={properties}
      getRowKey={(property) => property.id}
      onRowClick={(property) => navigate(`/imoveis/${property.id}`, { state: { listSearch: search } })}
    />
  );
}

export default PropertiesTable;
