import { z } from 'zod';

export const ShotSchema = z.object({
  n: z.int().min(1),
  duration: z.number(),
  characters: z.array(z.string()),
  extras: z.array(z.string()).default([]),
  action: z.string().trim().min(1),
  line: z.object({ speaker: z.string(), text: z.string().trim().min(1) }).nullable(),
});

export const LlmResponseSchema = z.object({ shots: z.array(ShotSchema).min(1) });

export type LlmShot = z.infer<typeof ShotSchema>;
