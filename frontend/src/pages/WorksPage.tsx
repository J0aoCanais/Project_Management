import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

import Button from "../components/ui/Button";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import LoadingState from "../components/ui/LoadingState";
import PageHeading from "../components/ui/PageHeading";
import Panel from "../components/ui/Panel";
import SegmentedChoice from "../components/ui/SegmentedChoice";
import NewWorkDrawer from "../components/works/NewWorkDrawer";
import WorkFilters from "../components/works/WorkFilters";
import WorksGantt from "../components/works/WorksGantt";
import WorksTable from "../components/works/WorksTable";
import WorkStats from "../components/works/WorkStats";
import { useWorkOptions, useWorks, useWorkStats } from "../hooks/useWorks";

function WorksPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const query = params.get("q") ?? "";
  const status = params.get("estado") ?? "";
  const operation = params.get("operacao") ?? "";
  const view = params.get("vista") === "gantt" ? "gantt" : "lista";

  const updateFilter = (key: "q" | "estado" | "operacao" | "vista", value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  const clearFilters = () => setParams(view === "gantt" ? { vista: "gantt" } : {});

  const worksQuery = useWorks({ query, state: status, operation });
  const statsQuery = useWorkStats();
  const optionsQuery = useWorkOptions();

  if ((worksQuery.isPending && !worksQuery.data) || (statsQuery.isPending && !statsQuery.data)) return <LoadingState />;
  if (worksQuery.isError || !worksQuery.data) {
    return <ErrorState onRetry={() => void worksQuery.refetch()} />;
  }

  const works = worksQuery.data;
  const stats = statsQuery.data;
  const operationOptions = (optionsQuery.data?.operations ?? []).map((o) => o.code);

  const hasFilters = Boolean(query || status || operation);
  const listSearch = params.toString() ? `?${params.toString()}` : "";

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
            <Button variant="primary" icon="plus" onClick={() => setDrawerOpen(true)}>
              Nova obra
            </Button>
          </>
        }
      />

      {stats && <WorkStats stats={stats} />}

      <WorkFilters
        query={query}
        status={status}
        operation={operation}
        operationOptions={operationOptions}
        onChange={updateFilter}
      />

      <Panel className="overflow-hidden">
        {works.length > 0 ? (
          view === "gantt" ? (
            <WorksGantt works={works} listSearch={listSearch} />
          ) : (
            <WorksTable works={works} onRowClick={(work) => navigate(`/obras/${work.id}`, { state: { listSearch } })} />
          )
        ) : (
          <EmptyState
            message={
              hasFilters
                ? "Nenhuma obra corresponde aos filtros selecionados."
                : "Ainda não existem obras registadas."
            }
            action={
              hasFilters ? (
                <Button onClick={clearFilters}>Limpar filtros</Button>
              ) : (
                <Button variant="primary" icon="plus" onClick={() => setDrawerOpen(true)}>
                  Criar primeira obra
                </Button>
              )
            }
          />
        )}
      </Panel>

      {drawerOpen && <NewWorkDrawer onClose={() => setDrawerOpen(false)} />}
    </div>
  );
}

export default WorksPage;
