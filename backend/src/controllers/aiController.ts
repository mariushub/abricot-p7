import { Request, Response } from "express";
import prisma from "../lib/prisma";
import { AuthRequest } from "../types";
import { hasProjectAccess } from "../utils/permissions";
import {
  sendSuccess,
  sendError,
  sendValidationError,
  sendServerError,
} from "../utils/response";

/*
 * Génération de tâches par l'IA (Gemini). La clé API reste sur le serveur :
 * le front n'appelle que cette route, jamais Gemini directement.
 */

const MAX_TASKS = 6;

const SYSTEM_PROMPT = `Tu es l'assistant de gestion de projet de l'application Abricot.
À partir de la demande de l'utilisateur, propose entre 3 et ${MAX_TASKS} tâches concrètes pour le projet.
Chaque tâche a un titre court (moins de 80 caractères), une description d'une ou deux phrases
et une date d'échéance au format AAAA-MM-JJ, postérieure à la date du jour, dans un ordre logique.
Ne propose pas une tâche qui existe déjà. Réponds en français.`;

/** Format JSON imposé à la réponse de Gemini. */
const RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    tasks: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string" },
          description: { type: "string" },
          dueDate: { type: "string", description: "Date au format AAAA-MM-JJ" },
        },
        required: ["title", "description", "dueDate"],
      },
    },
  },
  required: ["tasks"],
};

/** Tâche proposée par l'IA, pas encore enregistrée. */
interface GeneratedTask {
  title: string;
  description: string;
  /** Format AAAA-MM-JJ, comme un champ <input type="date">. */
  dueDate: string;
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

/** « 2026-11-19 » + 7 jours → « 2026-11-26 » */
function addDays(isoDay: string, days: number): string {
  const date = new Date(`${isoDay}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * La réponse de l'IA n'est jamais utilisée telle quelle : chaque tâche est
 * vérifiée, raccourcie si besoin, et une date invalide ou passée est remplacée.
 */
function toGeneratedTask(value: unknown, today: string): GeneratedTask | null {
  if (typeof value !== "object" || value === null) return null;
  const { title, description, dueDate } = value as Record<string, unknown>;
  if (typeof title !== "string" || title.trim().length < 2) return null;

  const cleanTitle = title.trim().slice(0, 200);
  const cleanDescription =
    typeof description === "string" && description.trim()
      ? description.trim()
      : cleanTitle;
  const isValidDate =
    typeof dueDate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(dueDate) &&
    !Number.isNaN(Date.parse(dueDate)) &&
    dueDate >= today;

  return {
    title: cleanTitle,
    description: cleanDescription.slice(0, 1000),
    dueDate: isValidDate ? (dueDate as string) : addDays(today, 7),
  };
}

/** Message affiché selon l'erreur renvoyée par Gemini. */
function geminiErrorMessage(status: number): string {
  if (status === 429)
    return "Le quota gratuit de l'IA est atteint. Réessayez dans une minute.";
  if (status === 503)
    return "Le service d'IA est surchargé. Réessayez dans quelques instants.";
  return "Le service d'IA a renvoyé une erreur. Réessayez.";
}

/**
 * Proposer des tâches à partir d'une demande en langage naturel.
 * Rien n'est enregistré : l'utilisateur choisit ensuite les tâches à ajouter
 * (création par POST /projects/:id/tasks).
 * POST /projects/:id/tasks/generate
 * @body { prompt: string } (5 à 500 caractères)
 */
export const generateTasks = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const projectId = req.params.id;
    const authReq = req as AuthRequest;

    if (!authReq.user) {
      sendError(res, "Utilisateur non authentifié", "UNAUTHORIZED", 401);
      return;
    }

    const prompt =
      typeof req.body.prompt === "string" ? req.body.prompt.trim() : "";
    if (prompt.length < 5 || prompt.length > 500) {
      sendValidationError(res, "Demande invalide", [
        {
          field: "prompt",
          message: "La demande doit contenir entre 5 et 500 caractères",
        },
      ]);
      return;
    }

    // Lue ici et non en haut du fichier : dotenv est chargé après les imports (index.ts).
    const apiKey = process.env.GEMINI_API_KEY;
    const model = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
    if (!apiKey) {
      sendError(
        res,
        "La génération par IA n'est pas configurée sur ce serveur.",
        "AI_NOT_CONFIGURED",
        500
      );
      return;
    }

    // Le projet donne du contexte à l'IA ; l'utilisateur doit en être membre.
    const hasAccess = await hasProjectAccess(authReq.user.id, projectId);
    if (!hasAccess) {
      sendError(res, "Accès refusé au projet", "FORBIDDEN", 403);
      return;
    }
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: { tasks: { select: { title: true } } },
    });
    if (!project) {
      sendError(res, "Projet non trouvé", "PROJECT_NOT_FOUND", 404);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const existingTitles =
      project.tasks.map((task) => `- ${task.title}`).join("\n") || "(aucune)";

    const geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Projet : ${project.name}\nDescription : ${project.description ?? ""}\nDate du jour : ${today}\nTâches existantes :\n${existingTitles}\n\nDemande : ${prompt}`,
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: "application/json",
            responseJsonSchema: RESPONSE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(30_000),
      }
    ).catch(() => null);

    if (!geminiResponse) {
      sendError(
        res,
        "Le service d'IA n'a pas répondu à temps. Réessayez.",
        "AI_TIMEOUT",
        504
      );
      return;
    }
    if (!geminiResponse.ok) {
      sendError(
        res,
        geminiErrorMessage(geminiResponse.status),
        "AI_ERROR",
        502
      );
      return;
    }

    try {
      const body = (await geminiResponse.json()) as GeminiResponse;
      const text = body.candidates?.[0]?.content?.parts
        ?.map((part) => part.text ?? "")
        .join("");
      const { tasks } = JSON.parse(text ?? "") as { tasks: unknown[] };
      const generatedTasks = tasks
        .map((task) => toGeneratedTask(task, today))
        .filter((task): task is GeneratedTask => task !== null)
        .slice(0, MAX_TASKS);
      if (generatedTasks.length === 0) throw new Error("Aucune tâche exploitable");

      sendSuccess(res, "Tâches proposées par l'IA", { tasks: generatedTasks });
    } catch {
      sendError(
        res,
        "L'IA n'a pas proposé de tâches exploitables. Reformulez votre demande.",
        "AI_INVALID_RESPONSE",
        502
      );
    }
  } catch (error) {
    console.error("Erreur lors de la génération de tâches:", error);
    sendServerError(res, "Erreur lors de la génération de tâches");
  }
};
