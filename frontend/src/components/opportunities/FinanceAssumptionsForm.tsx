import type { ReactNode } from "react";

import type { NumberRule } from "../../lib/opportunityRules";
import FormField from "../ui/FormField";
import NumberInput from "../ui/NumberInput";
import PanelHeader from "../ui/PanelHeader";

/** Um campo numérico da grelha de pressupostos. */
export interface AssumptionField<K extends string> {
  label: string;
  key: K;
  suffix: string;
  rule: NumberRule;
}

interface Props<K extends string> {
  /** Os campos a mostrar, por esta ordem (as oportunidades e as operações têm campos diferentes). */
  fields: AssumptionField<K>[];
  values: Record<K, number>;
  /** Mensagens de erro por campo; só se mostram as que vierem. */
  errors: Partial<Record<K, string>>;
  onChange: (key: K, value: number) => void;
  title?: string;
  /** Campos que não são números editáveis (datas, valores só de leitura), no fim da grelha. */
  children?: ReactNode;
}

function FinanceAssumptionsForm<K extends string>({ fields, values, errors, onChange, title = "Pressupostos financeiros", children }: Props<K>) {
  return (
    <>
      <PanelHeader title={title} />
      <div className="grid gap-3.5 px-3.5 py-4 min-[721px]:grid-cols-2">
        {fields.map((field) => (
          <FormField key={field.key} label={field.label} error={errors[field.key]}>
            <NumberInput
              min={field.rule.min}
              max={field.rule.max}
              decimals={field.rule.decimals}
              suffix={field.suffix}
              value={values[field.key]}
              invalid={!!errors[field.key]}
              onChange={(value) => onChange(field.key, value)}
            />
          </FormField>
        ))}
        {children}
      </div>
    </>
  );
}

export default FinanceAssumptionsForm;
