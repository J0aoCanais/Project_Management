import { useState } from "react";

import type { ExtraCost } from "../../api/opportunitiesApi";
import type { OperationFinanceNumberKey, OperationFinanceValues } from "../../api/operationsApi";
import { extraCostErrors } from "../../lib/opportunityRules";
import { MAX_OPERATION_EXTRA_COSTS, OPERATION_FINANCE_RULES, operationFinanceErrors, type OperationFinanceErrors } from "../../lib/operationFinanceRules";
import CommissionSection from "../opportunities/CommissionSection";
import ExtraCostsEditor from "../opportunities/ExtraCostsEditor";
import FinanceAssumptionsForm, { type AssumptionField } from "../opportunities/FinanceAssumptionsForm";
import FinanceSaveBar from "../opportunities/FinanceSaveBar";
import FormField from "../ui/FormField";
import { inputClasses } from "../ui/inputClasses";
import Panel from "../ui/Panel";
import OperationWorkCost from "./OperationWorkCost";

interface Props {
  values: OperationFinanceValues;
  extras: ExtraCost[];
  /** Custo das obras calculado pelo backend (`null` sem resultados). */
  workCosts: number | null;
  onValuesChange: (values: OperationFinanceValues) => void;
  onExtrasChange: (extras: ExtraCost[]) => void;
  dirty: boolean;
  saving: boolean;
  saved: boolean;
  /** Erros de um 400 do servidor, já em português. */
  serverErrors: { values: OperationFinanceErrors; extras?: string };
  /** Aviso quando não foi possível guardar. */
  failure?: string;
  onSave: () => void;
}

const field = (label: string, key: OperationFinanceNumberKey, suffix: string): AssumptionField<OperationFinanceNumberKey> => ({
  label,
  key,
  suffix,
  rule: OPERATION_FINANCE_RULES[key],
});

const fields = [
  field("Preço de compra real", "realPurchasePrice", "€"),
  field("Preço anunciado", "advertisedPrice", "€"),
  field("Preço final de venda", "finalSalePrice", "€"),
  field("IMT", "imt", "€"),
  field("Imposto do selo", "stampTax", "€"),
  field("Escritura e registos", "registryCosts", "€"),
  field("IRC (%)", "ircPercent", "%"),
];

/** Formulário da aba "Detalhes financeiros" da operação. Sem perfis de investidores nem prazo; o custo da obra é só de leitura. */
function OperationFinanceForm({ values, extras, workCosts, onValuesChange, onExtrasChange, dirty, saving, saved, serverErrors, failure, onSave }: Props) {
  // Os erros só aparecem depois de tentar guardar, para não pintar de vermelho enquanto se escreve.
  const [showErrors, setShowErrors] = useState(false);
  const valueErrors = operationFinanceErrors(values);
  const extrasErrors = extraCostErrors(extras);
  const hasErrors = Object.keys(valueErrors).length > 0 || Object.keys(extrasErrors).length > 0;
  const errors: OperationFinanceErrors = { ...serverErrors.values, ...(showErrors ? valueErrors : {}) };

  const handleSave = () => {
    setShowErrors(true);
    if (!hasErrors) onSave();
  };

  return (
    <Panel>
      <FinanceAssumptionsForm
        title="Detalhes financeiros"
        fields={fields}
        values={values}
        errors={errors}
        onChange={(key, value) => onValuesChange({ ...values, [key]: value })}
      >
        <FormField label="Data da escritura de venda" error={errors.saleDeedDate}>
          <input
            type="date"
            className={`${inputClasses} h-[38px] ${errors.saleDeedDate ? "border-danger" : ""}`}
            value={values.saleDeedDate}
            onChange={(e) => onValuesChange({ ...values, saleDeedDate: e.target.value })}
          />
        </FormField>
        <OperationWorkCost value={workCosts} />
        <p className="text-[11px] text-muted min-[721px]:col-span-2">
          Deixe um valor vazio para o limpar. Com preço final de venda, a margem conta com ele em vez do preço anunciado.
        </p>
      </FinanceAssumptionsForm>
      <CommissionSection
        values={values}
        description="Percentagem sobre o preço de venda (o final, se existir; senão o anunciado), acrescida de IVA. Não entra no investimento total, mas desconta na margem."
        errors={errors}
        onChange={onValuesChange}
      />
      <ExtraCostsEditor
        extras={extras}
        total={extras.reduce((total, extra) => total + extra.value, 0)}
        errors={showErrors ? extrasErrors : {}}
        onChange={onExtrasChange}
        maxItems={MAX_OPERATION_EXTRA_COSTS}
      />
      {serverErrors.extras && <p className="mx-3.5 mb-3 text-[11px] text-danger">{serverErrors.extras}</p>}
      <FinanceSaveBar
        dirty={dirty}
        saving={saving}
        saved={saved}
        invalid={showErrors && hasErrors}
        onSave={handleSave}
        failure={failure}
        saveLabel="Guardar detalhes"
        savedLabel="Detalhes guardados"
      />
    </Panel>
  );
}

export default OperationFinanceForm;
