"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";

import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { TextField } from "@/components/ui/TextField";
import { useFocusFirstInvalidField } from "@/hooks/useFocusFirstInvalidField";
import { TOKEN_COOKIE_NAME, TOKEN_MAX_AGE_SECONDS } from "@/lib/token";
import { hasErrors, readText } from "@/lib/validation";
import type { FormState } from "@/types/forms";

/** État du formulaire : erreurs à afficher, plus l'email saisi à réafficher. */
type LoginFormState = FormState & { email?: string };

const INITIAL_STATE: LoginFormState = {};

export function LoginForm() {
  const router = useRouter();

  /**
   * Connexion : POST /auth/login du backend, qui renvoie le token. On le range
   * dans un cookie, puis on ouvre le tableau de bord.
   */
  async function login(
    _previousState: LoginFormState,
    formData: FormData,
  ): Promise<LoginFormState> {
    const email = readText(formData, "email");
    const password = String(formData.get("password") ?? "");

    const fieldErrors = {
      email: email ? undefined : "Veuillez saisir votre email.",
      password: password ? undefined : "Veuillez saisir votre mot de passe.",
    };
    if (hasErrors(fieldErrors)) return { fieldErrors, email };

    try {
      const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const body = await response.json();
      if (!response.ok) {
        // Même message pour un compte inexistant et un mauvais mot de passe : le
        // backend ne révèle pas quels emails ont un compte, c'est volontaire.
        const message = response.status === 401 ? "Email ou mot de passe incorrect." : body.message;
        return { message, email };
      }
      document.cookie = `${TOKEN_COOKIE_NAME}=${body.data.token}; path=/; max-age=${TOKEN_MAX_AGE_SECONDS}; samesite=lax`;
    } catch {
      return { message: "Le serveur est injoignable. Réessayez dans quelques instants.", email };
    }

    router.push("/dashboard");
    return { email };
  }

  const [state, formAction, isPending] = useActionState(login, INITIAL_STATE);
  const formRef = useFocusFirstInvalidField(state);

  return (
    // noValidate : la validation est faite par la fonction login, avec des messages accessibles.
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
          autoComplete="current-password"
          required
          error={state.fieldErrors?.password}
        />
      </div>

      <Button type="submit" disabled={isPending} className="w-62.25">
        {isPending ? "Connexion…" : "Se connecter"}
      </Button>
    </form>
  );
}
