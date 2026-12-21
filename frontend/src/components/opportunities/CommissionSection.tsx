import { formatMoney, formatPercent } from "../../lib/format";
import { PERCENT } from "../../lib/opportunityRules";
import FormField from "../ui/FormField";
import NumberInput from "../ui/NumberInput";
import FinanceSection from "./FinanceSection";

/** Os campos da comissão, iguais nas oportunidades e nas operações. */
export interface CommissionValues {
  commissionPercent: number;
  commissionVatPercent: number;
}

interface Props<V extends CommissionValues> {
  values: V;
  /** Valor da comissão e preço de venda em que assenta. Sem isto, não se mostra o valor (ex.: nas operações, os números vêm do servidor). */
  amount?: { commission: number; salePrice: number };
  description?: string;
  /** Mensagens de erro por campo; só se mostram as que vierem. */
  errors: Partial<Record<keyof CommissionValues, string>>;
  onChange: (values: V) => void;
}

/** "5" → "5%", "5.5" → "5,50%": sem casas decimais quando não são precisas. */
const rate = (value: number) => formatPercent(value, Number.isInteger(value) ? 0 : 2);

function CommissionSection<V extends CommissionValues>({
  values,
  amount,
  description = "Percentagem sobre o preço de venda previsto, acrescida de IVA. Não entra no investimento total, mas desconta na margem.",
  errors,
  onChange,
}: Props<V>) {
  return (
    <FinanceSection title="Comissão imobiliária" description={description}>
      <div className="mt-3 grid items-end gap-3.5 min-[721px]:grid-cols-3">
        <FormField label="Comissão (%)" error={errors.commissionPercent}>
          <NumberInput
            min={PERCENT.min}
            max={PERCENT.max}
            decimals={PERCENT.decimals}
            invalid={!!errors.commissionPercent}
            suffix="%"
            value={values.commissionPercent}
            onChange={(commissionPercent) => onChange({ ...values, commissionPercent })}
          />
        </FormField>
        <FormField label="IVA sobre a comissão (%)" error={errors.commissionVatPercent}>
          <NumberInput
            min={PERCENT.min}
            max={PERCENT.max}
            decimals={PERCENT.decimals}
            invalid={!!errors.commissionVatPercent}
            suffix="%"
            value={values.commissionVatPercent}
            onChange={(commissionVatPercent) => onChange({ ...values, commissionVatPercent })}
          />
        </FormField>
        {amount && (
          <div className="min-w-0 wrap-anywhere">
            <span className="block text-[11px] text-muted">Valor da comissão</span>
            <strong className="block text-base tabular-nums">{formatMoney(amount.commission)}</strong>
            <small className="block text-[11px] text-muted">
              {rate(values.commissionPercent)} × {formatMoney(amount.salePrice)} + IVA {rate(values.commissionVatPercent)}
            </small>
          </div>
        )}
      </div>
    </FinanceSection>
  );
}

export default CommissionSection;
