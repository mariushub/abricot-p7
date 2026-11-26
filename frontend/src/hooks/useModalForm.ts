"use client";

import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useEffectEvent,
  useState,
  type FormEvent,
} from "react";
import { toast } from "sonner";

import { useFocusFirstInvalidField } from "@/hooks/useFocusFirstInvalidField";
import type { FormState } from "@/types/forms";

type ModalFormOptions = {
  /** Valide le formulaire et l'envoie au backend avec fetch. */
  submit: (formData: FormData) => Promise<FormState>;
  onSuccess: () => void;
  /** Vrai si les champs obligatoires sont déjà remplis (modification). */
  initiallyComplete?: boolean;
};

/**
 * Logique commune aux formulaires des modales (projets, tâches, commentaires) :
 * - envoi du formulaire par `submit`, sans réinitialisation automatique des
 *   champs (React vide le formulaire après une action passée en `action=`, ce qui
 *   effacerait la saisie en cas d'erreur) ;
 * - en cas de réussite : notification, rechargement de la page (router.refresh :
 *   ses fetch sont refaits) et rappel `onSuccess` ;
 * - bouton actif seulement quand les champs obligatoires sont remplis ;
 * - focus sur le premier champ en erreur.
 */
export function useModalForm({ submit, onSuccess, initiallyComplete = false }: ModalFormOptions) {
  const [state, formAction, isPending] = useActionState(
    (_previousState: FormState, formData: FormData) => submit(formData),
    {},
  );
  const [isComplete, setIsComplete] = useState(initiallyComplete);
  const formRef = useFocusFirstInvalidField(state);
  const router = useRouter();

  // useEffectEvent : utilise toujours la dernière version de onSuccess, sans
  // relancer l'effet quand le parent en crée une nouvelle à chaque rendu.
  const handleSuccess = useEffectEvent((message: string) => {
    toast.success(message);
    router.refresh();
    onSuccess();
  });

  // Une seule fois par nouvelle réponse.
  useEffect(() => {
    if (state.success) handleSuccess(state.success);
  }, [state]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }

  function handleChange(event: FormEvent<HTMLFormElement>) {
    setIsComplete(event.currentTarget.checkValidity());
  }

  return {
    state,
    isPending,
    canSubmit: isComplete && !isPending,
    formProps: { ref: formRef, onSubmit: handleSubmit, onChange: handleChange, noValidate: true },
  };
}
