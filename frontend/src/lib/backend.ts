import { cookies } from "next/headers";

import { TOKEN_COOKIE_NAME } from "@/lib/token";

/**
 * Lit une route du backend (GET) depuis une page serveur, avec le token du
 * cookie. Renvoie la réponse du backend : { success, message, data }.
 */
export async function fetchBackend(path: string) {
  const token = (await cookies()).get(TOKEN_COOKIE_NAME)?.value;
  const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return response.json();
}
