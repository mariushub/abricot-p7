import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { CreateProjectButton } from "@/components/projects/CreateProjectButton";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { fetchBackend } from "@/lib/backend";
import type { ProjectDetail, ProjectSummary } from "@/types/api";

export const metadata: Metadata = {
  title: "Mes projets",
};

/**
 * Page « Mes projets » : cartes des projets de l'utilisateur et création d'un
 * projet. La page s'exécute sur le serveur et lit ses données sur le backend
 * avec fetchBackend.
 */
export default async function ProjectsPage() {
  const [profile, list] = await Promise.all([
    fetchBackend("/auth/profile"),
    // Projets dont l'utilisateur est propriétaire ou membre.
    fetchBackend("/projects"),
  ]);

  // Token refusé par le backend (compte supprimé, base réinitialisée…) : reconnexion.
  if (!profile.success) redirect("/login");
  // Affiché par la page d'erreur (app/(app)/error.tsx).
  if (!list.success) throw new Error(list.message);

  // La liste ne donne que le nombre de tâches : le détail de chaque projet
  // fournit leurs statuts, pour calculer la progression. Un projet supprimé
  // entre les deux appels est simplement absent.
  const details = await Promise.all(
    list.data.projects.map((project: ProjectSummary) => fetchBackend(`/projects/${project.id}`)),
  );
  const projects: ProjectDetail[] = details
    .filter((detail) => detail.success)
    .map((detail) => detail.data.project);

  return (
    <div className="mx-auto flex w-full max-w-291.5 flex-col gap-10">
      <header className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-col gap-4">
          <h1 className="text-h4 text-grey-800">Mes projets</h1>
          <p className="text-body-l text-black">Gérez vos projets</p>
        </div>
        <CreateProjectButton currentUserId={profile.data.user.id} />
      </header>

      {projects.length === 0 ? (
        <p className="text-body-l text-grey-600">
          Vous ne participez à aucun projet pour le moment. Créez-en un avec le bouton « Créer un
          projet ».
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {projects.map((project) => (
            <li key={project.id} className="grid">
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
