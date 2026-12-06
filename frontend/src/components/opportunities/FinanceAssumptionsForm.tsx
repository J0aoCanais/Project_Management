import type { FinanceNumberKey, FinanceValues } from "../../api/opportunitiesApi";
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

const fields: { label: string; key: FinanceNumberKey; suffix: string }[] = [
  { label: "Preço de compra", key: "purchasePrice", suffix: "€" },
  { label: "IMT", key: "imt", suffix: "€" },
  { label: "Imposto do selo", key: "stampDuty", suffix: "€" },
  { label: "Escritura e registos", key: "deedCosts", suffix: "€" },
  { label: "Custo da obra", key: "workCost", suffix: "€" },
  { label: "Preço de venda previsto", key: "expectedSalePrice", suffix: "€" },
  { label: "Prazo previsto (meses)", key: "termMonths", suffix: "meses" },
  // O IRC aplica-se a todo o lucro, antes de se dividir entre os investidores.
  { label: "IRC da oportunidade", key: "ircPercent", suffix: "%" },
  { label: "Percentagem do investidor ativo", key: "investorSharePercent", suffix: "%" },
];

function FinanceAssumptionsForm({ values, errors, onChange }: Props) {
  const locked = passiveTaxLocked(values.passiveInvestorKind, values.termMonths);
  const suggested = suggestedPassiveTax(values.passiveInvestorKind, values.termMonths);
  return (
    <>
      <PanelHeader title="Pressupostos financeiros" />
      <div className="grid gap-3.5 px-3.5 py-4 min-[721px]:grid-cols-2">
        {fields.map((field) => {
          const rule = FINANCE_RULES[field.key];
          return (
            <FormField key={field.key} label={field.label} error={errors[field.key]}>
              <NumberInput
                min={rule.min}
                max={rule.max}
                decimals={rule.decimals}
                suffix={field.suffix}
                value={values[field.key]}
                invalid={!!errors[field.key]}
                onChange={(value) =>
                  // Mudar o prazo muda o CAEP e, com ele, o imposto sugerido do investidor passivo.
                  onChange(
                    field.key === "termMonths"
                      ? { ...values, termMonths: value, passiveInvestorTax: suggestedPassiveTax(values.passiveInvestorKind, value) }
                      : { ...values, [field.key]: value },
                  )
                }
              />
            </FormField>
          );
        })}
      </div>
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

export default FinanceAssumptionsForm;
