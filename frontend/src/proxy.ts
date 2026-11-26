import { NextResponse, type NextRequest } from "next/server";

import { TOKEN_COOKIE_NAME } from "@/lib/token";

/** Pages accessibles sans être connecté. Toutes les autres sont protégées. */
const AUTH_PAGES = ["/login", "/register"];

/**
 * Vrai si le token est expiré (champ `exp` du JWT) ou illisible. La signature
 * n'est pas vérifiée ici : seul le backend, qui détient la clé secrète, peut le faire.
 */
function isTokenExpired(token: string): boolean {
  try {
    const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString("utf8"));
    return typeof payload.exp !== "number" || payload.exp * 1000 <= Date.now();
  } catch {
    return true;
  }
}

/**
 * Contrôle d'accès exécuté avant chaque requête de page.
 * - Sans token valide, une page protégée redirige vers /login.
 * - Un utilisateur déjà connecté qui ouvre /login ou /register est renvoyé
 *   vers le tableau de bord.
 * Le proxy ne vérifie que la présence et la date d'expiration du token : sa
 * signature est vérifiée par le backend, à chaque appel.
 */
export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(TOKEN_COOKIE_NAME)?.value;
  const hasUsableToken = token !== undefined && !isTokenExpired(token);
  const isAuthPage = AUTH_PAGES.includes(pathname);

  if (!isAuthPage) {
    if (hasUsableToken) return NextResponse.next();
    const response = NextResponse.redirect(new URL("/login", request.url));
    if (token) response.cookies.delete(TOKEN_COOKIE_NAME); // token expiré : on le supprime
    return response;
  }

  if (!hasUsableToken) return NextResponse.next();

  // Page de connexion avec un token non expiré : on demande au backend s'il est
  // toujours accepté (il peut avoir été invalidé, par exemple si l'utilisateur
  // a été supprimé). Sinon, on supprime le cookie et on affiche la page :
  // cela évite une boucle /login ↔ /dashboard.
  if (await isTokenAcceptedByBackend(token)) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }
  const response = NextResponse.next();
  response.cookies.delete(TOKEN_COOKIE_NAME);
  return response;
}

async function isTokenAcceptedByBackend(token: string): Promise<boolean> {
  try {
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/auth/profile`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    return response.ok;
  } catch {
    return false;
  }
}

export const config = {
  // Le proxy ne s'exécute que sur les pages, pas sur les fichiers statiques.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
