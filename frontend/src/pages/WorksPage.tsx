import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import { MIN_WORK_SEARCH_LENGTH, operationLabel } from "../api/worksApi";
import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import LoadingState from "../components/ui/LoadingState";
import PageHeading from "../components/ui/PageHeading";
import Pagination from "../components/ui/Pagination";
import Panel from "../components/ui/Panel";
import SegmentedChoice from "../components/ui/SegmentedChoice";
import NewWorkDrawer from "../components/works/NewWorkDrawer";
import WorkFilters from "../components/works/WorkFilters";
import WorksGantt from "../components/works/WorksGantt";
import WorksTable from "../components/works/WorksTable";
import WorkStats from "../components/works/WorkStats";
import { useWorkOperations, useWorks } from "../hooks/useWorks";
import { notifyNotConnected } from "../lib/backendNotice";

/** Obras por página, pedidas ao backend (per_page). */
const PAGE_SIZE = 20;

/**
 * Criar uma obra precisa de escolher uma operação e ainda não há endpoint de operações (branch OPE-01).
 * O POST já está pronto (`createWork`): quando houver operações, basta pôr a `true`.
 */
const CAN_CREATE_WORKS = false;

type FilterKey = "q" | "estado" | "operacao" | "vista";

function WorksPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const query = params.get("q") ?? "";
  const status = params.get("estado") ?? "";
  const operation = params.get("operacao") ?? "";
  const view = params.get("vista") === "gantt" ? "gantt" : "lista";
  const page = Math.max(1, Math.floor(Number(params.get("pagina")) || 1));

  // Parte do URL atual (não do render em que foi criada): a pesquisa só chega meio segundo depois de escrever.
  const updateFilter = (key: FilterKey, value: string) =>
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        // Com outros filtros, a página onde se estava pode já não existir.
        if (key !== "vista") next.delete("pagina");
        return next;
      },
      { replace: true },
    );

  const goToPage = (value: number) =>
    setParams((previous) => {
      const next = new URLSearchParams(previous);
      if (value > 1) next.set("pagina", String(value));
      else next.delete("pagina");
      return next;
    });

  const clearFilters = () => setParams(view === "gantt" ? { vista: "gantt" } : {});

  const worksQuery = useWorks({ query, state: status, operationId: Number(operation) || undefined, page, perPage: PAGE_SIZE });
  const operationsQuery = useWorkOperations();

  const openNewWork = () => {
    if (CAN_CREATE_WORKS) setDrawerOpen(true);
    else notifyNotConnected("Criar obra", true);
  };

  if (worksQuery.isPending) return <LoadingState />;
  if (worksQuery.isError) return <ErrorState onRetry={() => void worksQuery.refetch()} />;

  const { works, total, pages, stats } = worksQuery.data;
  const operationOptions = (operationsQuery.data ?? []).map((op) => ({ value: String(op.id), label: operationLabel(op) }));

  const hasFilters = query.trim().length >= MIN_WORK_SEARCH_LENGTH || Boolean(status || operation);
  const listSearch = params.toString() ? `?${params.toString()}` : "";

  const renderList = () => {
    // Página que já não existe (ex.: depois de arquivar obras): o backend devolve-a vazia.
    if (!works.length && page > 1 && total > 0) {
      return <EmptyState message="Esta página já não tem obras." action={<Button onClick={() => goToPage(pages)}>Ir para a última página</Button>} />;
    }
    if (!works.length) {
      return (
        <EmptyState
          message={hasFilters ? "Nenhuma obra corresponde aos filtros selecionados." : "Ainda não existem obras registadas."}
          action={
            hasFilters ? (
              <Button onClick={clearFilters}>Limpar filtros</Button>
            ) : (
              <Button variant="primary" icon="plus" onClick={openNewWork}>
                Criar primeira obra
              </Button>
            )
          }
        />
      );
    }
    return (
      <>
        {/* Enquanto a nova página chega, a anterior fica esbatida. */}
        <div aria-busy={worksQuery.isPlaceholderData} className={worksQuery.isPlaceholderData ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {view === "gantt" ? (
            <WorksGantt works={works} listSearch={listSearch} />
          ) : (
            <WorksTable works={works} onRowClick={(work) => navigate(`/obras/${work.id}`, { state: { listSearch } })} />
          )}
        </div>
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} onChange={goToPage} />
      </>
    );
  };

  return (
    <div>
      <PageHeading
        title="Obras"
        actions={
          <>
            <div className="w-[220px]">
              <SegmentedChoice
                label="Vista das obras"
                value={view}
                onChange={(value) => updateFilter("vista", value === "gantt" ? "gantt" : "")}
                options={[
                  { value: "lista", label: "Lista", icon: "list" },
                  { value: "gantt", label: "Planeamento", icon: "chart" },
                ]}
              />
            </div>
            <Button variant="primary" icon="plus" onClick={openNewWork}>
              Nova obra
            </Button>
          </>
        }
      />

      <WorkStats stats={stats} />

      <WorkFilters query={query} status={status} operation={operation} operationOptions={operationOptions} onChange={updateFilter} />

      <Panel className="overflow-hidden">{renderList()}</Panel>

      {drawerOpen && <NewWorkDrawer onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}

export default WorksPage;
