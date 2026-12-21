import { useOperationFinance } from "../../hooks/useOperations";
import ErrorState from "../ui/ErrorState";
import LoadingState from "../ui/LoadingState";
import OperationFinanceEditor from "./OperationFinanceEditor";

interface Props {
  operationId: number;
}

/** Carrega `GET /operations/:id/finance` e mostra a aba "Detalhes financeiros". */
function OperationFinanceTab({ operationId }: Props) {
  const { data, isPending, refetch } = useOperationFinance(operationId);
  if (isPending) return <LoadingState />;
  if (!data) return <ErrorState message="Não foi possível carregar os detalhes financeiros." onRetry={() => refetch()} />;
  return <OperationFinanceEditor operationId={operationId} finance={data} />;
}

export default OperationFinanceTab;
