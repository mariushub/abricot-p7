"use client";

import { StatusPicker } from "@/components/tasks/StatusPicker";
import { Button } from "@/components/ui/Button";
import { FormError } from "@/components/ui/FormError";
import { MultiSelect } from "@/components/ui/MultiSelect";
import { TextField } from "@/components/ui/TextField";
import { useModalForm } from "@/hooks/useModalForm";
import { toDateInputValue } from "@/lib/format";
import type { ProjectPerson } from "@/lib/projects";
import { getToken } from "@/lib/token";
import { EDITABLE_TASK_STATUSES } from "@/lib/tasks";
import { getDisplayName } from "@/lib/user";
import {
  dateInputToIso,
  hasErrors,
  readList,
  readText,
  validateRequiredText,
} from "@/lib/validation";
import type { Task, TaskStatus } from "@/types/api";
import type { FormState } from "@/types/forms";

type TaskFormProps = {
  projectId: string;
  /** Personnes du projet : seules elles peuvent être assignées. */
  people: ProjectPerson[];
  /** Tâche à modifier ; sans tâche, le formulaire en crée une. */
  task?: Task;
  onSuccess: () => void;
};

/**
 * Valide le formulaire d'une tâche, puis la crée (sans `task`) ou la modifie
 * avec fetch (token lu dans le cookie). Utilisée aussi pour ajouter les tâches proposées par l'IA (GenerateTasksButton).
 */
export async function saveTask(
  projectId: string,
  task: Task | undefined,
  formData: FormData,
): Promise<FormState> {
  const title = readText(formData, "title");
  const description = readText(formData, "description");
  const dueDateInput = readText(formData, "dueDate");
  const dueDate = dateInputToIso(dueDateInput);
  const statusInput = readText(formData, "status") as TaskStatus;
  const status = EDITABLE_TASK_STATUSES.includes(statusInput) ? statusInput : "TODO";

  const fieldErrors = {
    title: validateRequiredText(title, { label: "le titre", min: 2, max: 200 }),
    description: validateRequiredText(description, { label: "la description", max: 1000 }),
    dueDate: !dueDateInput
      ? "Veuillez choisir une date d'échéance."
      : !dueDate
        ? "La date d'échéance est invalide."
        : undefined,
  };
  if (hasErrors(fieldErrors)) return { fieldErrors };

  // Les cases proposées ne contiennent que les membres actuels ; readList retire les doublons.
  const fields = { title, description, dueDate, assigneeIds: readList(formData, "assigneeIds") };
  const headers = { "Content-Type": "application/json", Authorization: `Bearer ${getToken()}` };
  const tasksUrl = `${process.env.NEXT_PUBLIC_API_URL}/projects/${projectId}/tasks`;

  if (task) {
    const result = await fetch(`${tasksUrl}/${task.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ ...fields, status }),
    }).then((res) => res.json());
    if (!result.success) return { message: result.message };
    return { success: "La tâche a été modifiée." };
  }

  const result = await fetch(tasksUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(fields),
  }).then((res) => res.json());
  if (!result.success) return { message: result.message };

  // Le backend crée toujours la tâche « À faire » : si un autre statut est
  // choisi, il est appliqué juste après par une modification.
  if (status !== "TODO") {
    const statusResult = await fetch(`${tasksUrl}/${result.data.task.id}`, {
      method: "PUT",
      headers,
      body: JSON.stringify({ status }),
    }).then((res) => res.json());
    if (!statusResult.success) {
      return {
        message: `La tâche a été créée, mais son statut n'a pas pu être modifié : ${statusResult.message}`,
      };
    }
  }
  return { success: `La tâche « ${title} » a été créée.` };
}

/** Formulaire des modales « Créer une tâche » et « Modifier ». */
export function TaskForm({ projectId, people, task, onSuccess }: TaskFormProps) {
  const { state, isPending, canSubmit, formProps } = useModalForm({
    submit: (formData) => saveTask(projectId, task, formData),
    onSuccess,
    initiallyComplete: Boolean(task),
  });

  const assigneeOptions = people.map(({ user }) => ({
    value: user.id,
    label: getDisplayName(user),
    hint: user.name ? user.email : undefined,
  }));
  // Un ancien membre peut rester assigné : on ne garde que les membres actuels,
  // sinon l'API refuserait la modification.
  const currentAssigneeIds = (task?.assignees ?? [])
    .map((assignee) => assignee.user.id)
    .filter((userId) => people.some((person) => person.user.id === userId));

  return (
    <form {...formProps} className="flex flex-col gap-6">
      <FormError message={state.message} />

      <TextField
        label="Titre"
        showRequiredMark
        name="title"
        required
        minLength={2}
        maxLength={200}
        defaultValue={task?.title}
        error={state.fieldErrors?.title}
      />
      <TextField
        label="Description"
        showRequiredMark
        name="description"
        required
        maxLength={1000}
        defaultValue={task?.description ?? ""}
        error={state.fieldErrors?.description}
      />
      <TextField
        label="Échéance"
        showRequiredMark
        name="dueDate"
        type="date"
        required
        defaultValue={toDateInputValue(task?.dueDate)}
        error={state.fieldErrors?.dueDate}
      />
      <MultiSelect
        label="Assigné à :"
        name="assigneeIds"
        options={assigneeOptions}
        defaultSelected={currentAssigneeIds}
        placeholder="Choisir un ou plusieurs collaborateurs"
        searchable={assigneeOptions.length > 6}
      />
      <StatusPicker defaultValue={task?.status === "CANCELLED" ? "TODO" : task?.status} />

      <Button type="submit" disabled={!canSubmit} className="mt-4 self-start">
        {isPending ? "Enregistrement…" : task ? "Enregistrer" : "+ Ajouter une tâche"}
      </Button>
    </form>
  );
}
