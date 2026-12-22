import { z } from "zod";

/**
 * The one Job format. Every source module maps its own data to this shape (plan v4 Phase 1).
 */
export const JobSchema = z.object({
  /** Stable ID: hash of the canonical URL, or of company + title when there is no URL. */
  id: z.string().min(1),
  title: z.string().min(1),
  company: z.string().min(1),
  url: z.url(),
  /** Location text as the ad writes it. Never used to remove a job. */
  locationText: z.string().default(""),
  remote: z.enum(["remote", "hybrid", "onsite", "unknown"]).default("unknown"),
  /** ISO country codes when the ad names them. */
  countries: z.array(z.string()).default([]),
  salary: z
    .object({
      min: z.number().optional(),
      max: z.number().optional(),
      currency: z.string().optional(),
      period: z.enum(["year", "month", "hour"]).optional(),
    })
    .optional(),
  tags: z.array(z.string()).default([]),
  description: z.string().default(""),
  postedAt: z.iso.datetime().optional(),
  /** Every source that listed this job, after dedupe. */
  sources: z.array(z.object({ name: z.string(), url: z.url() })).min(1),
  firstSeenAt: z.iso.datetime(),
});
export type Job = z.infer<typeof JobSchema>;

/**
 * Job status in the local state (plan v4 §5.5).
 * `applied` and `not_relevant` are set by the user and are final: a later run never
 * shows such a job as new again, not even as "Score updated".
 */
export const JOB_STATUSES = ["new", "seen", "applied", "not_relevant", "closed"] as const;
export const JobStatusSchema = z.enum(JOB_STATUSES);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export function isFinalStatus(status: JobStatus): boolean {
  return status === "applied" || status === "not_relevant";
}

/** Labels give facts about a job. Like warnings, they never change the score or the group. */
export const LabelSchema = z.object({
  code: z.enum(["remote-area", "part-time", "contract", "relocation-country"]),
  text: z.string(),
});
export type Label = z.infer<typeof LabelSchema>;

export const WarningSchema = z.object({
  code: z.enum([
    "chat-only-contact",
    "free-email-recruiter",
    "asks-for-payment",
    "not-on-company-site",
    "pay-too-high-vague-company",
  ]),
  text: z.string(),
});
export type Warning = z.infer<typeof WarningSchema>;

export const RequirementSchema = z.object({
  /** Key from the skill inventory, or "unmapped:<term>". */
  skill: z.string().min(1),
  level: z.enum(["must", "nice"]),
  quote: z.string().max(200),
});
export type Requirement = z.infer<typeof RequirementSchema>;

/**
 * The score of one job. There is no "drop" bucket: every job is either best or possible.
 * Warnings never change the score or the bucket.
 */
export const ScoreSchema = z.object({
  jobId: z.string(),
  score: z.number().int().min(0).max(100),
  bucket: z.enum(["best", "possible"]),
  mode: z.enum(["claude", "rule"]),
  why: z.string().default(""),
  warnings: z.array(WarningSchema).default([]),
  requirements: z.array(RequirementSchema).default([]),
});
export type Score = z.infer<typeof ScoreSchema>;

export function bucketFor(score: number, bestThreshold: number): Score["bucket"] {
  return score >= bestThreshold ? "best" : "possible";
}
