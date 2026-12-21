import { useState, type FormEvent } from "react";

import { ApiError } from "../../api/client";
import type { NewUser } from "../../api/settingsApi";
import { useInvestors } from "../../hooks/useInvestors";
import { useCreateUser, useUsers } from "../../hooks/useSettings";
import { newUserErrors, SETTINGS_LIMITS } from "../../lib/settingsRules";
import Button from "../ui/Button";
import Drawer from "../ui/Drawer";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import Select from "../ui/Select";
import { inputClasses } from "../ui/inputClasses";

interface Props {
  onClose: () => void;
}

const FORM_ID = "novo-utilizador";

function NewUserDrawer({ onClose }: Props) {
  const investors = useInvestors();
  const users = useUsers({ per_page: 100 });
  const create = useCreateUser();
  const [contactId, setContactId] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const occupied = new Set(users.data?.data.map((user) => user.contact?.id).filter((id): id is number => Boolean(id)) ?? []);
  const options = (investors.data ?? [])
    .filter((investor): investor is typeof investor & { contactId: number } =>
      Boolean(investor.email && investor.contactId !== undefined && !occupied.has(investor.contactId)))
    .map((investor) => ({ value: String(investor.contactId), label: investor.name }));
  const selected = (investors.data ?? []).find((investor) => investor.contactId !== undefined && String(investor.contactId) === contactId);
  const input: NewUser = { username, contactId: Number(contactId), password };
  const errors = newUserErrors(input);
  const conflict = create.error instanceof ApiError && create.error.status === 409;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    create.mutate(input, { onSuccess: onClose });
  };

  return (
    <Drawer
      title="Novo utilizador"
      onClose={onClose}
      footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form={FORM_ID} disabled={create.isPending || investors.isPending || users.isPending}>Criar utilizador</Button></>}
    >
      <form id={FORM_ID} noValidate onSubmit={handleSubmit} className="grid gap-3 rounded-panel border border-line bg-white p-3.5">
        {conflict && <Notice tone="warning">O nome de utilizador já está em uso ou este contacto já tem uma conta.</Notice>}
        {create.isError && !conflict && <Notice tone="warning">Não foi possível criar o utilizador. Verifique os dados indicados.</Notice>}
        <FormField label="Investidor" error={submitted ? errors.contactId : undefined}>
          <Select value={contactId} onChange={setContactId} options={options} placeholder="Selecionar investidor…" />
        </FormField>
        <FormField label="Email do contacto">
          <input className={inputClasses} value={selected?.email ?? ""} readOnly />
        </FormField>
        <FormField label="Nome de utilizador" error={submitted ? errors.username : undefined}>
          <input className={inputClasses} value={username} maxLength={SETTINGS_LIMITS.username} onChange={(event) => setUsername(event.target.value)} />
        </FormField>
        <FormField label="Palavra-passe inicial" error={submitted ? errors.password : undefined}>
          <input className={inputClasses} type="password" autoComplete="new-password" value={password} maxLength={SETTINGS_LIMITS.password} onChange={(event) => setPassword(event.target.value)} />
        </FormField>
        <p className="m-0 text-[11px] text-muted">Nome: 3 a 64 caracteres, apenas letras, números, ponto, underscore ou hífen. Palavra-passe: 12 a 128 caracteres.</p>
      </form>
    </Drawer>
  );
}

export default NewUserDrawer;
