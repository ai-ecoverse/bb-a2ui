// What a tap turns into: the words the person reads in the thread, and the
// A2UI action that only the agent reads.

export interface SurfaceAction {
  name: string;
  surfaceId: string;
  sourceComponentId: string;
  timestamp: string;
  context: Record<string, unknown>;
  userMessage?: string;
}

const WORDS_LIMIT = 280;
export const CONTEXT_BYTES = 32 * 1024;

export function actionWords(action: SurfaceAction, label: string): string {
  const words = (action.userMessage ?? "").trim() || label.trim() || action.name;
  return words.length > WORDS_LIMIT ? `${words.slice(0, WORDS_LIMIT - 1)}…` : words;
}

export function actionForAgent(action: SurfaceAction): string {
  const { userMessage: _, ...rest } = action;
  return [
    "The user tapped a button on your A2UI surface. This is their answer, as if typed. The tap itself changed nothing.",
    JSON.stringify({ version: "1.0", action: rest }),
  ].join("\n");
}
