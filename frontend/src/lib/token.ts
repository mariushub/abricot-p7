/*
 * Le token (JWT) renvoyé par le backend à la connexion, rangé dans un cookie.
 * Le navigateur envoie ce cookie avec chaque page : les pages serveur le lisent
 * avec fetchBackend (src/lib/backend.ts), les formulaires avec getToken.
 */

/** Nom du cookie : écrit à la connexion, lu par les pages et le proxy, supprimé à la déconnexion. */
export const TOKEN_COOKIE_NAME = "abricot_token";

/** Durée de vie du cookie : 7 jours, comme le token du backend (JWT_EXPIRES_IN). */
export const TOKEN_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/** Token lu dans le cookie, depuis le navigateur (« abricot_token=xxx; autre=… » → « xxx »). */
export function getToken(): string | undefined {
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(`${TOKEN_COOKIE_NAME}=`))
    ?.slice(TOKEN_COOKIE_NAME.length + 1);
}
