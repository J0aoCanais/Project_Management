import { useBlocker } from "react-router-dom";

import { ApiError } from "../../api/client";
import type { OperationFinance } from "../../api/operationsApi";
import { useFinanceDraft } from "../../hooks/useFinanceDraft";
import { useSaveOperationFinance } from "../../hooks/useOperations";
import { operationServerErrors } from "../../lib/operationFinanceRules";
import UnsavedChangesDialog from "../opportunities/UnsavedChangesDialog";
import OperationFinanceForm from "./OperationFinanceForm";
import OperationFinanceResults from "./OperationFinanceResults";

interface Props {
  operationId: number;
  /** O que está guardado no servidor. */
  finance: OperationFinance;
}

const FAILED = "Não foi possível guardar os detalhes financeiros. As alterações mantêm-se; tente novamente.";

/** Aba "Detalhes financeiros": formulário com alterações por guardar e os resultados do backend. */
function OperationFinanceEditor({ operationId, finance }: Props) {
  const saved = { values: finance.values, extras: finance.extras };
  const draft = useFinanceDraft(saved);
  const save = useSaveOperationFinance();

  // Qualquer navegação com alterações por guardar pergunta antes: separadores, "Ver obras", "Voltar" e o "atrás" do browser.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      draft.dirty && (currentLocation.pathname !== nextLocation.pathname || currentLocation.search !== nextLocation.search),
  );

  const rejected = save.error instanceof ApiError && save.error.status === 400 ? operationServerErrors(save.error.fields) : null;
  const failure = save.isError ? (rejected ? rejected.other : FAILED) : undefined;

  /** Depois de um erro do servidor, editar volta a esconder as mensagens dele. */
  const edited = () => {
    if (save.isError) save.reset();
  };

  const handleSave = () => {
    const sent = draft.current;
    save.mutate({ id: operationId, saved, current: sent }, { onSuccess: () => draft.markSaved(sent) });
  };

  return (
    <div className="grid items-start gap-3.5 min-[1051px]:grid-cols-[1.3fr_.7fr]">
      <OperationFinanceForm
        values={draft.current.values}
        extras={draft.current.extras}
        workCosts={finance.financials?.workCosts ?? null}
        onValuesChange={(values) => {
          edited();
          draft.setValues(values);
        }}
        onExtrasChange={(extras) => {
          edited();
          draft.setExtras(extras);
        }}
        dirty={draft.dirty}
        saving={save.isPending}
        saved={save.isSuccess}
        serverErrors={rejected ?? { values: {} }}
        failure={failure}
        onSave={handleSave}
      />
      <OperationFinanceResults finance={finance} stale={draft.dirty} />
      {blocker.state === "blocked" && (
        <UnsavedChangesDialog
          description="Os detalhes financeiros têm alterações que ainda não foram guardadas. Se sair, perde-as."
          onStay={() => blocker.reset()}
          onLeave={() => {
            draft.discard();
            blocker.proceed();
          }}
        />
      )}
    </div>
  );
}

export default OperationFinanceEditor;
