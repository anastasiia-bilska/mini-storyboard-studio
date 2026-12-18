import { z } from 'zod';

export const ShotSchema = z.object({
  n: z.int().min(1),
  duration: z.number(),
  characters: z.array(z.string()),
  extras: z.array(z.string()).default([]),
  action: z.string().trim().min(1),
  // Optional extras (ADR-006): a wrong value is dropped, it never costs a correction attempt.
  title: z.string().optional().catch(undefined),
  shot_type: z.enum(['wide', 'medium', 'close_up', 'insert']).optional().catch(undefined),
  setting: z.string().optional().catch(undefined),
  line: z.object({ speaker: z.string(), text: z.string().trim().min(1) }).nullable(),
});

export const LlmResponseSchema = z.object({ shots: z.array(ShotSchema).min(1) });

export type LlmShot = z.infer<typeof ShotSchema>;
