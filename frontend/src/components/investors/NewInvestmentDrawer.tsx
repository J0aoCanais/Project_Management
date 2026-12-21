import { useRef, useState, type FormEvent } from "react";

import type { InvestmentInput, InvestorDetail } from "../../api/investorsApi";
import { useCreateInvestment } from "../../hooks/useInvestors";
import { useOperationChoices } from "../../hooks/useOperations";
import { formatExactMoney, toIsoDate } from "../../lib/format";
import { freeCapital, investmentServerErrors } from "../../lib/investmentPayload";
import { AGREEMENT_DATE_RANGE, investmentErrors } from "../../lib/investorRules";
import { MONEY, PERCENT, WHOLE_PERCENT } from "../../lib/opportunityRules";
import { returnTypeOptions } from "../../temp";
import Button from "../ui/Button";
import Drawer from "../ui/Drawer";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import NumberInput from "../ui/NumberInput";
import Select from "../ui/Select";
import { inputClasses } from "../ui/inputClasses";
import InvestmentNetReturn from "./InvestmentNetReturn";

interface Props {
  investor: InvestorDetail;
  onClose: () => void;
}

const FORM_ID = "novo-investimento";

function NewInvestmentDrawer({ investor, onClose }: Props) {
  const { profile } = investor;
  const create = useCreateInvestment(investor.id);
  const operations = useOperationChoices();
  const [values, setValues] = useState<InvestmentInput>(() => ({
    operationId: null,
    committedValue: 0,
    profitSharePercent: 0,
    participationPercent: 0,
    returnType: "",
    returnRate: 0,
    agreementDate: toIsoDate(new Date()),
  }));
  // O `isPending` só muda no render seguinte: sem isto, dois cliques seguidos registavam duas vezes (e davam 409).
  const submitting = useRef(false);
  const [showErrors, setShowErrors] = useState(false);

  const free = freeCapital(profile.availableCapital, investor.committedCapital);
  const takenOperationIds = investor.investments.flatMap((investment) => investment.operationId ?? []);
  // A escolhida fica na lista mesmo que o servidor diga que ele já participa nela, para se ver o erro.
  const operationOptions = (operations.data ?? [])
    .filter((operation) => operation.id === values.operationId || !takenOperationIds.includes(operation.id))
    .map((operation) => ({ value: String(operation.id), label: operation.zone ? `${operation.code} · ${operation.zone}` : operation.code }));
  const operationPlaceholder = operations.isPending ? "A carregar operações…" : operationOptions.length ? "Selecionar operação…" : "Sem operações disponíveis";

  const errors = investmentErrors(values, { free, takenOperationIds });
  const serverErrors = investmentServerErrors(create.error);
  const set = <K extends keyof InvestmentInput>(key: K, value: InvestmentInput[K]) => {
    if (create.isError) create.reset();
    setValues({ ...values, [key]: value });
  };
  const error = (key: keyof InvestmentInput) => (showErrors ? errors[key] : undefined) ?? serverErrors.fields[key];

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setShowErrors(true);
    if (submitting.current || Object.keys(errors).length) return;
    submitting.current = true;
    create.mutate(values, {
      onSuccess: onClose,
      onSettled: () => {
        submitting.current = false;
      },
    });
  };

  return (
    <Drawer
      title="Novo investimento"
      subtitle={investor.name}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form={FORM_ID} disabled={create.isPending}>
            Registar investimento
          </Button>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={handleSubmit} className="grid gap-3 rounded-panel border border-line bg-white p-3.5">
        {serverErrors.general && <Notice tone="warning">{serverErrors.general}</Notice>}
        {operations.isError && (
          <Notice tone="warning">
            Não foi possível carregar as operações.{" "}
            <button type="button" className="font-bold underline" onClick={() => void operations.refetch()}>
              Tentar novamente
            </button>
          </Notice>
        )}
        <FormField label="Operação" error={error("operationId")}>
          <Select
            value={values.operationId === null ? "" : String(values.operationId)}
            onChange={(value) => set("operationId", value ? Number(value) : null)}
            options={operationOptions}
            placeholder={operationPlaceholder}
            invalid={!!error("operationId")}
            autoFocus
          />
        </FormField>
        <FormField label="Valor comprometido" error={error("committedValue")}>
          <NumberInput min={MONEY.min} max={MONEY.max} decimals={MONEY.decimals} suffix="€" value={values.committedValue} onChange={(value) => set("committedValue", value)} invalid={!!error("committedValue")} />
          {free !== null && <span className="mt-1 block text-[11px] text-muted">Capital livre: {formatExactMoney(free)}</span>}
        </FormField>
        <FormField label="Partilha de lucros" error={error("profitSharePercent")}>
          <NumberInput min={WHOLE_PERCENT.min} max={WHOLE_PERCENT.max} decimals={WHOLE_PERCENT.decimals} suffix="%" value={values.profitSharePercent} onChange={(value) => set("profitSharePercent", value)} invalid={!!error("profitSharePercent")} />
        </FormField>
        <FormField label="Participação" error={error("participationPercent")}>
          <NumberInput min={PERCENT.min} max={PERCENT.max} decimals={PERCENT.decimals} suffix="%" value={values.participationPercent} onChange={(value) => set("participationPercent", value)} invalid={!!error("participationPercent")} />
        </FormField>
        <FormField label="Tipo de retorno" error={error("returnType")}>
          <Select value={values.returnType} onChange={(value) => set("returnType", value)} options={returnTypeOptions} placeholder="Selecionar tipo…" />
        </FormField>
        <FormField label="Taxa" error={error("returnRate")}>
          <NumberInput min={PERCENT.min} max={PERCENT.max} decimals={PERCENT.decimals} suffix="%" value={values.returnRate} onChange={(value) => set("returnRate", value)} invalid={!!error("returnRate")} />
        </FormField>
        <FormField label="Data do acordo" error={error("agreementDate")}>
          <input className={inputClasses} type="date" min={AGREEMENT_DATE_RANGE.min} max={AGREEMENT_DATE_RANGE.max} value={values.agreementDate} onChange={(e) => set("agreementDate", e.target.value)} />
        </FormField>
        <InvestmentNetReturn investment={values} profile={profile} />
      </form>
    </Drawer>
  );
}

export default NewInvestmentDrawer;
