import { useNavigate, useSearchParams } from "react-router-dom";

import PropertiesTable from "../components/properties/PropertiesTable";
import PropertyFilters, { type PropertyFilterKey } from "../components/properties/PropertyFilters";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import LoadingState from "../components/ui/LoadingState";
import Notice from "../components/ui/Notice";
import PageHeading from "../components/ui/PageHeading";
import Pagination from "../components/ui/Pagination";
import Panel from "../components/ui/Panel";
import { useProperties } from "../hooks/useProperties";

/** Imóveis por página, pedidos ao backend (per_page). */
const PAGE_SIZE = 20;
const FILTER_KEYS: PropertyFilterKey[] = ["q", "zona", "tipologia", "tipo", "motivo", "fase"];
/** O backend recusa pesquisas com um só carácter. */
const MIN_SEARCH_LENGTH = 2;

function PropertiesPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const values = Object.fromEntries(FILTER_KEYS.map((key) => [key, params.get(key) ?? ""])) as Record<PropertyFilterKey, string>;
  const page = Math.max(1, Math.floor(Number(params.get("pagina")) || 1));
  const properties = useProperties({
    q: values.q,
    zoneId: values.zona,
    typology: values.tipologia,
    propertyType: values.tipo,
    saleMotive: values.motivo,
    stage: values.fase,
    page,
    perPage: PAGE_SIZE,
  });
  const active = FILTER_KEYS.some((key) => (key === "q" ? values.q.trim().length >= MIN_SEARCH_LENGTH : values[key]));

  // Mudar um filtro volta à primeira página: a página onde se estava pode já não existir.
  const setFilter = (key: PropertyFilterKey, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete("pagina");
        return next;
      },
      { replace: true },
    );
  const clear = () => setParams(new URLSearchParams(), { replace: true });
  const goToPage = (value: number) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value > 1) next.set("pagina", String(value));
      else next.delete("pagina");
      return next;
    });
  // Cada imóvel nasce com uma lead: "Novo imóvel" abre a nova lead, que cria o imóvel.
  const newProperty = () => navigate("/leads", { state: { newLead: true } });

  const content = () => {
    if (properties.isPending) return <LoadingState />;
    if (properties.isError) return <ErrorState onRetry={() => void properties.refetch()} />;
    const { properties: rows, total } = properties.data;
    if (rows.length) {
      return (
        <>
          <PropertiesTable properties={rows} />
          <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={goToPage} />
        </>
      );
    }
    if (active) return <EmptyState message="Nenhum imóvel corresponde aos filtros." action={<Button onClick={clear}>Limpar filtros</Button>} />;
    return <EmptyState message="Ainda não há imóveis. Cada lead nova cria o seu imóvel." action={<Button onClick={newProperty}>Criar uma lead</Button>} />;
  };

  return (
    <div>
      <PageHeading
        title="Imóveis"
        actions={
          <Button variant="primary" icon="plus" onClick={newProperty}>
            Novo imóvel
          </Button>
        }
      />
      <div className="mb-2">
        <Notice>Inclui os imóveis em análise (leads e oportunidades), que ainda não foram comprados. Um imóvel novo é criado com a lead.</Notice>
      </div>
      <PropertyFilters values={values} onChange={setFilter} />
      <Panel className="overflow-hidden">{content()}</Panel>
    </div>
  );
}

export default PropertiesPage;
