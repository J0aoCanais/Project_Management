import type { DocumentRecord } from "../../api/documentsApi";
import { formatFileSize, formatIsoDate } from "../../lib/format";
import Dialog from "../ui/Dialog";

interface Props {
  document: DocumentRecord;
  onClose: () => void;
}

/** Pré-visualização de um documento em ponto grande (imagens). Fecha com Esc, clique fora ou no botão. */
function DocumentPreviewDialog({ document, onClose }: Props) {
  return (
    <Dialog
      wide
      title={document.name}
      description={`${document.type} · ${formatFileSize(document.sizeBytes)} · carregado em ${formatIsoDate(document.uploadedAt)}`}
      onClose={onClose}
    >
      {document.url ? (
        <img src={document.url} alt={document.name} className="mx-auto max-h-[70vh] w-auto max-w-full rounded-control object-contain" />
      ) : (
        <p className="py-8 text-center text-xs text-muted">Não há pré-visualização disponível para este documento.</p>
      )}
    </Dialog>
  );
}

export default DocumentPreviewDialog;
