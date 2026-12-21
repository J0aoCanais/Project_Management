import Button from "../ui/Button";
import Notice from "../ui/Notice";

interface Props {
  dirty: boolean;
  saving: boolean;
  saved: boolean;
  /** Já se tentou guardar e há campos com erro. */
  invalid: boolean;
  onSave: () => void;
  /** Mensagem quando o servidor recusa; sem ela, não aparece aviso. */
  failure?: string;
  saveLabel?: string;
  savedLabel?: string;
}

/** Fundo do formulário financeiro: estado das alterações, "Guardar" e o aviso quando não se conseguiu guardar. */
function FinanceSaveBar({ dirty, saving, saved, invalid, onSave, failure, saveLabel = "Guardar análise", savedLabel = "Análise guardada" }: Props) {
  let status: string | false = dirty ? "Alterações por guardar" : saved && savedLabel;
  if (invalid) status = "Corrija os campos assinalados.";

  return (
    <>
      <div className="mx-3.5 flex flex-col gap-2 border-t border-line py-3.5 min-[721px]:flex-row min-[721px]:items-center min-[721px]:justify-end">
        <div role="status" className={`text-xs ${invalid ? "text-danger" : "text-muted"}`}>
          {status}
        </div>
        <Button variant="primary" disabled={!dirty || saving} onClick={onSave}>
          {saveLabel}
        </Button>
      </div>
      {failure && (
        <div role="alert" className="mx-3.5 mb-3.5">
          <Notice tone="warning">{failure}</Notice>
        </div>
      )}
    </>
  );
}

export default FinanceSaveBar;
