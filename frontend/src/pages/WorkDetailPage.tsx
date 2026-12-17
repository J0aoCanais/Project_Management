import { useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";

import { ApiError } from "../api/client";
import { operationLabel } from "../api/worksApi";
import DocumentsPanel from "../components/documents/DocumentsPanel";
import Button from "../components/ui/Button";
import ButtonLink from "../components/ui/ButtonLink";
import Drawer from "../components/ui/Drawer";
import EmptyState from "../components/ui/EmptyState";
import EntityHeader from "../components/ui/EntityHeader";
import ErrorState from "../components/ui/ErrorState";
import LoadingState from "../components/ui/LoadingState";
import Notice from "../components/ui/Notice";
import Pill from "../components/ui/Pill";
import Tabs from "../components/ui/Tabs";
import BudgetTable from "../components/works/BudgetTable";
import PlanningBar from "../components/works/PlanningBar";
import WorkPlanning from "../components/works/WorkPlanning";
import WorkActions from "../components/works/WorkActions";
import WorkForm from "../components/works/WorkForm";
import WorkSummary from "../components/works/WorkSummary";
import { WORK_STATE_TONES } from "../components/works/workStateTones";
import { useArchiveWork, useMarkWorkCompleted, useUpdateWork, useWork } from "../hooks/useWorks";
import type { WorkFormValues } from "../lib/workRules";

const tabs = [
  { value: "resumo", label: "Resumo" },
  { value: "orcamento", label: "Orçamento" },
  { value: "planeamento", label: "Planeamento" },
  { value: "documentos", label: "Documentos" },
] as const;

type TabValue = (typeof tabs)[number]["value"];

const EDIT_FORM_ID = "edit-work-form";

function WorkDetailPage() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();

  const [backTo] = useState(
    () => `/obras${(location.state as { listSearch?: string } | null)?.listSearch ?? ""}`,
  );
  const [isEditing, setIsEditing] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const workId = Number(id);
  const { data: work, isPending, error, refetch } = useWork(workId);
  const updateMutation = useUpdateWork();
  const markCompletedMutation = useMarkWorkCompleted();
  const archiveMutation = useArchiveWork();

  const tab = tabs.find((item) => item.value === params.get("tab"))?.value ?? "resumo";

  const handleTabChange = (value: TabValue) => {
    setParams({ tab: value }, { replace: true });
  };

  if (isPending) return <LoadingState />;
  if (error instanceof ApiError && error.status === 404) {
    return (
      <EmptyState
        message="Esta obra não existe."
        action={<ButtonLink to="/obras">Voltar a obras</ButtonLink>}
      />
    );
  }
  if (!work) return <ErrorState onRetry={() => void refetch()} />;

  const handleEditSubmit = (values: WorkFormValues) => {
    setEditError(null);
    updateMutation.mutate(
      {
        id: work.id,
        // Sem operation_id (não se muda). Os campos vazios vão como "" para o backend os limpar (null).
        input: {
          name: values.name,
          state: values.state,
          plannedStartDate: values.plannedStartDate ?? "",
          plannedEndDate: values.plannedEndDate ?? "",
          realStartDate: values.realStartDate ?? "",
          realEndDate: values.realEndDate ?? "",
          notes: values.notes ?? "",
        },
      },
      {
        onSuccess: () => setIsEditing(false),
        onError: (err) => {
          setEditError(err instanceof Error ? err.message : "Não foi possível atualizar a obra.");
        },
      },
    );
  };

  const handleMarkCompleted = () => {
    archiveMutation.reset();
    markCompletedMutation.mutate(work);
  };

  const handleArchive = () => {
    markCompletedMutation.reset();
    archiveMutation.mutate(work.id, { onSuccess: () => navigate(backTo, { replace: true }) });
  };

  const actionError = markCompletedMutation.error ?? archiveMutation.error;
  const isCompleted = work.state === "Concluída";

  return (
    <>
      <EntityHeader
        title={work.name}
        type="Obra"
        backTo={backTo}
        meta={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Pill tone={WORK_STATE_TONES[work.state]}>{work.state}</Pill>
            <span className="text-muted">·</span>
            <Link to={`/operacoes/${work.operationId}`} className="text-brand hover:underline">
              {operationLabel({ code: work.operationCode, zone: work.operationZone })}
            </Link>
          </div>
        }
        actions={
          <WorkActions
            work={work}
            onEdit={() => setIsEditing(true)}
            onMarkCompleted={handleMarkCompleted}
            onArchive={handleArchive}
            isPending={markCompletedMutation.isPending || archiveMutation.isPending}
          />
        }
      />

      {actionError && (
        <div role="alert" className="mb-3">
          <Notice tone="warning">{actionError.message}</Notice>
        </div>
      )}
      {isCompleted && (
        <div className="mb-3">
          <Notice>Obra concluída: já não pode ser editada nem ter o orçamento alterado.</Notice>
        </div>
      )}

      <div className="mb-3 max-w-[560px]">
        <PlanningBar work={work} />
      </div>

      <Tabs label="Secções da obra" tabs={[...tabs]} value={tab} onChange={handleTabChange} />

      <div role="tabpanel">
        {tab === "resumo" && <WorkSummary work={work} />}
        {tab === "orcamento" && <BudgetTable work={work} />}
        {tab === "planeamento" && <WorkPlanning work={work} />}
        {tab === "documentos" && (
          <DocumentsPanel
            owner={{ kind: "work", id: work.id }}
            title="Documentos da obra"
            notice="Orçamentos, plantas, licenças e fotografias da obra (antes, durante e depois). Aparecem também no menu Documentos."
          />
        )}
      </div>

      {isEditing && (
        <Drawer
          title="Editar obra"
          subtitle={`Atualizar dados de ${work.name}`}
          onClose={() => setIsEditing(false)}
          footer={
            <>
              <Button onClick={() => setIsEditing(false)}>Cancelar</Button>
              <Button
                variant="primary"
                type="submit"
                form={EDIT_FORM_ID}
                disabled={updateMutation.isPending}
              >
                Guardar alterações
              </Button>
            </>
          }
        >
          <WorkForm
            formId={EDIT_FORM_ID}
            operationText={operationLabel({ code: work.operationCode, zone: work.operationZone })}
            initialValues={{
              name: work.name,
              operationId: work.operationId,
              state: work.state,
              plannedStartDate: work.plannedStartDate,
              plannedEndDate: work.plannedEndDate,
              realStartDate: work.realStartDate,
              realEndDate: work.realEndDate,
              notes: work.notes,
            }}
            isEdit
            onSubmit={handleEditSubmit}
            serverError={editError}
          />
        </Drawer>
      )}
    </>
  );
}

export default WorkDetailPage;
