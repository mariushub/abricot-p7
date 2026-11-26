"use client";

import { ContributorPicker } from "@/components/projects/ContributorPicker";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { TextField } from "@/components/ui/TextField";
import { useModalForm } from "@/hooks/useModalForm";
import { getProjectPeople } from "@/lib/projects";
import { getToken } from "@/lib/token";
import { hasErrors, readList, readText, validateRequiredText } from "@/lib/validation";
import type { ProjectDetail } from "@/types/api";
import type { FormState } from "@/types/forms";

type ProjectFormProps = {
  /** Projet à modifier ; sans projet, le formulaire crée un nouveau projet. */
  project?: ProjectDetail;
  /** Utilisateur connecté : il n'est pas proposé comme contributeur. */
  currentUserId: string;
  onSuccess: () => void;
};

/**
 * Valide le formulaire, puis crée le projet ou le modifie avec fetch (token lu
 * dans le cookie). Règles du backend : nom de 2 à 100 caractères, description
 * de 500 au maximum.
 */
async function saveProject(
  project: ProjectDetail | undefined,
  formData: FormData,
): Promise<FormState> {
  const name = readText(formData, "name");
  const description = readText(formData, "description");
  const contributorEmails = readList(formData, "contributors");

  const fieldErrors = {
    name: validateRequiredText(name, { label: "le titre", min: 2, max: 100 }),
    description: validateRequiredText(description, { label: "la description", max: 500 }),
  };
  if (hasErrors(fieldErrors)) return { fieldErrors };

  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` };
  const projectsUrl = `${process.env.NEXT_PUBLIC_API_URL}/projects`;

  // Création : l'utilisateur devient propriétaire, les contributeurs sont ajoutés par email.
  if (!project) {
    const result = await fetch(projectsUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({ name, description, contributors: contributorEmails }),
    }).then((res) => res.json());
    if (!result.success) return { message: result.message };
    return { success: `Le projet « ${name} » a été créé.` };
  }

  const projectUrl = `${projectsUrl}/${project.id}`;
  const result = await fetch(projectUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify({ name, description }),
  }).then((res) => res.json());
  if (!result.success) return { message: result.message };

  // Contributeurs : le backend en ajoute un par email et le retire par
  // identifiant. On compare donc la sélection aux membres actuels.
  const selectedEmails = contributorEmails.map((email) => email.toLowerCase());
  const currentEmails = project.members.map((member) => member.user.email.toLowerCase());
  const emailsToAdd = selectedEmails.filter(
    (email) => !currentEmails.includes(email) && email !== project.owner.email.toLowerCase(),
  );
  const membersToRemove = project.members.filter(
    (member) => !selectedEmails.includes(member.user.email.toLowerCase()),
  );

  const contributorResults = await Promise.all([
    ...emailsToAdd.map((email) =>
      fetch(`${projectUrl}/contributors`, {
        method: "POST",
        headers,
        body: JSON.stringify({ email }),
      }).then((res) => res.json()),
    ),
    ...membersToRemove.map((member) =>
      fetch(`${projectUrl}/contributors/${member.userId}`, { method: "DELETE", headers }).then(
        (res) => res.json(),
      ),
    ),
  ]);
  const failure = contributorResults.find((contributorResult) => !contributorResult.success);
  if (failure) {
    return {
      message: `Projet enregistré, mais la liste des contributeurs n'a pas pu être mise à jour : ${failure.message}`,
    };
  }
  return { success: "Le projet a été modifié." };
}

/** Formulaire des modales « Créer un projet » et « Modifier un projet ». */
export function ProjectForm({ project, currentUserId, onSuccess }: ProjectFormProps) {
  const { state, isPending, canSubmit, formProps } = useModalForm({
    submit: (formData) => saveProject(project, formData),
    onSuccess,
    initiallyComplete: Boolean(project),
  });

  const contributors = project
    ? getProjectPeople(project)
        .filter((person) => !person.isOwner)
        .map((person) => person.user)
    : [];

  return (
    <form {...formProps} className="flex flex-col gap-6">
      <FormError message={state.message} />

      <TextField
        label="Titre"
        showRequiredMark
        name="name"
        required
        minLength={2}
        maxLength={100}
        defaultValue={project?.name}
        error={state.fieldErrors?.name}
      />
      <TextField
        label="Description"
        showRequiredMark
        name="description"
        required
        maxLength={500}
        defaultValue={project?.description ?? ""}
        error={state.fieldErrors?.description}
      />
      <ContributorPicker
        defaultSelected={contributors}
        excludedUserIds={project ? [currentUserId, project.ownerId] : [currentUserId]}
      />

      <Button type="submit" disabled={!canSubmit} className="mt-4 self-start">
        {isPending ? "Enregistrement…" : project ? "Enregistrer" : "Ajouter un projet"}
      </Button>
    </form>
  );
}
