import type { FinanceValues } from "../../api/opportunitiesApi";
import { FINANCE_RULES } from "../../lib/opportunityRules";
import { INVESTOR_KINDS, passiveTaxLocked, suggestedPassiveTax, type InvestorKind } from "../../lib/taxRules";
import FormField from "../ui/FormField";
import NumberInput from "../ui/NumberInput";
import PanelHeader from "../ui/PanelHeader";
import Select from "../ui/Select";

interface Props {
  values: FinanceValues;
  /** Mensagens de erro por campo; só se mostram as que vierem. */
  errors: Partial<Record<keyof FinanceValues, string>>;
  onChange: (values: FinanceValues) => void;
}

/** Secção "Investidor passivo" da análise financeira das oportunidades (as operações não a têm). */
function PassiveInvestorFields({ values, errors, onChange }: Props) {
  const locked = passiveTaxLocked(values.passiveInvestorKind, values.termMonths);
  const suggested = suggestedPassiveTax(values.passiveInvestorKind, values.termMonths);
  return (
    <>
      <PanelHeader title="Investidor passivo" />
      <div className="grid gap-3.5 px-3.5 py-4 min-[721px]:grid-cols-2">
        <FormField label="Tipo de investidor passivo" error={errors.passiveInvestorKind}>
          <Select
            label="Tipo de investidor passivo"
            value={values.passiveInvestorKind}
            onChange={(kind) =>
              onChange({ ...values, passiveInvestorKind: kind as InvestorKind, passiveInvestorTax: suggestedPassiveTax(kind as InvestorKind, values.termMonths) })
            }
            options={INVESTOR_KINDS}
          />
        </FormField>
        <FormField label="Imposto do investidor passivo" error={errors.passiveInvestorTax}>
          <NumberInput
            min={FINANCE_RULES.passiveInvestorTax.min}
            max={FINANCE_RULES.passiveInvestorTax.max}
            decimals={FINANCE_RULES.passiveInvestorTax.decimals}
            suffix="%"
            value={locked ? 0 : values.passiveInvestorTax}
            disabled={locked}
            invalid={!!errors.passiveInvestorTax}
            onChange={(value) => onChange({ ...values, passiveInvestorTax: value })}
          />
        </FormField>
        <p className="text-[11px] text-muted min-[721px]:col-span-2">
          {locked
            ? `Empresa com prazo de ${values.termMonths} meses (12 ou mais): o imposto é 0%.`
            : `${values.passiveInvestorKind === "Empresa" ? `Empresa com prazo de ${values.termMonths} ${values.termMonths === 1 ? "mês" : "meses"} (menos de 12)` : "Particular (paga sempre)"}: sugerido ${suggested}%; pode ser alterado.`}{" "}
          O imposto aplica-se só à parte do investidor passivo, depois do IRC da oportunidade.
        </p>
      </div>
    </>
  );
}

export default PassiveInvestorFields;
