import { useState } from "react";
import { useBlocker, useNavigate, useSearchParams } from "react-router-dom";

import type { OpportunityDetail } from "../../api/opportunitiesApi";
import { useFinanceDraft } from "../../hooks/useFinanceDraft";
import { useMoveOpportunityPhase, useSaveFinance } from "../../hooks/useOpportunities";
import { usePhases } from "../../hooks/useSettings";
import { formatStalledDuration, isStalled, OPPORTUNITY_PHASES } from "../../lib/phases";
import DocumentsPanel from "../documents/DocumentsPanel";
import Button from "../ui/Button";
import Notice from "../ui/Notice";
import PhaseStepper from "../ui/PhaseStepper";
import Tabs from "../ui/Tabs";
import FinanceAnalysis from "./FinanceAnalysis";
import OpportunityActivity from "./OpportunityActivity";
import OpportunityDetailNotices from "./OpportunityDetailNotices";
import OpportunityHeader from "./OpportunityHeader";
import OpportunityPhaseHistory from "./OpportunityPhaseHistory";
import OpportunityReportFlow from "./OpportunityReportFlow";
import NewOperationDrawer from "../operations/NewOperationDrawer";
import OpportunitySummary from "./OpportunitySummary";
import PhaseNoteDialog from "./PhaseNoteDialog";
import RejectOpportunityDialog from "./RejectOpportunityDialog";
import UnsavedChangesDialog from "./UnsavedChangesDialog";

interface Props {
  detail: OpportunityDetail;
  backTo: string;
}

const tabs = [
  { value: "resumo", label: "Resumo" },
  { value: "analise-financeira", label: "Análise financeira" },
  { value: "historico-de-fases", label: "Histórico de fases" },
  { value: "documentos", label: "Documentos" },
] as const;

type TabValue = (typeof tabs)[number]["value"];

const phaseNames = OPPORTUNITY_PHASES.map((phase) => phase.name);

function OpportunityDetailContent({ detail, backTo }: Props) {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = tabs.find((item) => item.value === params.get("tab"))?.value ?? "resumo";
  /** Ação que não muda de página (avançar fase, gerar relatório) à espera de confirmação para descartar a análise. */
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);
  const [rejecting, setRejecting] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [converting, setConverting] = useState(false);
  /** "Avançar fase" abre primeiro o Dialog da nota. */
  const [advancing, setAdvancing] = useState(false);

  const draft = useFinanceDraft({ values: detail.finance, extras: detail.extraCosts });
  const move = useMoveOpportunityPhase();
  const saveFinance = useSaveFinance();
  const closed = Boolean(detail.rejection || detail.operationId);
  const phasesQuery = usePhases();
  const phases = OPPORTUNITY_PHASES.map((phase, index) => ({
    ...phase,
    maxDaysStalled: phasesQuery.data?.find((setting) => setting.position === index + 1)?.maxDaysStalled ?? phase.maxDaysStalled,
  }));
  const currentPhase = phases[detail.phaseIndex];

  // Qualquer navegação com a análise por guardar pergunta antes: separadores, "Ver imóvel", "Voltar" e o "atrás" do browser.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      draft.dirty && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search),
  );
  const goToTab = (value: TabValue) => setParams({ tab: value }, { replace: true });
  /** Para as ações que não navegam: com alterações por guardar, pergunta primeiro. */
  const guard = (action: () => void) => () => (draft.dirty ? setPendingAction(() => action) : action());
  const stay = () => {
    if (blocker.state === "blocked") blocker.reset();
    setPendingAction(null);
  };
  const leave = () => {
    draft.discard();
    if (blocker.state === "blocked") blocker.proceed();
    pendingAction?.();
    setPendingAction(null);
  };
  const openReport = guard(() => setReportOpen(true));

  const handleSave = () => {
    const sent = draft.current;
    saveFinance.mutate({ id: detail.id, finance: sent.values, extraCosts: sent.extras }, { onSuccess: () => draft.markSaved(sent) });
  };

  const handleConvert = () => setConverting(true);

  return (
    <>
      <OpportunityHeader
        detail={detail}
        backTo={backTo}
        busy={move.isPending}
        onReport={openReport}
        onReject={() => setRejecting(true)}
        onAdvance={guard(() => setAdvancing(true))}
        onConvert={handleConvert}
      />
      <Button icon="file" className="mb-2.5 w-full min-[721px]:hidden" onClick={openReport}>
        Gerar relatório para investidores
      </Button>
      {currentPhase && isStalled(currentPhase, detail.daysInPhase) && (
        <div className="mb-3">
          <Notice tone="warning">
            Parada há {formatStalledDuration(detail.daysInPhase)} na fase {currentPhase.name}.
            {" "}O limite desta fase é {currentPhase.maxDaysStalled} {currentPhase.maxDaysStalled === 1 ? "dia" : "dias"}.
          </Notice>
        </div>
      )}
      <OpportunityDetailNotices rejection={detail.rejection} moveFailed={move.isError} />
      <PhaseStepper steps={phaseNames} current={detail.phaseIndex} startAt={1} />
      <Tabs label="Secções da oportunidade" tabs={[...tabs]} value={tab} onChange={goToTab} />

      <div role="tabpanel">
        {tab === "resumo" && (
          <div className="grid items-start gap-3.5 min-[721px]:grid-cols-[1.3fr_.7fr]">
            <OpportunitySummary detail={detail} editable={!closed} />
            <OpportunityActivity activity={detail.activity} />
          </div>
        )}
        {tab === "analise-financeira" && (
          <FinanceAnalysis
            values={draft.current.values}
            extras={draft.current.extras}
            onValuesChange={draft.setValues}
            onExtrasChange={draft.setExtras}
            dirty={draft.dirty}
            saving={saveFinance.isPending}
            saved={saveFinance.isSuccess}
            saveFailed={saveFinance.isError}
            onSave={handleSave}
          />
        )}
        {tab === "historico-de-fases" && <OpportunityPhaseHistory detail={detail} editable={!closed} />}
        {tab === "documentos" && (
          <DocumentsPanel
            owner={{ kind: "opportunity", id: detail.id }}
            title="Documentos da oportunidade"
            notice={`Pode carregar documentos em qualquer fase, incluindo o due diligence (certidões, cadernetas, orçamentos de obra…). Ficam associados a esta oportunidade (imóvel ${detail.property.code}) e aparecem no menu Documentos.`}
          />
        )}
      </div>

      {rejecting && <RejectOpportunityDialog opportunityId={detail.id} onClose={() => setRejecting(false)} />}
      {(blocker.state === "blocked" || pendingAction) && <UnsavedChangesDialog onStay={stay} onLeave={leave} />}
      {advancing && detail.phaseIndex < phaseNames.length - 1 && (
        <PhaseNoteDialog
          title="Avançar fase"
          description={`${phaseNames[detail.phaseIndex]} → ${phaseNames[detail.phaseIndex + 1]}`}
          confirmLabel="Avançar fase"
          onClose={() => setAdvancing(false)}
          onConfirm={(note) => {
            move.mutate({ id: detail.id, phaseIndex: detail.phaseIndex + 1, note });
            setAdvancing(false);
          }}
        />
      )}
      {reportOpen && <OpportunityReportFlow detail={detail} values={draft.current.values} extras={draft.current.extras} onClose={() => setReportOpen(false)} />}
      {converting && <NewOperationDrawer initialOpportunityId={detail.id} onClose={() => setConverting(false)} onCreated={(id) => { setConverting(false); navigate(`/operacoes/${id}`); }} />}
    </>
  );
}

export default OpportunityDetailContent;
