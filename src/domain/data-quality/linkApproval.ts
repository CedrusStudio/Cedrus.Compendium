import { z } from "zod";

const digest = z.string().regex(/^[a-f0-9]{64}$/u);
const approval = z.strictObject({
  decision: z.literal("approved"), reviewer: z.string().trim().min(1), evidence: z.string().trim().min(1),
});

/** The link command and the recorded attempt must preserve the same decision. */
export const linkApprovalSchema = z.strictObject({
  planHash: digest, targetHash: digest, direction: z.enum(["apply", "rollback"]),
  content: approval, application: approval,
});
