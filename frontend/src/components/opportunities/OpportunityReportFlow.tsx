import { useState } from "react";

import type { ExtraCost, FinanceValues, OpportunityDetail } from "../../api/opportunitiesApi";
import { effectivePassiveTax } from "../../lib/taxRules";
import OpportunityReport from "./OpportunityReport";
import ReportAudienceDialog, { type ReportAudience } from "./ReportAudienceDialog";

interface Props {
  detail: OpportunityDetail;
  values: FinanceValues;
  extras: ExtraCost[];
  onClose: () => void;
}

/** "Gerar relatório para investidores": primeiro escolhe-se o investidor (ou a estrutura), depois abre o relatório. */
function OpportunityReportFlow({ detail, values, extras, onClose }: Props) {
  const [audience, setAudience] = useState<ReportAudience | null>(null);
  if (!audience) return <ReportAudienceDialog passiveSummary={`${values.passiveInvestorKind} · imposto ${effectivePassiveTax(values.passiveInvestorKind, values.termMonths, values.passiveInvestorTax)}%`} onClose={onClose} onConfirm={setAudience} />;
  return <OpportunityReport detail={detail} values={values} extras={extras} audience={audience} onClose={onClose} />;
}

export default OpportunityReportFlow;
