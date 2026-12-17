import { z } from "zod";
export const hrRoles = ["company_admin", "super_admin", "hr_manager"] as const;
export const canManageHR = (user: { roles: string[] }) =>
  hrRoles.some((role) => user.roles.includes(role));
export const workflows = {
  hiring: ["applied", "interview", "offer", "hired", "declined"],
  contract: ["draft", "signed", "renewal", "ended"],
  onboarding: ["planned", "active", "done"],
  document: ["requested", "received", "verified", "expired"],
  training: ["planned", "active", "certified", "done"],
  review: ["planned", "meeting", "followup", "done"],
  equipment: ["reserved", "assigned", "returned"],
  exit: ["planned", "handover", "done"],
} as const;
export type Kind = keyof typeof workflows;
export const kinds = Object.keys(workflows) as Kind[];
export const isClosed = (stage: string) =>
  [
    "hired",
    "declined",
    "ended",
    "expired",
    "done",
    "returned",
    "certified",
  ].includes(stage);
export const recordSchema = z
  .object({
    id: z.string().uuid().optional(),
    revision: z.number().int().positive().optional(),
    kind: z.enum(kinds),
    employeeId: z.string().uuid().nullable(),
    title: z.string().trim().min(2).max(140),
    detail: z.string().trim().min(1).max(140),
    stage: z.string().max(30),
    start: z.iso.date(),
    due: z.iso.date().nullable(),
    notes: z.string().trim().max(2400),
    archived: z.boolean(),
    steps: z
      .array(
        z
          .object({
            text: z.string().trim().min(1).max(150),
            done: z.boolean(),
          })
          .strict(),
      )
      .max(30),
  })
  .strict()
  .refine((v) => Boolean(v.id) === Boolean(v.revision) && (v.id || !v.archived))
  .refine((v) => (v.kind === "hiring" ? !v.employeeId : !!v.employeeId))
  .refine((v) => (workflows[v.kind] as readonly string[]).includes(v.stage))
  .refine((v) => v.start >= "1900-01-01" && (!v.due || v.due >= v.start))
  .refine((v) => v.stage !== "done" || v.steps.every((s) => s.done));
export type HRInput = z.infer<typeof recordSchema>;
export type HRRecord = HRInput & { id: string; revision: number };
export type HRData = {
  people: {
    id: string;
    fullName: string;
    employeeNumber: string;
    jobTitle: string | null;
    branch: { name: string };
    department: { name: string } | null;
    startDate: string;
  }[];
  records: HRRecord[];
};
export type HREvent = {
  createdAt: string;
  actor: { fullName: string } | null;
  after: { stage: string; revision: number; archived: boolean };
};
export function deadline(r: HRInput, today: string) {
  if (!r.due || r.archived || isClosed(r.stage)) return "none";
  const days = (Date.parse(r.due) - Date.parse(today)) / 86400000;
  return days < 0 ? "late" : days <= 30 ? "soon" : "later";
}
