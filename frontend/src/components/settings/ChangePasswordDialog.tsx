import { useState, type FormEvent } from "react";

import { useChangePassword } from "../../hooks/useSettings";
import { useCurrentUser } from "../../hooks/useCurrentUser";
import { ApiError } from "../../api/client";
import { passwordError, SETTINGS_LIMITS } from "../../lib/settingsRules";
import Button from "../ui/Button";
import Dialog from "../ui/Dialog";
import FormField from "../ui/FormField";
import Notice from "../ui/Notice";
import { inputClasses } from "../ui/inputClasses";

interface Props {
  onClose: () => void;
}

function ChangePasswordDialog({ onClose }: Props) {
  const change = useChangePassword();
  const currentUser = useCurrentUser();
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const errors = {
    currentPassword: currentPassword ? undefined : "Indique a palavra-passe atual.",
    newPassword: newPassword === currentPassword
      ? "A nova palavra-passe tem de ser diferente da atual."
      : passwordError(newPassword, currentUser.data?.username),
    confirmation: confirmation === newPassword ? undefined : "As palavras-passe não coincidem.",
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    if (!currentUser.data) return;
    change.mutate({ id: currentUser.data.id, currentPassword, newPassword }, {
      onSuccess: onClose,
    });
  };
  const apiError = change.error instanceof ApiError ? change.error : undefined;
  const wrongCurrentPassword = apiError && apiError.status === 400 && /password|atual|current/i.test(apiError.message);
  const rateLimited = apiError?.status === 429;

  return (
    <Dialog
      title="Alterar palavra-passe"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="primary" type="submit" form="alterar-palavra-passe" disabled={change.isPending}>Guardar</Button>
        </>
      }
    >
      <form id="alterar-palavra-passe" noValidate onSubmit={handleSubmit} className="grid gap-3">
        {change.isError && !wrongCurrentPassword && !rateLimited && <Notice tone="warning">Não foi possível alterar a palavra-passe. Verifique os campos e tente novamente.</Notice>}
        {rateLimited && <Notice tone="warning">Demasiadas tentativas. Tente mais tarde.</Notice>}
        <FormField label="Palavra-passe atual" error={(submitted ? errors.currentPassword : undefined) ?? (wrongCurrentPassword ? "Palavra-passe atual incorreta." : undefined)}>
          <input className={inputClasses} type="password" autoComplete="current-password" maxLength={SETTINGS_LIMITS.password} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} />
        </FormField>
        <FormField label="Nova palavra-passe" error={submitted ? errors.newPassword : undefined}>
          <input className={inputClasses} type="password" autoComplete="new-password" maxLength={SETTINGS_LIMITS.password} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
        </FormField>
        <FormField label="Confirmar nova palavra-passe" error={submitted ? errors.confirmation : undefined}>
          <input className={inputClasses} type="password" autoComplete="new-password" maxLength={SETTINGS_LIMITS.password} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
        </FormField>
        <p className="m-0 text-[11px] text-muted">12 a 128 caracteres e diferente da palavra-passe atual e do nome de utilizador.</p>
      </form>
    </Dialog>
  );
}

export default ChangePasswordDialog;
