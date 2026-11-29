import type { LeadSource } from "../../api/leadsApi";
import type { Zone } from "../../api/zonesApi";
import type { Contact } from "../../api/contactsApi";
import { leadStatusOptions } from "../../temp";
import Filters from "../ui/Filters";

interface Props {
  query: string;
  status: string;
  source: string;
  zone: string;
  consultant: string;
  showDiscarded: boolean;
  sources: LeadSource[];
  zones: Zone[];
  consultants: Contact[];
  onChange: (key: "q" | "estado" | "origem" | "zona" | "consultor", value: string) => void;
  onShowDiscardedChange: (checked: boolean) => void;
}

function LeadFilters({
  query,
  status,
  source,
  zone,
  consultant,
  showDiscarded,
  sources,
  zones,
  consultants,
  onChange,
  onShowDiscardedChange,
}: Props) {
  return (
    <div>
      <Filters
        search={{
          placeholder: "Pesquisar por nome, email ou telemóvel...",
          value: query,
          onChange: (value) => onChange("q", value),
        }}
        selects={[
          { id: "estado", allLabel: "Todos os estados", options: leadStatusOptions, value: status, onChange: (value) => onChange("estado", value) },
          { id: "origem", allLabel: "Todas as origens", options: sources.map((item) => ({ value: String(item.id), label: item.name })), value: source, onChange: (value) => onChange("origem", value) },
          { id: "zona", allLabel: "Todas as zonas", options: zones.map((item) => ({ value: String(item.id), label: item.name })), value: zone, onChange: (value) => onChange("zona", value) },
          { id: "consultor", allLabel: "Todos os consultores", options: consultants.map((item) => ({ value: String(item.id), label: item.name })), value: consultant, onChange: (value) => onChange("consultor", value) },
        ]}
      />
      <label className="mb-2 flex w-fit items-center gap-2 text-xs text-muted">
        <input
          type="checkbox"
          className="accent-brand"
          checked={showDiscarded}
          onChange={(event) => onShowDiscardedChange(event.target.checked)}
        />
        Mostrar descartadas
      </label>
    </div>
  );
}

export default LeadFilters;
