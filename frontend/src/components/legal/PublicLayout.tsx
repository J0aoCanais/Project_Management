import type { ReactNode } from "react";
import { Link } from "react-router-dom";

interface Props {
  children: ReactNode;
}

/** Layout das páginas públicas (sem sessão): logótipo e conteúdo, sem sidebar. */
function PublicLayout({ children }: Props) {
  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-sidebar-line bg-sidebar">
        <div className="mx-auto flex max-w-[820px] items-center px-4 py-3">
          <Link to="/login" className="text-white">
            <span className="block text-lg font-bold tracking-[-0.5px]">ImoVentures</span>
            <small className="block text-[8px] tracking-[2px] text-sidebar-muted">CRM</small>
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-[820px] px-4 py-6">{children}</main>
    </div>
  );
}

export default PublicLayout;
