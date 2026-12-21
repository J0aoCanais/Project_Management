import { useState } from "react";

import type { ExtraCost, FinanceNumberKey, FinanceValues } from "../../api/opportunitiesApi";
import { calcFinance } from "../../lib/finance";
import { extraCostErrors, FINANCE_RULES, financeErrors } from "../../lib/opportunityRules";
import { suggestedPassiveTax } from "../../lib/taxRules";
import Panel from "../ui/Panel";
import CommissionSection from "./CommissionSection";
import ExtraCostsEditor from "./ExtraCostsEditor";
import FinanceAssumptionsForm, { type AssumptionField } from "./FinanceAssumptionsForm";
import FinanceSaveBar from "./FinanceSaveBar";
import OpportunityFinanceResults from "./OpportunityFinanceResults";
import PassiveInvestorFields from "./PassiveInvestorFields";

interface Props {
  values: FinanceValues;
  extras: ExtraCost[];
  onValuesChange: (values: FinanceValues) => void;
  onExtrasChange: (extras: ExtraCost[]) => void;
  dirty: boolean;
  saving: boolean;
  saved: boolean;
  saveFailed: boolean;
  onSave: () => void;
}

const field = (label: string, key: FinanceNumberKey, suffix: string): AssumptionField<FinanceNumberKey> => ({ label, key, suffix, rule: FINANCE_RULES[key] });

const fields = [
  field("Preço de compra", "purchasePrice", "€"),
  field("IMT", "imt", "€"),
  field("Imposto do selo", "stampDuty", "€"),
  field("Escritura e registos", "deedCosts", "€"),
  field("Custo da obra", "workCost", "€"),
  field("Preço de venda previsto", "expectedSalePrice", "€"),
  field("Prazo previsto (meses)", "termMonths", "meses"),
  // O IRC aplica-se a todo o lucro, antes de se dividir entre os investidores.
  field("IRC da oportunidade", "ircPercent", "%"),
  field("Percentagem do investidor ativo", "investorSharePercent", "%"),
];

function FinanceAnalysis({ values, extras, onValuesChange, onExtrasChange, dirty, saving, saved, saveFailed, onSave }: Props) {
  // Os erros só aparecem depois de tentar guardar, para não pintar de vermelho enquanto se escreve.
  const [showErrors, setShowErrors] = useState(false);
  const result = calcFinance(values, extras);
  const valueErrors = financeErrors(values);
  const extrasErrors = extraCostErrors(extras);
  const hasErrors = Object.keys(valueErrors).length > 0 || Object.keys(extrasErrors).length > 0;
  const shownErrors = showErrors ? valueErrors : {};

  const handleSave = () => {
    setShowErrors(true);
    if (!hasErrors) onSave();
  };

  // Mudar o prazo muda o CAEP e, com ele, o imposto sugerido do investidor passivo.
  const changeField = (key: FinanceNumberKey, value: number) =>
    onValuesChange(
      key === "termMonths"
        ? { ...values, termMonths: value, passiveInvestorTax: suggestedPassiveTax(values.passiveInvestorKind, value) }
        : { ...values, [key]: value },
    );

  return (
    <div className="grid items-start gap-3.5 min-[1051px]:grid-cols-[1.3fr_.7fr]">
      <Panel>
        <FinanceAssumptionsForm fields={fields} values={values} errors={shownErrors} onChange={changeField} />
        <PassiveInvestorFields values={values} errors={shownErrors} onChange={onValuesChange} />
        <CommissionSection
          values={values}
          amount={{ commission: result.commission, salePrice: values.expectedSalePrice }}
          errors={shownErrors}
          onChange={onValuesChange}
        />
        <ExtraCostsEditor extras={extras} total={result.other} errors={showErrors ? extrasErrors : {}} onChange={onExtrasChange} />
        <FinanceSaveBar
          dirty={dirty}
          saving={saving}
          saved={saved}
          invalid={showErrors && hasErrors}
          onSave={handleSave}
          failure={saveFailed ? "Não foi possível guardar a análise. As alterações mantêm-se; tente novamente." : undefined}
        />
      </Panel>
      <OpportunityFinanceResults values={values} result={result} />
    </div>
  );
}

export default FinanceAnalysis;
