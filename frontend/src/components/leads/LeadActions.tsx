import { useState } from "react";

import type { LeadStatus } from "../../api/leadsApi";
import { leadStatusChangeOptions } from "../../temp";
import Button from "../ui/Button";
import Select from "../ui/Select";
import DiscardLeadDialog from "./DiscardLeadDialog";

interface Props {
  leadId: number;
  status: LeadStatus;
  busy: boolean;
  onEdit: () => void;
  onStatusChange: (status: LeadStatus) => void;
  onConvert: () => void;
}

function LeadActions({ leadId, status, busy, onEdit, onStatusChange, onConvert }: Props) {
  const [discarding, setDiscarding] = useState(false);
  // Uma lead convertida ou descartada já não pode voltar a ser convertida nem descartada.
  const closed = status === "Convertida" || status === "Descartada";

  return (
    <>
      <Button disabled={busy || status === "Convertida"} onClick={onEdit}>
        Editar
      </Button>
      <Select label="Estado da lead" className="w-auto" value={status} onChange={(value) => onStatusChange(value as LeadStatus)} options={closed ? [status] : leadStatusChangeOptions} />
      <Button variant="danger" disabled={busy || closed} onClick={() => setDiscarding(true)}>
        Descartar
      </Button>
      <Button variant="primary" disabled={busy || closed} onClick={onConvert}>
        Converter em oportunidade
      </Button>
      {discarding && <DiscardLeadDialog leadId={leadId} onClose={() => setDiscarding(false)} />}
    </>
  );
}

export default LeadActions;
