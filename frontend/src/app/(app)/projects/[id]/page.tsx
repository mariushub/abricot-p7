import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { ArrowLeftIcon } from "@/components/icons/ArrowLeftIcon";
import { ContributorsBar } from "@/components/projects/ContributorsBar";
import { EditProjectButton } from "@/components/projects/EditProjectButton";
import { CreateTaskButton } from "@/components/tasks/CreateTaskButton";
import { GenerateTasksButton } from "@/components/tasks/GenerateTasksButton";
import { ProjectTasks } from "@/components/tasks/ProjectTasks";
import { canManageProject, getProjectPeople, isProjectOwner } from "@/lib/projects";
import { fetchBackend } from "@/lib/backend";
import type { ProjectDetail, Task, User } from "@/types/api";

export const metadata: Metadata = {
  title: "Projet",
};

/**
 * Page d'un projet : en-tête, contributeurs et tâches. La page s'exécute sur le
 * serveur et lit ses données sur le backend avec fetchBackend.
 */
export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // L'identifiant vient de l'URL : on l'encode avant de l'insérer dans le chemin.
  const projectPath = `/projects/${encodeURIComponent(id)}`;

  const [profile, projectResult, tasksResult] = await Promise.all([
    fetchBackend("/auth/profile"),
    // Le projet et ses membres…
    fetchBackend(projectPath),
    // … et ses tâches complètes (assignés, commentaires).
    fetchBackend(`${projectPath}/tasks`),
  ]);

  // Token refusé par le backend (compte supprimé, base réinitialisée…) : reconnexion.
  if (!profile.success) redirect("/login");
  // Projet inexistant ou inaccessible (le backend répond 403 dans les deux cas) : page 404.
  if (!projectResult.success) notFound();
  // Autre erreur : affichée par la page d'erreur (app/(app)/error.tsx).
  if (!tasksResult.success) throw new Error(tasksResult.message);

  const currentUser: User = profile.data.user;
  const project: ProjectDetail = projectResult.data.project;
  const tasks: Task[] = tasksResult.data.tasks;
  const people = getProjectPeople(project);

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
        <div className="flex items-start gap-4">
          <Link
            href="/projects"
            aria-label="Retour à mes projets"
            className="flex size-14.25 shrink-0 items-center justify-center rounded-[10px] border border-grey-200 bg-white text-grey-950 transition-colors hover:border-brand-dark"
          >
            <ArrowLeftIcon className="w-4" />
          </Link>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <h1 className="text-h4 text-grey-800">{project.name}</h1>
              {canManageProject(project) && (
                <EditProjectButton
                  project={project}
                  currentUserId={currentUser.id}
                  canDelete={isProjectOwner(project, currentUser.id)}
                />
              )}
            </div>
            {project.description && (
              <p className="text-body-l text-grey-600">{project.description}</p>
            )}
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-3">
          <CreateTaskButton projectId={project.id} people={people} />
          <GenerateTasksButton projectId={project.id} />
        </div>
      </header>

      <ContributorsBar people={people} />

      <ProjectTasks
        projectId={project.id}
        tasks={tasks}
        people={people}
        currentUser={currentUser}
      />
    </div>
  );
}
