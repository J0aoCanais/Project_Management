import { useState } from "react";
import { Link } from "react-router-dom";

import type { SettingsUser } from "../../api/settingsApi";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { useUsers } from "../../hooks/useSettings";
import Button from "../ui/Button";
import EmptyState from "../ui/EmptyState";
import ErrorState from "../ui/ErrorState";
import LoadingState from "../ui/LoadingState";
import Panel from "../ui/Panel";
import PanelHeader from "../ui/PanelHeader";
import Table, { type TableColumn } from "../ui/Table";
import NewUserDrawer from "./NewUserDrawer";
import UserActions from "./UserActions";

function UsersPanel() {
  const [creating, setCreating] = useState(false);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const query = useUsers({ q: search.length >= 2 ? search : undefined, page, per_page: 20 });
  const currentUser = useCurrentUser();

  if (query.isPending || currentUser.isPending) return <LoadingState />;
  if (query.isError) return <ErrorState onRetry={() => query.refetch()} />;
  if (currentUser.isError) return <ErrorState onRetry={() => currentUser.refetch()} />;

  const users = query.data.data;
  const pagination = query.data.pagination;
  const columns: TableColumn<SettingsUser>[] = [
    { key: "username", header: "Nome de utilizador", render: (user) => user.username },
    { key: "email", header: "Email", render: (user) => user.email },
    { key: "contact", header: "Contacto", render: (user) => user.contact ? <Link className="text-brand underline" to={`/contactos/${user.contact.id}`}>{user.contact.name}</Link> : "—" },
    { key: "last_login", header: "Último acesso", render: () => "—" },
    {
      key: "actions",
      header: "Ações",
      render: (user) => <UserActions user={user} isCurrentUser={user.id === currentUser.data?.id} />,
    },
  ];

  return (
    <>
      <Panel className="overflow-hidden">
        <PanelHeader title="Utilizadores" action={<Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Novo utilizador</Button>} />
        <div className="p-3">
          <input
            aria-label="Pesquisar utilizadores"
            className="w-full max-w-sm rounded-control border border-line px-3 py-2"
            placeholder="Pesquisar utilizador…"
            value={search}
            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
          />
        </div>
        {users.length ? (
          <div className="pt-2">
            <Table columns={columns} rows={users} getRowKey={(user) => user.id} />
          </div>
        ) : <EmptyState message="Ainda não há utilizadores." />}
        {pagination.pages > 1 && (
          <div className="flex items-center justify-between gap-2 p-3">
            <Button disabled={!pagination.has_prev} onClick={() => setPage((value) => value - 1)}>Anterior</Button>
            <span className="text-[12px] text-muted">{pagination.page} / {pagination.pages}</span>
            <Button disabled={!pagination.has_next} onClick={() => setPage((value) => value + 1)}>Seguinte</Button>
          </div>
        )}
      </Panel>
      {creating && <NewUserDrawer onClose={() => setCreating(false)} />}
    </>
  );
}

export default UsersPanel;
