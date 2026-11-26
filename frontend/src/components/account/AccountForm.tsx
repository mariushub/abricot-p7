"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { TextField } from "@/components/ui/TextField";
import { useFocusFirstInvalidField } from "@/hooks/useFocusFirstInvalidField";
import { getToken } from "@/lib/token";
import {
  hasErrors,
  PASSWORD_RULES,
  readText,
  validateEmail,
  validateNewPassword,
} from "@/lib/validation";
import type { FormState } from "@/types/forms";

type AccountFormProps = {
  firstName: string;
  lastName: string;
  email: string;
};

/** État du formulaire : résultat de l'envoi, plus les valeurs saisies à réafficher. */
type AccountFormState = FormState & { values?: AccountFormProps };

const INITIAL_STATE: AccountFormState = {};

/**
 * Met à jour le profil (nom complet + email), puis le mot de passe s'il est
 * renseigné, avec fetch (token lu dans le cookie). Le backend ne stocke qu'un
 * champ « name » : prénom et nom y sont réunis.
 */
async function saveAccount(formData: FormData): Promise<FormState> {
  const lastName = readText(formData, "lastName");
  const firstName = readText(formData, "firstName");
  const email = readText(formData, "email");
  const newPassword = String(formData.get("newPassword") ?? "");
  const currentPassword = String(formData.get("currentPassword") ?? "");
  const name = [firstName, lastName].filter(Boolean).join(" ");

  const fieldErrors = {
    email: validateEmail(email),
    lastName: name && name.length < 2 ? "Le nom doit contenir au moins 2 caractères." : undefined,
    newPassword: newPassword ? validateNewPassword(newPassword) : undefined,
    currentPassword:
      newPassword && !currentPassword
        ? "Saisissez votre mot de passe actuel pour le modifier."
        : undefined,
  };
  if (hasErrors(fieldErrors)) return { fieldErrors };

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` };

  // Le backend refuse un nom vide : sans nom saisi, on ne modifie que l'email.
  const profileResponse = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/profile`, {
    method: "PUT",
    headers,
    body: JSON.stringify(name ? { name, email } : { email }),
  });
  if (profileResponse.status === 409) {
    return { fieldErrors: { email: "Cet email est déjà utilisé par un autre compte." } };
  }
  const profileResult = await profileResponse.json();
  if (!profileResult.success) return { message: profileResult.message };

  if (newPassword) {
    const passwordResponse = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/password`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    if (!passwordResponse.ok) {
      const passwordResult = await passwordResponse.json();
      // Le profil a été enregistré, seul le mot de passe a échoué. Ici, le 401
      // du backend signifie « mot de passe actuel incorrect ».
      return {
        message: "Vos informations ont été enregistrées, mais pas le nouveau mot de passe.",
        fieldErrors:
          passwordResponse.status === 401
            ? { currentPassword: "Le mot de passe actuel est incorrect." }
            : { newPassword: passwordResult.message },
      };
    }
  }

  return {
    success: newPassword
      ? "Vos informations et votre mot de passe ont été mis à jour."
      : "Vos informations ont été mises à jour.",
  };
}

/** Formulaire « Mon compte » : nom, prénom, email et changement de mot de passe. */
export function AccountForm({ firstName, lastName, email }: AccountFormProps) {
  const router = useRouter();

  async function updateAccount(
    _previousState: AccountFormState,
    formData: FormData,
  ): Promise<AccountFormState> {
    const result = await saveAccount(formData);
    // Le nom a pu être enregistré même si le mot de passe a échoué : la page
    // refait ses fetch (titre de la page, initiales de l'en-tête).
    router.refresh();
    return {
      ...result,
      values: {
        lastName: String(formData.get("lastName") ?? ""),
        firstName: String(formData.get("firstName") ?? ""),
        email: String(formData.get("email") ?? ""),
      },
    };
  }

  const [state, formAction, isPending] = useActionState(updateAccount, INITIAL_STATE);
  const formRef = useFocusFirstInvalidField(state);

  useEffect(() => {
    if (state.success) toast.success(state.success);
  }, [state]);

  const values = state.values ?? { firstName, lastName, email };

  return (
    <form ref={formRef} action={formAction} noValidate className="flex flex-col gap-10">
      <FormError message={state.message} />

      <div className="flex flex-col gap-6">
        <TextField
          label="Nom"
          name="lastName"
          autoComplete="family-name"
          defaultValue={values.lastName}
          error={state.fieldErrors?.lastName}
        />
        <TextField
          label="Prénom"
          name="firstName"
          autoComplete="given-name"
          defaultValue={values.firstName}
          error={state.fieldErrors?.firstName}
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={values.email}
          error={state.fieldErrors?.email}
        />
        <TextField
          label="Mot de passe"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          hint={`Laissez vide pour le conserver. ${PASSWORD_RULES}`}
          error={state.fieldErrors?.newPassword}
        />
        <TextField
          label="Mot de passe actuel"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          hint="Requis uniquement pour changer de mot de passe."
          error={state.fieldErrors?.currentPassword}
        />
      </div>

      <Button type="submit" disabled={isPending} className="self-start">
        {isPending ? "Enregistrement…" : "Modifier les informations"}
      </Button>
    </form>
  );
}
