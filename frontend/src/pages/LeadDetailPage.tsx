import { useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useConvertLead, useLead, useUpdateLeadStatus } from "../hooks/useLeads";
import EntityHeader from "../components/ui/EntityHeader";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import LoadingState from "../components/ui/LoadingState";
import RecordFields from "../components/ui/RecordFields";
import LeadActions from "../components/leads/LeadActions";
import LeadContactHistory from "../components/leads/LeadContactHistory";
import LeadStatusPill from "../components/leads/LeadStatusPill";
import NewOpportunityDrawer from "../components/opportunities/NewOpportunityDrawer";
import NewLeadDrawer from "../components/leads/NewLeadDrawer";
import Notice from "../components/ui/Notice";
import { formatDate, formatMoney } from "../lib/format";

/** Euros ou "—" quando ainda não há valor. */
const money = (value: number | undefined) => (value ? formatMoney(value) : "—");

function LeadDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const leadId = Number(id);
  const query = useLead(leadId);
  const updateStatus = useUpdateLeadStatus(leadId);
  const convert = useConvertLead(leadId);
  const [converting, setConverting] = useState(false);
  const [editing, setEditing] = useState(false);
  const backTo = `/leads${searchParams.toString() ? `?${searchParams.toString()}` : ""}`;
  if (query.isLoading) return <LoadingState />;
  if (query.isError) return <ErrorState onRetry={() => void query.refetch()} />;
  if (!query.data) return <EmptyState message="Lead não encontrada" action={<a className="text-brand underline" href="/leads">Voltar para leads</a>} />;
  const lead = query.data;
  return <div>
    <EntityHeader title={lead.contactName} type="Lead" backTo={backTo} meta={<LeadStatusPill status={lead.status} />} actions={<LeadActions leadId={leadId} status={lead.status} busy={updateStatus.isPending || convert.isPending} onEdit={() => setEditing(true)} onStatusChange={(status) => updateStatus.mutate({ status })} onConvert={() => setConverting(true)} />} />
    {convert.isError && <div role="alert" className="mb-3"><Notice tone="warning">A oportunidade foi criada, mas não foi possível marcar a lead como convertida.</Notice></div>}
    {updateStatus.isError && <div role="alert" className="mb-3"><Notice tone="warning">Não foi possível atualizar o estado da lead. Tente novamente.</Notice></div>}
    <div className="grid gap-3">
      <RecordFields fields={[
        { label: "Zona", value: lead.zone },
        { label: "Telemóvel", value: lead.phone },
        { label: "Origem", value: lead.source },
        { label: "Consultor", value: lead.consultant?.name ?? "—" },
        { label: "Data", value: formatDate(new Date(lead.createdAt)) },
        { label: "Estado", value: <LeadStatusPill status={lead.status} /> },
        { label: "Mensagem", value: lead.message || "—", wide: true },
        ...(lead.discardReason ? [{ label: "Motivo do descarte", value: lead.discardReason }] : []),
      ]} />
      {lead.property && (
        <RecordFields
          title="Imóvel"
          fields={[
            { label: "Tipo", value: lead.property.propertyType },
            { label: "Tipologia", value: lead.property.typology ?? "—" },
            { label: "Zona", value: lead.property.zone },
            { label: "Preço pedido", value: money(lead.property.askingPrice) },
            { label: "VVR", value: money(lead.property.vvr) },
            { label: "Primeira proposta", value: money(lead.property.firstProposal) },
            { label: "Proposta máxima", value: money(lead.property.maxProposal) },
            { label: "Morada", value: lead.property.address ?? "—" },
            {
              label: "Aceder",
              value: <Link className="text-brand hover:underline" to={`/imoveis/${lead.property.id}`}>Ver imóvel</Link>,
            },
          ]}
        />
      )}
      <LeadContactHistory leadId={leadId} entries={lead.contacts} />
    </div>
    {converting && (
      <NewOpportunityDrawer
        fromLead={{ id: lead.id, name: lead.contactName, zone: lead.zone, property: lead.property }}
        onClose={() => setConverting(false)}
        onCreated={(detail) => {
          setConverting(false);
          // Mesmo que marcar a lead falhe, a oportunidade já existe: abre-a na mesma.
          convert.mutate(undefined, { onSettled: () => navigate(`/oportunidades/${detail.id}`) });
        }}
      />
    )}
    {editing && <NewLeadDrawer lead={lead} onClose={() => setEditing(false)} />}
  </div>;
}

export default LeadDetailPage;
