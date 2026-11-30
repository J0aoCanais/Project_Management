import { useState, type FormEvent } from "react";

import { useInvestors } from "../../hooks/useInvestors";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import FormField from "../ui/FormField";
import Select from "../ui/Select";

/** Para quem é o relatório (o investidor passivo). O tipo e o imposto vêm da análise da oportunidade. */
export interface ReportAudience {
  investorName?: string;
}

interface Props {
  /** Resumo do investidor passivo da análise, ex.: "Particular · imposto 28%". */
  passiveSummary: string;
  onConfirm: (audience: ReportAudience) => void;
  onClose: () => void;
}

const FORM_ID = "relatorio-investidor";

/** Antes do relatório: escolher o investidor passivo a quem se dirige (opcional). */
function ReportAudienceDialog({ passiveSummary, onConfirm, onClose }: Props) {
  const investors = useInvestors();
  const [investorId, setInvestorId] = useState("");
  const chosen = investors.data?.find((investor) => String(investor.id) === investorId);
  const options = (investors.data ?? []).map((investor) => ({ value: String(investor.id), label: investor.name }));

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onConfirm({ investorName: chosen?.name });
  };

  return (
    <Dialog
      title="Relatório para investidores"
      description="O relatório mostra as contas na ótica do investidor passivo: o que recebe depende do tipo e do imposto dele."
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" icon="file" type="submit" form={FORM_ID}>
            Gerar relatório
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={handleSubmit} className="grid gap-3">
        <FormField label="Investidor">
          <Select
            searchable
            label="Investidor"
            value={investorId}
            onChange={setInvestorId}
            options={options}
            placeholder={investors.isPending ? "A carregar investidores…" : "Sem nome de investidor"}
          />
        </FormField>
        {investors.isError && <p className="text-[11px] text-muted">Não foi possível carregar os investidores.</p>}
        <p className="text-[11px] text-muted">Investidor passivo da análise: {passiveSummary}. Para mudar, altere-o na análise financeira.</p>
      </form>
    </Dialog>
  );
}

export default ReportAudienceDialog;
