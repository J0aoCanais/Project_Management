import { useState, type FormEvent } from "react";

import { ApiError } from "../../api/client";
import type { SettingsUser } from "../../api/settingsApi";
import { useDeleteUser, useUpdateUser } from "../../hooks/useSettings";
import { passwordError, SETTINGS_LIMITS, usernameError } from "../../lib/settingsRules";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import { inputClasses } from "../ui/inputClasses";

interface Props {
  user: SettingsUser;
  isCurrentUser: boolean;
}

function UserActions({ user, isCurrentUser }: Props) {
  const update = useUpdateUser();
  const remove = useDeleteUser();
  const [mode, setMode] = useState<"username" | "password" | "delete" | null>(null);
  const [value, setValue] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const close = () => { setMode(null); setValue(""); setSubmitted(false); };
  const error = mode === "username" ? usernameError(value) : mode === "password" ? passwordError(value, user.username) : undefined;
  const usernameConflict = update.error instanceof ApiError && update.error.status === 409;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (error) return;
    update.mutate(
      { id: user.id, input: mode === "username" ? { username: value } : { password: value } },
      { onSuccess: close },
    );
  };

  return (
    <div className="flex flex-wrap items-center gap-1">
      <Button onClick={() => setMode("username")}>Mudar nome</Button>
      <Button onClick={() => setMode("password")}>Repor palavra-passe</Button>
      {!isCurrentUser && <Button variant="danger" onClick={() => setMode("delete")}>Eliminar</Button>}
      {usernameConflict && <Notice tone="warning">Esse nome de utilizador já está em uso.</Notice>}
      {update.isError && !usernameConflict && <Notice tone="warning">Não foi possível concluir a operação.</Notice>}
      {remove.isError && <Notice tone="warning">Não foi possível eliminar a conta.</Notice>}
      {mode === "delete" ? (
        <Dialog
          title="Eliminar conta"
          description={`Eliminar definitivamente a conta ${user.username}? O contacto será mantido.`}
          onClose={close}
          footer={<><Button onClick={close}>Cancelar</Button><Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(user.id, { onSuccess: close })}>Eliminar conta</Button></>}
        />
      ) : mode && (
        <Dialog
          title={mode === "username" ? "Mudar nome de utilizador" : "Repor palavra-passe"}
          onClose={close}
          footer={<><Button onClick={close}>Cancelar</Button><Button variant="primary" type="submit" form={`user-action-${mode}`} disabled={update.isPending}>Guardar</Button></>}
        >
          <form id={`user-action-${mode}`} noValidate onSubmit={submit} className="grid gap-3">
            <FormField label={mode === "username" ? "Nome de utilizador" : "Nova palavra-passe"} error={submitted ? error : undefined}>
              <input
                className={inputClasses}
                type={mode === "password" ? "password" : "text"}
                maxLength={mode === "username" ? SETTINGS_LIMITS.username : SETTINGS_LIMITS.password}
                value={value}
                onChange={(event) => setValue(event.target.value)}
                autoFocus
              />
            </FormField>
          </form>
        </Dialog>
      )}
    </div>
  );
}

export default UserActions;
