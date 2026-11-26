"use client";

import { Button } from "@/components/ui/Button";
import { TOKEN_COOKIE_NAME } from "@/lib/token";

/** Bouton « Se déconnecter » : suppression du cookie (max-age=0), puis retour à la connexion. */
export function LogoutButton() {
  function logout() {
    document.cookie = `${TOKEN_COOKIE_NAME}=; path=/; max-age=0`;
    // Rechargement complet volontaire (et non router.push) : il efface de la mémoire
    // du navigateur les données de l'utilisateur précédent (état React, cache du routeur).
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- voir ci-dessus
    window.location.assign("/login");
  }

  return (
    <Button variant="outline" onClick={logout}>
      Se déconnecter
    </Button>
  );
}
