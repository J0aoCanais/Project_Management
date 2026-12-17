import { useState } from "react";

import type { WorkDetail } from "../../api/worksApi";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";

interface Props {
  work: WorkDetail;
  onEdit: () => void;
  onMarkCompleted: () => void;
  onArchive: () => void;
  isPending?: boolean;
}

type Confirm = "complete" | "archive" | null;

/** Editar, marcar como concluída e arquivar. Uma obra concluída fica fechada: só se pode arquivar. */
function WorkActions({ work, onEdit, onMarkCompleted, onArchive, isPending = false }: Props) {
  const [confirm, setConfirm] = useState<Confirm>(null);
  const isCompleted = work.state === "Concluída";
  const close = () => setConfirm(null);

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button icon="trash" onClick={() => setConfirm("archive")} disabled={isPending}>
        Arquivar obra
      </Button>
      {!isCompleted && (
        <>
          <Button icon="edit" onClick={onEdit} disabled={isPending}>
            Editar
          </Button>
          <Button variant="primary" icon="check" onClick={() => setConfirm("complete")} disabled={isPending}>
            Marcar como concluída
          </Button>
        </>
      )}

      {confirm === "complete" && (
        <Dialog
          title="Marcar a obra como concluída?"
          description={
            <>
              Depois de concluída, <strong>{work.name}</strong> fica fechada: não é possível voltar atrás, editar a obra nem
              alterar o orçamento. As datas reais que faltem ficam preenchidas (o fim real com a data de hoje).
            </>
          }
          onClose={close}
          footer={
            <>
              <Button onClick={close}>Cancelar</Button>
              <Button
                variant="primary"
                icon="check"
                onClick={() => {
                  close();
                  onMarkCompleted();
                }}
              >
                Marcar como concluída
              </Button>
            </>
          }
        />
      )}

      {confirm === "archive" && (
        <Dialog
          title="Arquivar a obra?"
          description={
            <>
              <strong>{work.name}</strong> deixa de aparecer na lista de obras e deixa de se poder abrir.
            </>
          }
          onClose={close}
          footer={
            <>
              <Button onClick={close}>Cancelar</Button>
              <Button
                variant="danger"
                onClick={() => {
                  close();
                  onArchive();
                }}
              >
                Arquivar obra
              </Button>
            </>
          }
        />
      )}
    </div>
  );
}

export default WorkActions;
