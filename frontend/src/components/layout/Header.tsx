import Link from "next/link";
import { Suspense } from "react";

import { AccountLink, AccountLinkView } from "@/components/layout/AccountLink";
import { MainNavigation, MainNavigationView } from "@/components/layout/MainNavigation";
import { Logo } from "@/components/ui/Logo";
import { fetchBackend } from "@/lib/backend";
import { getUserInitials } from "@/lib/user";

/**
 * Pastille du compte avec les initiales de l'utilisateur, lues sur le backend.
 * La page affichée demande aussi le profil : Next ne fait qu'un seul appel pour
 * deux fetch identiques dans le même rendu.
 */
async function CurrentAccountLink() {
  // Backend injoignable : la pastille reste vide, la page affiche l'erreur.
  const profile = await fetchBackend("/auth/profile").catch(() => null);

  return <AccountLink initials={profile?.success ? getUserInitials(profile.data.user) : null} />;
}

/** En-tête des pages connectées : logo, navigation principale et accès au compte. */
export function Header() {
  return (
    <header className="bg-white shadow-[0_4px_12px_rgb(0_0_0/0.02)]">
      <div className="flex items-center justify-between gap-4 px-4 py-2 md:px-10 xl:px-25">
        <Link href="/dashboard" className="shrink-0 rounded-sm">
          <Logo
            label="Abricot, tableau de bord"
            className="h-auto w-24 text-brand-dark lg:w-36.75"
          />
        </Link>

        {/*
          La page active est lue dans l'URL. Sur les routes dynamiques
          (/projects/[id]), elle n'est connue qu'à la requête : Suspense permet
          de pré-rendre l'en-tête avec une navigation sans élément actif.
        */}
        <Suspense fallback={<MainNavigationView pathname={null} />}>
          <MainNavigation />
        </Suspense>

        {/* Même raison, et le profil est lu à la requête (cookie). */}
        <Suspense fallback={<AccountLinkView initials={null} isActive={false} />}>
          <CurrentAccountLink />
        </Suspense>
      </div>
    </header>
  );
}
