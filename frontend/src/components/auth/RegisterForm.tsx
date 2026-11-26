"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";

import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { TextField } from "@/components/ui/TextField";
import { useFocusFirstInvalidField } from "@/hooks/useFocusFirstInvalidField";
import { TOKEN_COOKIE_NAME, TOKEN_MAX_AGE_SECONDS } from "@/lib/token";
import {
  hasErrors,
  PASSWORD_RULES,
  readText,
  validateEmail,
  validateNewPassword,
} from "@/lib/validation";
import type { FormState } from "@/types/forms";

/** État du formulaire : erreurs à afficher, plus l'email saisi à réafficher. */
type RegisterFormState = FormState & { email?: string };

const INITIAL_STATE: RegisterFormState = {};

export function RegisterForm() {
  const router = useRouter();

  /**
   * Inscription : POST /auth/register du backend, qui crée le compte et renvoie
   * le token. On le range dans un cookie (connexion automatique), puis on ouvre
   * le tableau de bord.
   */
  async function register(
    _previousState: RegisterFormState,
    formData: FormData,
  ): Promise<RegisterFormState> {
    const email = readText(formData, "email");
    const password = String(formData.get("password") ?? "");

    const fieldErrors = { email: validateEmail(email), password: validateNewPassword(password) };
    if (hasErrors(fieldErrors)) return { fieldErrors, email };

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await response.json();
      if (response.status === 409) {
        return { fieldErrors: { email: "Un compte existe déjà avec cet email." }, email };
      }
      if (!response.ok) return { message: body.message, email };
      document.cookie = `${TOKEN_COOKIE_NAME}=${body.data.token}; path=/; max-age=${TOKEN_MAX_AGE_SECONDS}; samesite=lax`;
    } catch {
      return { message: "Le serveur est injoignable. Réessayez dans quelques instants.", email };
    }

    router.push("/dashboard");
    return { email };
  }

  const [state, formAction, isPending] = useActionState(register, INITIAL_STATE);
  const formRef = useFocusFirstInvalidField(state);

  return (
    // noValidate : la validation est faite par la fonction register, avec des messages accessibles.
    <form
      ref={formRef}
      action={formAction}
      noValidate
      className="flex w-full flex-col items-center gap-7.25"
    >
      <FormError message={state.message} />

      <div className="flex w-full flex-col gap-7.25">
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          required
          defaultValue={state.email}
          error={state.fieldErrors?.email}
        />
        <TextField
          label="Mot de passe"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          hint={PASSWORD_RULES}
          error={state.fieldErrors?.password}
        />
      </div>

      <Button type="submit" disabled={isPending} className="w-54.25">
        {isPending ? "Inscription…" : "S'inscrire"}
      </Button>
    </form>
  );
}
