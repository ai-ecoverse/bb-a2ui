import { defineRpcContract } from "@get-bb/plugin-sdk";
import { z } from "zod/v4";

const threadId = z.string().regex(/^thr_[a-z0-9]{4,40}$/);
const place = z.object({ threadId, messageId: z.string().min(1).max(200), index: z.number().int().min(0).max(999) }).strict();

export const targetSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("workspace"), environmentId: z.string(), path: z.string() }).strict(),
  z.object({ kind: z.literal("thread-storage"), threadId: z.string(), path: z.string() }).strict(),
]);
export type SurfaceTarget = z.infer<typeof targetSchema>;

const sentSchema = z.object({ component: z.string(), words: z.string(), at: z.number(), data: z.unknown().optional() }).strict();
export type Sent = z.infer<typeof sentSchema>;

export const rpcContract = defineRpcContract({
  /** What was already sent from a surface. */
  sent: { input: place, output: z.object({ sent: z.array(sentSchema) }).strict() },
  send: {
    input: z
      .object({
        place,
        label: z.string().max(400),
        data: z.unknown().optional(),
        action: z
          .object({
            name: z.string().min(1).max(200),
            surfaceId: z.string().min(1).max(200),
            sourceComponentId: z.string().min(1).max(200),
            timestamp: z.string().max(40),
            context: z.record(z.string(), z.unknown()),
            userMessage: z.string().max(4000).optional(),
          })
          .strict(),
      })
      .strict(),
    output: z.object({ delivery: z.enum(["sent", "queued", "archived"]), sent: sentSchema.nullable() }).strict(),
  },
  folder: { input: z.object({ threadId }).strict(), output: z.object({ environmentId: z.string().nullable() }).strict() },
  find: {
    input: z.object({ threadId, file: z.string().min(1).max(1000), source: z.enum(["workspace", "thread-storage"]) }).strict(),
    output: z.object({ target: targetSchema }).strict(),
  },
  read: {
    input: z.object({ target: targetSchema }).strict(),
    output: z.object({ text: z.string().nullable() }).strict(),
  },
});
