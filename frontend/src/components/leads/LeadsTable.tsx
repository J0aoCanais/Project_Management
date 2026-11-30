import { Link } from "react-router-dom";
import type { Lead } from "../../api/leadsApi";
import { formatDate, formatMoney } from "../../lib/format";
import Table, { type TableColumn } from "../ui/Table";
import LeadStatusPill from "./LeadStatusPill";

interface Props {
  leads: Lead[];
  onRowClick: (lead: Lead) => void;
}

const columns: TableColumn<Lead>[] = [
  { key: "name", header: "Nome", render: (lead) => lead.contactName },
  { key: "consultant", header: "Consultor", render: (lead) => lead.consultant?.name ?? "—" },
  {
    key: "property",
    header: "Imóvel",
    render: (lead) =>
      lead.property ? (
        <Link
          className="text-brand hover:underline"
          to={`/imoveis/${lead.property.id}`}
          onClick={(event) => event.stopPropagation()}
        >
          {[lead.property.propertyType, lead.property.typology].filter(Boolean).join(" · ")}
        </Link>
      ) : "—",
  },
  {
    key: "prices",
    header: "Preço pedido · VVR",
    align: "right",
    render: (lead) => [lead.property?.askingPrice, lead.property?.vvr].map((value) => (value ? formatMoney(value) : "—")).join(" · "),
  },
  { key: "zone", header: "Zona", render: (lead) => lead.zone },
  { key: "phone", header: "Telemóvel", render: (lead) => lead.phone },
  { key: "source", header: "Origem", render: (lead) => lead.source },
  { key: "status", header: "Estado", render: (lead) => <LeadStatusPill status={lead.status} /> },
  { key: "date", header: "Data", render: (lead) => formatDate(new Date(lead.createdAt)) },
];

function LeadsTable({ leads, onRowClick }: Props) {
  return <Table columns={columns} rows={leads} getRowKey={(lead) => lead.id} onRowClick={onRowClick} />;
}

export default LeadsTable;
