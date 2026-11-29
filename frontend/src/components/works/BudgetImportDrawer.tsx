import { useEffect, useState } from "react";

import type { BudgetImportMode, WorkDetail } from "../../api/worksApi";
import { useImportBudgetItems, useWorkOptions } from "../../hooks/useWorks";
import { BudgetFileError, downloadBudgetTemplate, preloadExcel, readBudgetFile } from "../../lib/budgetExcel";
import { BUDGET_IMPORT_LIMITS, parseBudgetRows, type ParsedBudgetRow } from "../../lib/budgetImport";
import { todayIso } from "../../lib/format";
import { workPeriod } from "../../lib/workRules";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import Drawer from "../ui/Drawer";
import FileUploadButton from "../ui/FileUploadButton";
import ImportStep from "../ui/ImportStep";
import Notice from "../ui/Notice";
import SegmentedChoice from "../ui/SegmentedChoice";
import BudgetImportPreview from "./BudgetImportPreview";

interface Props {
  work: WorkDetail;
  onClose: () => void;
}

const modeOptions: { value: BudgetImportMode; label: string }[] = [
  { value: "append", label: "Acrescentar" },
  { value: "replace", label: "Substituir" },
];

/** Importar o orçamento a partir do template Excel: ler, rever os erros por linha e gravar. */
function BudgetImportDrawer({ work, onClose }: Props) {
  const { data: options } = useWorkOptions();
  const importMutation = useImportBudgetItems(work.id);
  const [fileName, setFileName] = useState<string | null>(null);
  const [rows, setRows] = useState<ParsedBudgetRow[]>([]);
  const [fileError, setFileError] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);
  const [mode, setMode] = useState<BudgetImportMode>("append");
  const [confirmReplace, setConfirmReplace] = useState(false);

  // A biblioteca de Excel só é carregada quando se abre a importação.
  useEffect(preloadExcel, []);

  const handleFile = async ([file]: File[]) => {
    setFileName(file.name);
    setRows([]);
    setFileError(null);
    importMutation.reset();
    setIsReading(true);
    try {
      const read = await readBudgetFile(file);
      setRows(parseBudgetRows(read, workPeriod(work, todayIso()), options?.contractors ?? []));
      if (!read.length) setFileError("O ficheiro não tem linhas preenchidas.");
    } catch (error) {
      setFileError(error instanceof BudgetFileError ? error.message : "Não foi possível ler o ficheiro.");
    } finally {
      setIsReading(false);
    }
  };

  const hasErrors = rows.some((row) => row.errors.length);
  const canImport = rows.length > 0 && !hasErrors && !isReading;

  const save = () => {
    setConfirmReplace(false);
    importMutation.mutate({ items: rows.map((row) => row.item), mode }, { onSuccess: onClose });
  };

  const footer = (
    <>
      <Button onClick={onClose}>Cancelar</Button>
      <Button
        variant="primary"
        disabled={!canImport || importMutation.isPending}
        onClick={() => (mode === "replace" && work.budgetItems.length ? setConfirmReplace(true) : save())}
      >
        {canImport ? `Importar ${rows.length} ${rows.length === 1 ? "linha" : "linhas"}` : "Importar"}
      </Button>
    </>
  );

  return (
    <Drawer title="Importar orçamento" subtitle={`Template Excel para ${work.name}`} onClose={onClose} footer={footer} closeOnEscape={!confirmReplace}>
      <ol className="m-0 grid list-none gap-1.5 p-0">
        <ImportStep
          number={1}
          title="Descarregar o template"
          description="Uma linha por categoria; a folha Categorias tem os valores válidos."
          action={<Button icon="download" onClick={() => void downloadBudgetTemplate()}>Template</Button>}
        />
        <ImportStep
          number={2}
          title="Carregar o ficheiro preenchido"
          description={fileName ?? `Excel (.xlsx), até 2 MB e ${BUDGET_IMPORT_LIMITS.maxRows} linhas`}
          action={<FileUploadButton label={fileName ? "Outro" : "Escolher"} accept=".xlsx" onFiles={(files) => void handleFile(files)} />}
        />
      </ol>

      {isReading && <Notice>A ler o ficheiro…</Notice>}
      {fileError && <Notice tone="warning">{fileError}</Notice>}
      {importMutation.isError && <Notice tone="warning">{importMutation.error.message}</Notice>}
      {hasErrors && <Notice tone="warning">Corrija as linhas a vermelho no Excel e carregue o ficheiro outra vez.</Notice>}

      {rows.length > 0 && (
        <>
          <SegmentedChoice label="Como importar" options={modeOptions} value={mode} onChange={setMode} />
          <p className="text-[11px] text-muted">
            {mode === "append"
              ? "As linhas são acrescentadas aos itens que a obra já tem."
              : "Os itens atuais da obra são apagados e trocados pelas linhas do ficheiro."}
          </p>
          <BudgetImportPreview rows={rows} />
        </>
      )}

      {confirmReplace && (
        <Dialog
          title="Substituir o orçamento?"
          description={`Os ${work.budgetItems.length} itens atuais de ${work.name} vão ser apagados e trocados por ${rows.length} ${rows.length === 1 ? "linha" : "linhas"} do ficheiro. Não é possível desfazer.`}
          onClose={() => setConfirmReplace(false)}
          footer={
            <>
              <Button onClick={() => setConfirmReplace(false)}>Cancelar</Button>
              <Button variant="danger" onClick={save}>
                Substituir orçamento
              </Button>
            </>
          }
        />
      )}
    </Drawer>
  );
}

export default BudgetImportDrawer;
