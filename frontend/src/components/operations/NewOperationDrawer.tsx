import { useEffect, useState, type FormEvent } from "react";

import { ApiError } from "../../api/client";
import { getOperationPrefill, type NewOperation } from "../../api/operationsApi";
import { useCreateOperation, useOperationOptions } from "../../hooks/useOperations";
import { operationErrors, OPERATION_MONEY_LIMIT, OPERATION_TEXT_LIMITS } from "../../lib/operationRules";
import Button from "../ui/Button";
import Drawer from "../ui/Drawer";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import NumberInput from "../ui/NumberInput";
import Select from "../ui/Select";
import { inputClasses } from "../ui/inputClasses";
import OpportunityContactField from "../opportunities/OpportunityContactField";

interface Props {
  onClose: () => void;
  onCreated: (id: number) => void;
  initialOpportunityId?: number;
}

const FORM_ID = "nova-operacao";

function NewOperationDrawer({ onClose, onCreated, initialOpportunityId }: Props) {
  const { data: options, isError: optionsFailed } = useOperationOptions();
  const create = useCreateOperation();
  const [opportunityId, setOpportunityId] = useState(initialOpportunityId ? String(initialOpportunityId) : "");
  const [buyerContactId, setBuyerContactId] = useState("");
  const [code, setCode] = useState("");
  const [realPurchasePrice, setRealPurchasePrice] = useState(0);
  const [expectedPrice, setExpectedPrice] = useState(0);
  const [showErrors, setShowErrors] = useState(false);

  const selectedId = Number(opportunityId);
  const input: NewOperation = { opportunityId: selectedId, buyerContactId: Number(buyerContactId), realPurchasePrice, expectedPrice, code: code || undefined };
  const errors = operationErrors(input);

  useEffect(() => {
    if (!selectedId) return;
    void getOperationPrefill(selectedId).then((prefill) => {
      setCode(prefill.code);
      setRealPurchasePrice(Number(prefill.real_purchase_price ?? 0));
      setExpectedPrice(Number(prefill.advertised_price ?? 0));
    }).catch(() => undefined);
  }, [selectedId]);

  const handleOpportunityChange = (value: string) => setOpportunityId(value);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setShowErrors(true);
    if (Object.values(errors).some(Boolean)) return;
    create.mutate(input, { onSuccess: (operation) => onCreated(operation.id) });
  };

  const conflict = create.error instanceof ApiError && create.error.status === 409;
  return (
    <Drawer
      title="Nova operação"
      subtitle="A partir de uma oportunidade aprovada"
      onClose={onClose}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form={FORM_ID} disabled={create.isPending || !options?.approvedOpportunities.length}>Criar operação</Button></>}
    >
      <form id={FORM_ID} noValidate onSubmit={submit} className="grid gap-3 rounded-panel border border-line bg-white p-3.5">
        {optionsFailed && <Notice tone="warning">Não foi possível carregar as oportunidades aprovadas.</Notice>}
        {conflict && <Notice tone="warning">Esta oportunidade já tem uma operação.</Notice>}
        {create.isError && !conflict && <Notice tone="warning">Não foi possível criar a operação.</Notice>}
        <FormField label="Oportunidade de origem" error={showErrors ? errors.opportunityId : undefined}>
          <Select value={opportunityId} onChange={handleOpportunityChange} options={options?.approvedOpportunities.map((opportunity) => ({ value: String(opportunity.id), label: opportunity.title })) ?? []} placeholder="Selecionar oportunidade…" />
        </FormField>
        <FormField label="Código">
          <input className={inputClasses} value={code} maxLength={OPERATION_TEXT_LIMITS.code} onChange={(event) => setCode(event.target.value)} />
        </FormField>
        <OpportunityContactField value={buyerContactId} onChange={setBuyerContactId} required />
        {showErrors && (!buyerContactId || Number(buyerContactId) <= 0) && <p role="alert" className="m-0 text-[11px] text-danger">Indique o contacto comprador.</p>}
        <FormField label="Preço de compra real" error={showErrors ? errors.realPurchasePrice : undefined}>
          <NumberInput min={OPERATION_MONEY_LIMIT.min} max={OPERATION_MONEY_LIMIT.max} decimals={OPERATION_MONEY_LIMIT.decimals} suffix="€" value={realPurchasePrice} onChange={setRealPurchasePrice} invalid={showErrors && !!errors.realPurchasePrice} />
        </FormField>
        <FormField label="Preço previsto" error={showErrors ? errors.expectedPrice : undefined}>
          <NumberInput min={OPERATION_MONEY_LIMIT.min} max={OPERATION_MONEY_LIMIT.max} decimals={OPERATION_MONEY_LIMIT.decimals} suffix="€" value={expectedPrice} onChange={setExpectedPrice} invalid={showErrors && !!errors.expectedPrice} />
        </FormField>
      </form>
    </Drawer>
  );
}

export default NewOperationDrawer;
