import { ApiError } from "../../api/client";
import type { Investor } from "../../api/investorsApi";
import { useDeleteInvestor } from "../../hooks/useInvestors";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import Notice from "../ui/Notice";

interface Props {
  investor: Investor;
  onClose: () => void;
  onDeleted: () => void;
}

/** Confirmação de eliminar. O backend apaga também o contacto, por isso a mensagem tem de o dizer. */
function DeleteInvestorDialog({ investor, onClose, onDeleted }: Props) {
  const remove = useDeleteInvestor(investor.id, investor.contactId);
  const missing = remove.error instanceof ApiError && remove.error.status === 404;

  return (
    <Dialog
      title="Eliminar investidor"
      description={
        <>
          <strong className="text-ink">O contacto também é eliminado.</strong> {investor.name} deixa de aparecer nos investidores e nos contactos, e não é possível recuperar na
          aplicação.
        </>
      }
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(undefined, { onSuccess: onDeleted })}>
            Eliminar investidor e contacto
          </Button>
        </>
      }
    >
      {remove.isError && <Notice tone="warning">{missing ? "Este investidor já tinha sido eliminado." : "Não foi possível eliminar o investidor. Tente novamente."}</Notice>}
    </Dialog>
  );
}

export default DeleteInvestorDialog;
