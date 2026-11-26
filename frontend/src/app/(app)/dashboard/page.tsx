import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { DashboardViews } from "@/components/dashboard/DashboardViews";
import { CreateProjectButton } from "@/components/projects/CreateProjectButton";
import { fetchBackend } from "@/lib/backend";

export const metadata: Metadata = {
  title: "Tableau de bord",
};

/**
 * Tableau de bord. La page s'exécute sur le serveur et lit ses données sur le
 * backend avec fetchBackend.
 */
export default async function DashboardPage() {
  const [profile, assigned, projects] = await Promise.all([
    fetchBackend("/auth/profile"),
    // Tâches assignées à l'utilisateur, tous projets confondus.
    fetchBackend("/dashboard/assigned-tasks"),
    // Projets où il a des tâches assignées (avec ces tâches uniquement).
    fetchBackend("/dashboard/projects-with-tasks"),
  ]);

  // Token refusé par le backend (compte supprimé, base réinitialisée…) : reconnexion.
  if (!profile.success) redirect("/login");
  // Erreur du backend : affichée par la page d'erreur (app/(app)/error.tsx).
  if (!assigned.success) throw new Error(assigned.message);
  if (!projects.success) throw new Error(projects.message);

  const name = profile.data.user.name || profile.data.user.email;

  return (
    <div className="flex flex-col gap-10">
      <header className="flex flex-wrap items-center justify-between gap-6">
        <div className="flex flex-col gap-4">
          <h1 className="text-h4 text-grey-800">Tableau de bord</h1>
          <p className="text-body-l text-black">
            Bonjour {name}, voici un aperçu de vos projets et tâches
          </p>
        </div>
        <CreateProjectButton currentUserId={profile.data.user.id} />
      </header>

      <DashboardViews tasks={assigned.data.tasks} projects={projects.data.projects} />
    </div>
  );
}
