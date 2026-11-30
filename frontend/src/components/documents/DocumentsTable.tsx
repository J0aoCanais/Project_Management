import { useRef, useState } from "react";
import { Link } from "react-router-dom";

import type { DocumentRecord } from "../../api/documentsApi";
import { OWNER_KIND_LABELS, expiryStatus } from "../../lib/documentRules";
import { formatFileSize, formatIsoDate, todayIso } from "../../lib/format";
import { entityPath } from "../../lib/links";
import Icon from "../ui/Icon";
import Table, { type TableColumn } from "../ui/Table";
import DocumentPreviewDialog from "./DocumentPreviewDialog";

interface Props {
  documents: DocumentRecord[];
  /** Mostra a coluna "Associado a" (na biblioteca; no separador de um registo não é precisa). */
  showOwner?: boolean;
  onDelete: (document: DocumentRecord) => void;
}

const expiryClasses = { "Sem validade": "", Válido: "", "A expirar": "font-semibold text-warning", Expirado: "font-semibold text-danger" };

function Validity({ document }: { document: DocumentRecord }) {
  const status = expiryStatus(document.expiryDate, todayIso());
  if (!document.expiryDate) return <>—</>;
  return (
    <span className={expiryClasses[status]}>
      <span className="whitespace-nowrap">{formatIsoDate(document.expiryDate)}</span>
      {(status === "A expirar" || status === "Expirado") && <span className="block text-[11px]">{status}</span>}
    </span>
  );
}

function DocumentsTable({ documents, showOwner = false, onDelete }: Props) {
  const [previewing, setPreviewing] = useState<DocumentRecord | null>(null);
  // O foco volta ao botão que abriu a pré-visualização.
  const opener = useRef<HTMLButtonElement | null>(null);
  const closePreview = () => {
    setPreviewing(null);
    opener.current?.focus();
  };
  const columns: TableColumn<DocumentRecord>[] = [
    { key: "name", header: "Nome", wrap: true, render: (document) => <span className="block min-w-[140px]">{document.name}</span> },
    { key: "type", header: "Tipo", wrap: true, render: (document) => (document.photoStage ? `${document.type} (${document.photoStage})` : document.type) },
    ...(showOwner
      ? [
          {
            key: "owner",
            header: "Associado a",
            wrap: true,
            render: (document: DocumentRecord) => (
              <Link to={entityPath(document.owner)} className="text-brand hover:underline">
                <span className="text-muted">{OWNER_KIND_LABELS[document.owner.kind]} · </span>
                {document.owner.label}
              </Link>
            ),
          },
        ]
      : []),
    { key: "size", header: "Tamanho", align: "right", render: (document) => formatFileSize(document.sizeBytes) },
    { key: "uploaded", header: "Carregado", render: (document) => formatIsoDate(document.uploadedAt) },
    { key: "validity", header: "Validade", wrap: true, render: (document) => <Validity document={document} /> },
    {
      key: "actions",
      header: "Ações",
      align: "right",
      render: (document) => (
        <span className="inline-flex items-center gap-1">
          <button
            type="button"
            aria-label={`Pré-visualizar ${document.name}`}
            title="Pré-visualizar"
            onClick={(event) => {
              opener.current = event.currentTarget;
              setPreviewing(document);
            }}
            className="grid size-7 place-items-center rounded-control text-brand hover:bg-brand-soft"
          >
            <Icon name="eye" size={15} />
          </button>
          <button
            type="button"
            aria-label={`Eliminar ${document.name}`}
            title="Eliminar"
            onClick={() => onDelete(document)}
            className="grid size-7 place-items-center rounded-control text-danger hover:bg-danger-soft"
          >
            <Icon name="trash" size={15} />
          </button>
        </span>
      ),
    },
  ];
  return (
    <>
      <Table columns={columns} rows={documents} getRowKey={(document) => document.id} />
      {previewing && <DocumentPreviewDialog document={previewing} onClose={closePreview} />}
    </>
  );
}

export default DocumentsTable;
