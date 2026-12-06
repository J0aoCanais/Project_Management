import { documentFileUrl, previewKind, type DocumentRecord } from "../../api/documentsApi";
import { formatFileSize } from "../../lib/format";
import Dialog from "../ui/Dialog";

interface Props {
  document: DocumentRecord;
  onClose: () => void;
}

/** Pré-visualização de um documento: PDF num iframe, imagens ajustadas ao tamanho, outros tipos só para descarregar. */
function DocumentPreviewDialog({ document, onClose }: Props) {
  // Fotografias de exemplo trazem `url`; os ficheiros carregados nesta sessão têm um endereço local.
  const url = document.url ?? documentFileUrl(document.id);
  const kind = document.url && !document.fileType ? "image" : previewKind(document.fileType);
  const download = url && (
    <a href={url} download={document.name} className="inline-flex h-[34px] items-center rounded-control border border-line bg-white px-3 text-xs font-semibold hover:bg-surface">
      Descarregar
    </a>
  );

  return (
    <Dialog title={document.name} description={`${document.type} · ${document.fileType || "Ficheiro"} · ${formatFileSize(document.sizeBytes)}`} wide onClose={onClose} footer={download || undefined}>
      {!url ? (
        <p className="py-10 text-center text-xs text-muted">
          Pré-visualização indisponível: o ficheiro ainda não está guardado no servidor (só os carregados nesta sessão podem ser abertos).
        </p>
      ) : kind === "pdf" ? (
        <iframe src={url} title={`Pré-visualização de ${document.name}`} className="h-[70vh] w-full rounded-control border border-line" />
      ) : kind === "image" ? (
        <img src={url} alt={document.name} className="mx-auto max-h-[70vh] max-w-full object-contain" />
      ) : (
        <p className="py-10 text-center text-xs text-muted">Pré-visualização indisponível para este tipo de ficheiro. Use "Descarregar".</p>
      )}
    </Dialog>
  );
}

export default DocumentPreviewDialog;
