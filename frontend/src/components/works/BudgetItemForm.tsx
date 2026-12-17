import { useState, type FormEvent } from "react";

import type { BudgetItem, NewBudgetItem } from "../../api/worksApi";
import { useContractors } from "../../hooks/useContacts";
import {
  BUDGET_CATEGORIES,
  MONEY,
  PROGRESS,
  budgetItemErrors,
  type BudgetItemValues,
  type WorkPeriod,
} from "../../lib/workRules";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import NumberInput from "../ui/NumberInput";
import Select from "../ui/Select";
import BudgetItemDateFields, { type BudgetItemDates } from "./BudgetItemDateFields";

interface Props {
  initialValues?: Partial<BudgetItem>;
  onSubmit: (item: NewBudgetItem) => void;
  serverError?: string | null;
  formId?: string;
  /** Período da obra: as datas do item têm de ficar dentro dele. */
  period?: WorkPeriod;
}

function BudgetItemForm({
  initialValues,
  onSubmit,
  serverError,
  formId = "budget-item-form",
  period,
}: Props) {
  const contractors = useContractors();

  const [categoryName, setCategoryName] = useState(
    initialValues?.categoryName ?? BUDGET_CATEGORIES[0],
  );
  const [contactId, setContactId] = useState(initialValues?.contactId ? String(initialValues.contactId) : "");
  const [budgetedValue, setBudgetedValue] = useState(initialValues?.budgetedValue ?? 0);
  const [contractedValue, setContractedValue] = useState(initialValues?.contractedValue ?? 0);
  const [executedValue, setExecutedValue] = useState(initialValues?.executedValue ?? 0);
  const [invoicedValue, setInvoicedValue] = useState(initialValues?.invoicedValue ?? 0);
  const [paidValue, setPaidValue] = useState(initialValues?.paidValue ?? 0);
  const [progressPercent, setProgressPercent] = useState(initialValues?.progressPercent ?? 0);
  // Uma categoria concluída é a que tem 100%: reabre-se baixando a %.
  const completed = Boolean(initialValues?.completed);
  const [dates, setDates] = useState<BudgetItemDates>({
    plannedStartDate: initialValues?.plannedStartDate ?? "",
    plannedEndDate: initialValues?.plannedEndDate ?? "",
    realStartDate: initialValues?.realStartDate ?? "",
    realEndDate: initialValues?.realEndDate ?? "",
  });
  const [showErrors, setShowErrors] = useState(false);

  const values: BudgetItemValues = {
    categoryName,
    contactId: Number(contactId) || null,
    budgetedValue,
    contractedValue,
    executedValue,
    invoicedValue,
    paidValue,
    progressPercent,
    ...dates,
  };

  const errors = budgetItemErrors(values, period);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setShowErrors(true);

    if (Object.keys(errors).length > 0) return;

    onSubmit({
      id: initialValues?.id,
      categoryName: values.categoryName,
      contactId: values.contactId ?? null,
      budgetedValue: values.budgetedValue,
      contractedValue: values.contractedValue,
      executedValue: values.executedValue,
      invoicedValue: values.invoicedValue,
      paidValue: values.paidValue,
      progressPercent: values.progressPercent ?? 0,
      plannedStartDate: dates.plannedStartDate || undefined,
      plannedEndDate: dates.plannedEndDate || undefined,
      realStartDate: dates.realStartDate || undefined,
      realEndDate: dates.realEndDate || undefined,
    });
  };

  // Contactos do tipo Empreiteiro. O atual fica na lista mesmo que já não tenha esse tipo.
  const contractorOptions = (contractors.data ?? []).map((contact) => ({ value: String(contact.id), label: contact.name }));
  if (initialValues?.contactId && !contractorOptions.some((option) => option.value === String(initialValues.contactId))) {
    contractorOptions.unshift({ value: String(initialValues.contactId), label: initialValues.contractorName || "Empreiteiro atual" });
  }
  const noContractors = contractors.isSuccess && contractorOptions.length === 0;

  return (
    <form id={formId} noValidate onSubmit={handleSubmit} className="grid gap-3 rounded-panel border border-line bg-white p-3.5">
      {serverError && <Notice tone="warning">{serverError}</Notice>}

      <FormField label="Categoria" error={showErrors ? errors.categoryName : undefined}>
        <Select
          label="Categoria"
          value={categoryName}
          onChange={setCategoryName}
          options={BUDGET_CATEGORIES}
        />
      </FormField>

      <FormField label="Empreiteiro (contacto)" error={showErrors ? errors.contactId : undefined}>
        <Select
          label="Empreiteiro"
          value={contactId}
          onChange={setContactId}
          options={contractorOptions}
          placeholder={contractors.isPending ? "A carregar empreiteiros…" : "Selecionar empreiteiro…"}
          invalid={showErrors && !!errors.contactId}
          searchable
        />
      </FormField>
      {noContractors && <Notice>Ainda não há contactos do tipo Empreiteiro. Crie-os em Contactos.</Notice>}
      {contractors.isError && <Notice tone="warning">Não foi possível carregar os empreiteiros.</Notice>}

      <div className="grid grid-cols-1 gap-2.5 min-[721px]:grid-cols-2">
        <FormField label="Valor previsto" error={showErrors ? errors.budgetedValue : undefined}>
          <NumberInput
            value={budgetedValue}
            onChange={setBudgetedValue}
            suffix="€"
            min={MONEY.min}
            max={MONEY.max}
            decimals={MONEY.decimals}
            invalid={showErrors && !!errors.budgetedValue}
          />
        </FormField>

        <FormField label="Valor contratado" error={showErrors ? errors.contractedValue : undefined}>
          <NumberInput
            value={contractedValue}
            onChange={setContractedValue}
            suffix="€"
            min={MONEY.min}
            max={MONEY.max}
            decimals={MONEY.decimals}
            invalid={showErrors && !!errors.contractedValue}
          />
        </FormField>
      </div>

      <div className="grid grid-cols-1 gap-2.5 min-[721px]:grid-cols-3">
        <FormField label="Valor executado" error={showErrors ? errors.executedValue : undefined}>
          <NumberInput
            value={executedValue}
            onChange={setExecutedValue}
            suffix="€"
            min={MONEY.min}
            max={MONEY.max}
            decimals={MONEY.decimals}
            invalid={showErrors && !!errors.executedValue}
          />
        </FormField>

        <FormField label="Valor faturado" error={showErrors ? errors.invoicedValue : undefined}>
          <NumberInput
            value={invoicedValue}
            onChange={setInvoicedValue}
            suffix="€"
            min={MONEY.min}
            max={MONEY.max}
            decimals={MONEY.decimals}
            invalid={showErrors && !!errors.invoicedValue}
          />
        </FormField>

        <FormField label="Valor pago" error={showErrors ? errors.paidValue : undefined}>
          <NumberInput
            value={paidValue}
            onChange={setPaidValue}
            suffix="€"
            min={MONEY.min}
            max={MONEY.max}
            decimals={MONEY.decimals}
            invalid={showErrors && !!errors.paidValue}
          />
        </FormField>
      </div>

      <FormField
        label={completed ? "% concluída (indique uma % menor para reabrir)" : "% concluída"}
        error={showErrors ? errors.progressPercent : undefined}
        className="min-[721px]:max-w-[50%]"
      >
        <NumberInput
          value={progressPercent}
          onChange={setProgressPercent}
          suffix="%"
          min={PROGRESS.min}
          max={PROGRESS.max}
          decimals={PROGRESS.decimals}
          invalid={showErrors && !!errors.progressPercent}
        />
      </FormField>

      <BudgetItemDateFields
        values={dates}
        onChange={(key, value) => setDates((current) => ({ ...current, [key]: value }))}
        errors={showErrors ? errors : {}}
        min={period?.from}
        max={period?.to}
      />
    </form>
  );
}

export default BudgetItemForm;
