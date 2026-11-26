import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { AccountForm } from "@/components/account/AccountForm";
import { LogoutButton } from "@/components/account/LogoutButton";
import { fetchBackend } from "@/lib/backend";
import { splitFullName } from "@/lib/user";
import type { User } from "@/types/api";

export const metadata: Metadata = {
  title: "Mon compte",
};

/**
 * Page « Mon compte » : informations de l'utilisateur et déconnexion. La page
 * s'exécute sur le serveur et lit le profil sur le backend avec fetchBackend.
 */
export default async function AccountPage() {
  const profile = await fetchBackend("/auth/profile");

  // Token refusé par le backend (compte supprimé, base réinitialisée…) : reconnexion.
  if (!profile.success) redirect("/login");

  const user: User = profile.data.user;
  const { firstName, lastName } = splitFullName(user.name);

  return (
    <section className="flex flex-col gap-10 rounded-[10px] border border-grey-200 bg-white px-6 py-10 md:px-14.75">
      <div className="flex flex-col gap-2">
        <h1 className="text-h5 text-grey-800">Mon compte</h1>
        <p className="text-body-m text-grey-600">{user.name ?? user.email}</p>
      </div>

      <AccountForm firstName={firstName} lastName={lastName} email={user.email} />
      <div className="border-t border-grey-200 pt-8">
        <LogoutButton />
      </div>
    </section>
  );
}
