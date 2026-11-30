import FormField from "../ui/FormField";
import { inputClasses } from "../ui/inputClasses";

export interface BudgetItemDates {
  plannedStartDate: string;
  plannedEndDate: string;
  realStartDate: string;
  realEndDate: string;
}

interface Props {
  values: BudgetItemDates;
  onChange: (key: keyof BudgetItemDates, value: string) => void;
  errors: Partial<Record<keyof BudgetItemDates, string>>;
  /** Limites do `<input type="date">`: o período da obra. */
  min?: string;
  max?: string;
}

const fields: { key: keyof BudgetItemDates; label: string }[] = [
  { key: "plannedStartDate", label: "Início previsto" },
  { key: "plannedEndDate", label: "Fim previsto" },
  { key: "realStartDate", label: "Início real" },
  { key: "realEndDate", label: "Fim real" },
];

/** Datas opcionais de um item de orçamento, usadas no Gantt do separador Planeamento. */
function BudgetItemDateFields({ values, onChange, errors, min, max }: Props) {
  return (
    <fieldset className="m-0 grid min-w-0 grid-cols-1 gap-2.5 border-0 p-0 min-[721px]:grid-cols-2">
      <legend className="mb-1 text-[11px] font-semibold text-ink">Planeamento (opcional)</legend>
      {fields.map((field) => (
        <FormField key={field.key} label={field.label} error={errors[field.key]}>
          <input
            type="date"
            min={min}
            max={max}
            aria-invalid={Boolean(errors[field.key]) || undefined}
            className={`${inputClasses} ${errors[field.key] ? "border-danger" : ""}`}
            value={values[field.key]}
            onChange={(e) => onChange(field.key, e.target.value)}
          />
        </FormField>
      ))}
    </fieldset>
  );
}

export default BudgetItemDateFields;
