import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";

import type { Lead, LeadStatus, NewLeadInput, NewLeadProperty } from "../api/leadsApi";
import type { CompactPropertyValues } from "../api/propertiesApi";
import { useContactTypeOptions, useContacts } from "../hooks/useContacts";
import { useImportLeads, useLeadSources, useLeads } from "../hooks/useLeads";
import { useZones } from "../hooks/useZones";
import { contactErrors } from "../lib/contactRules";
import { emptyContactForm, formToContactInput } from "../lib/contactForm";
import { compactPropertyErrors } from "../lib/propertyRules";
import { leadStatusOptions, leadImportColumns } from "../temp";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import ImportExcel, { type ImportConfig } from "../components/ui/ImportExcel";
import LoadingState from "../components/ui/LoadingState";
import Notice from "../components/ui/Notice";
import PageHeading from "../components/ui/PageHeading";
import Panel from "../components/ui/Panel";
import LeadFilters from "../components/leads/LeadFilters";
import LeadsTable from "../components/leads/LeadsTable";
import NewLeadDrawer from "../components/leads/NewLeadDrawer";

const importConfig: ImportConfig = {
  title: "Importar leads",
  templateName: "template_leads.csv",
  columns: leadImportColumns,
};

function positiveId(value: string | null): number | undefined {
  if (!value) return undefined;
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : undefined;
}

function rowToInput(
  row: string[],
  sources: { id: number; name: string }[],
  zones: { id: number; name: string }[],
  consultants: { id: number; name: string }[],
  contactTypes: string[],
): NewLeadInput {
  const [name = "", email = "", phone = "", type = "", sourceName = "", consultantName = "", propertyType = "", saleMotive = "", zoneName = "", owner = "", typology = "", district = "", address = "", message = ""] = row;
  const source = sources.find((item) => item.name === sourceName);
  const zone = zones.find((item) => item.name === zoneName);
  const consultant = consultantName ? consultants.find((item) => item.name === consultantName) : undefined;
  const property: NewLeadProperty = {
    propertyType,
    saleMotive,
    zoneId: zone?.id ?? 0,
    contactOwns: owner === "Sim",
    typology,
    district,
    address,
  };
  const propertyValues: CompactPropertyValues = {
    propertyType,
    saleMotive,
    zoneId: String(zone?.id ?? ""),
    contactOwns: owner,
    typology,
    district,
    address,
    // A importação de Excel não traz valores: preenchem-se depois na lead ou no imóvel.
    askingPrice: 0,
    vvr: 0,
    firstProposal: 0,
    maxProposal: 0,
  };
  const contactValues = { ...emptyContactForm, name, email, phone, type };

  if (!source) throw new Error(`Origem inválida para "${name}".`);
  if (consultantName && !consultant) throw new Error(`Consultor inválido para "${name}".`);
  if (!contactTypes.includes(type)) throw new Error(`Tipo de contacto inválido para "${name}".`);
  if (Object.keys(contactErrors(contactValues)).length) throw new Error(`Dados de contacto inválidos para "${name}".`);
  if (Object.keys(compactPropertyErrors(propertyValues, zones.map((item) => item.id))).length) {
    throw new Error(`Dados do imóvel inválidos para "${name}".`);
  }

  return {
    leadSourceId: source.id,
    consultantId: consultant?.id,
    message,
    property,
    newContact: formToContactInput(contactValues),
  };
}

function LeadsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  // "Novo imóvel" (página Imóveis) abre aqui a nova lead: cada imóvel nasce com uma lead.
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(() => Boolean((location.state as { newLead?: boolean } | null)?.newLead));
  const [importOpen, setImportOpen] = useState(false);
  const [createdLead, setCreatedLead] = useState<Lead>();
  const [importSummary, setImportSummary] = useState<string>();
  const sourcesQuery = useLeadSources();
  const contactsQuery = useContacts();
  const zonesQuery = useZones();
  const contactTypesQuery = useContactTypeOptions();
  const importMutation = useImportLeads();
  const query = params.get("q") ?? "";
  const statusValue = params.get("estado") ?? "";
  const status = leadStatusOptions.includes(statusValue) ? (statusValue as LeadStatus) : undefined;
  const sourceValue = params.get("origem") ?? "";
  const zoneValue = params.get("zona") ?? "";
  const consultantValue = params.get("consultor") ?? "";
  const showDiscarded = params.get("descartadas") === "1";
  const filters = useMemo(
    () => ({
      query,
      status,
      sourceId: positiveId(sourceValue),
      zoneId: positiveId(zoneValue),
      consultantId: positiveId(consultantValue),
      showdiscard: showDiscarded,
    }),
    [query, status, sourceValue, zoneValue, consultantValue, showDiscarded],
  );
  const leadsQuery = useLeads(filters);
  const updateFilter = (key: "q" | "estado" | "origem" | "zona" | "consultor", value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === "estado" && value === "Descartada") next.set("descartadas", "1");
    setParams(next, { replace: true });
  };
  const updateShowDiscarded = (checked: boolean) => {
    const next = new URLSearchParams(params);
    if (checked) next.set("descartadas", "1");
    else next.delete("descartadas");
    setParams(next, { replace: true });
  };
  const clearFilters = () => setParams({});
  const backTo = `/leads${params.toString() ? `?${params.toString()}` : ""}`;
  const contacts = contactsQuery.data ?? [];
  const consultants = contacts.filter((contact) => contact.roles.some((role) => role.toLowerCase() === "consultor"));
  const sources = sourcesQuery.data ?? [];
  const zones = zonesQuery.data ?? [];

  if (leadsQuery.isLoading || sourcesQuery.isLoading) return <LoadingState />;
  if (leadsQuery.isError) return <ErrorState onRetry={() => void leadsQuery.refetch()} />;
  if (sourcesQuery.isError) return <ErrorState onRetry={() => void sourcesQuery.refetch()} />;

  const handleImport = async (rows: string[][]) => {
    if (zonesQuery.isError || contactsQuery.isError || contactTypesQuery.isError) {
      throw new Error("Não foi possível carregar as zonas, os contactos ou os tipos de contacto.");
    }
    const inputs = rows.map((row) => rowToInput(row, sources, zones, consultants, contactTypesQuery.data ?? []));
    const result = await importMutation.mutateAsync(inputs);
    setImportSummary(`${result.created} leads importadas${result.skipped ? `; ${result.skipped} ignoradas por já existirem` : ""}.`);
  };

  return (
    <div>
      <PageHeading
        title="Leads"
        actions={
          <>
            <Button onClick={() => setImportOpen(true)}>Importar de Excel</Button>
            <Button variant="primary" icon="plus" onClick={() => { setCreatedLead(undefined); setDrawerOpen(true); }}>Nova lead</Button>
          </>
        }
      />
      {createdLead?.property && (
        <div className="mb-3">
          <Notice>
            Lead criada com sucesso.{" "}
            <Link className="font-semibold underline" to={`/imoveis/${createdLead.property.id}`}>
              Ver imóvel
            </Link>
          </Notice>
        </div>
      )}
      {importSummary && <div className="mb-3"><Notice>{importSummary}</Notice></div>}
      {(contactsQuery.isError || zonesQuery.isError) && (
        <div className="mb-3"><Notice tone="warning">Não foi possível carregar todos os filtros de contacto e zona.</Notice></div>
      )}
      <LeadFilters
        query={query}
        status={status ?? ""}
        source={sourceValue}
        zone={zoneValue}
        consultant={consultantValue}
        showDiscarded={showDiscarded}
        sources={sources}
        zones={zones}
        consultants={consultants}
        onChange={updateFilter}
        onShowDiscardedChange={updateShowDiscarded}
      />
      <Panel className="overflow-hidden">
        {leadsQuery.data?.length ? (
          <LeadsTable leads={leadsQuery.data} onRowClick={(lead) => navigate(`/leads/${lead.id}${backTo.includes("?") ? `?${backTo.split("?")[1]}` : ""}`)} />
        ) : (
          <EmptyState message="Nenhuma lead corresponde aos filtros." action={<Button onClick={clearFilters}>Limpar filtros</Button>} />
        )}
      </Panel>
      {drawerOpen && (
        <NewLeadDrawer
          onClose={() => setDrawerOpen(false)}
          onCreated={(lead) => {
            setCreatedLead(lead);
            setImportSummary(undefined);
          }}
        />
      )}
      {importOpen && (
        <ImportExcel
          config={importConfig}
          existingNames={(leadsQuery.data ?? []).map((lead) => lead.contactName)}
          onClose={() => setImportOpen(false)}
          onImport={handleImport}
        />
      )}
    </div>
  );
}

export default LeadsPage;
