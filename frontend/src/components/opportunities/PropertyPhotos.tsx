import { useState } from "react";
import { Link } from "react-router-dom";

import type { DocumentRecord } from "../../api/documentsApi";
import { useDocuments } from "../../hooks/useDocuments";
import { isPhotoType } from "../../lib/documentRules";
import DocumentPreviewDialog from "../documents/DocumentPreviewDialog";
import ErrorState from "../ui/ErrorState";
import Icon from "../ui/Icon";
import LoadingState from "../ui/LoadingState";
import Panel from "../ui/Panel";
import PanelHeader from "../ui/PanelHeader";

interface Props {
  /** Imóvel registado em /imoveis; sem ele não há onde guardar fotografias. */
  propertyId?: number;
}

function EmptyPhotos({ propertyId }: Props) {
  return (
    <div className="grid justify-items-center gap-2 px-5 py-8 text-center text-xs text-muted">
      <Icon name="camera" size={20} />
      <p>Ainda não há fotografias do imóvel.</p>
      {propertyId !== undefined ? (
        <Link to={`/imoveis/${propertyId}?tab=documentos`} className="font-semibold text-brand hover:underline">
          Carregar nos documentos do imóvel
        </Link>
      ) : (
        <Link to="/imoveis" className="font-semibold text-brand hover:underline">
          Registar o imóvel em Imóveis
        </Link>
      )}
    </div>
  );
}

/** Galeria com as fotografias do imóvel (documentos do imóvel do tipo fotografia). Cada miniatura abre em ponto grande. */
function PropertyPhotos({ propertyId }: Props) {
  const documents = useDocuments({ ownerKind: "property", ownerId: propertyId });
  const [preview, setPreview] = useState<DocumentRecord | null>(null);

  const photos = (documents.data ?? []).filter((document) => isPhotoType(document.type));

  let content;
  if (propertyId === undefined) content = <EmptyPhotos />;
  else if (documents.isPending) content = <LoadingState />;
  else if (documents.isError) content = <ErrorState onRetry={() => void documents.refetch()} />;
  else if (!photos.length) content = <EmptyPhotos propertyId={propertyId} />;
  else {
    content = (
      <ul className="m-0 grid list-none grid-cols-2 gap-2 p-3 min-[721px]:grid-cols-3">
        {photos.map((photo) => (
          <li key={photo.id} className="min-w-0">
            <button
              type="button"
              onClick={() => setPreview(photo)}
              aria-label={`Ver ${photo.name} em ponto grande`}
              className="group block w-full overflow-hidden rounded-control border border-line bg-surface text-left focus-visible:outline-2 focus-visible:outline-brand"
            >
              {photo.url ? (
                <img src={photo.url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover transition-opacity group-hover:opacity-90" />
              ) : (
                <span className="grid aspect-[4/3] place-items-center text-muted">
                  <Icon name="camera" size={20} />
                </span>
              )}
              <span className="block truncate px-2 py-1.5 text-[11px] text-muted" title={photo.name}>
                {photo.name}
              </span>
            </button>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <Panel className="overflow-hidden">
      <PanelHeader title="Fotografias do imóvel" />
      {content}
      {preview && <DocumentPreviewDialog document={preview} onClose={() => setPreview(null)} />}
    </Panel>
  );
}

export default PropertyPhotos;
