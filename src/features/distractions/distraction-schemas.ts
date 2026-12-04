import { z } from "zod";
import { transitionFocusSchema } from "@/features/focus/focus-schemas";

export const DISTRACTION_TYPES = {
  PHONE: "Phone", YOUTUBE: "YouTube", CHATGPT_RESEARCH: "ChatGPT / research",
  RANDOM_THOUGHT: "Random thought", TIRED: "Tired", SOCIAL_MEDIA: "Social media", OTHER: "Other",
} as const;
export const distractionTypeSchema = z.enum(Object.keys(DISTRACTION_TYPES) as [keyof typeof DISTRACTION_TYPES, ...(keyof typeof DISTRACTION_TYPES)[]]);
export const createDistractionSchema = z.strictObject({
  focus: transitionFocusSchema,
  requestId: z.uuid(),
  type: distractionTypeSchema,
  note: z.string().trim().max(500, "Keep the note to 500 characters.").default("").transform(value => value || null),
});
export type DistractionInput = z.input<typeof createDistractionSchema>;
export type CaptureActionResult = { ok: true; id: string; message: string } | { ok: false; message: string; uncertain?: boolean };
