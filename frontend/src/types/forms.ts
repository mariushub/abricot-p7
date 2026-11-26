/** Résultat de l'envoi d'un formulaire : réussite, erreur générale ou erreurs par champ. */
export type FormState = {
  /** Message de confirmation : la demande a réussi (la modale peut se fermer). */
  success?: string;
  /** Erreur générale, affichée en haut du formulaire. */
  message?: string;
  /** Erreurs par champ (nom du champ → message). */
  fieldErrors?: Record<string, string | undefined>;
};
