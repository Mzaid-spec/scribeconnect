import { z } from "zod";
import { EDUCATION_LEVELS, LANGUAGES, SUBJECTS } from "./constants";

const text = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min, min <= 2 ? `Enter ${label}.` : `Enter ${label} (at least ${min} characters).`)
    .max(max, `Use ${max} characters or fewer.`);

const oneOf = (list: string[], message: string) =>
  z.string().refine((value) => list.includes(value), message);

const phone = z.string().trim().regex(/^\+?[0-9 ()-]{7,30}$/, "Enter a valid phone number.");

export const loginSchema = z.object({
  email: z.email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const signupSchema = z.object({
  full_name: text("your full name", 2, 100),
  email: z.email("Enter a valid email address."),
  password: z.string().min(8, "Use at least 8 characters.").max(72, "Use 72 characters or fewer."),
  role: z.enum(["student", "scribe"], { error: "Choose how you will use ScribeConnect." }),
});

export const requestSchema = z
  .object({
    exam_name: text("the exam name", 3, 120),
    subject: oneOf(SUBJECTS, "Choose a subject."),
    language: oneOf(LANGUAGES, "Choose a language."),
    city: text("the city", 2, 80),
    venue: text("the venue", 3, 200),
    date: z.string().min(1, "Choose the exam date."),
    starts_at: z.iso.datetime({ error: "Enter the start time." }),
    ends_at: z.iso.datetime({ error: "Enter the end time." }),
    support_needed: text("what the scribe will do", 5, 1000),
    scribe_rules: z.string().trim().max(1000, "Use 1000 characters or fewer."),
  })
  .superRefine((value, ctx) => {
    const start = Date.parse(value.starts_at);
    const end = Date.parse(value.ends_at);
    if (start <= Date.now()) {
      ctx.addIssue({ code: "custom", path: ["date"], message: "The exam must be in the future." });
    }
    if (end <= start) {
      ctx.addIssue({ code: "custom", path: ["ends_at"], message: "The end time must be after the start time." });
    } else if (end - start > 12 * 3_600_000) {
      ctx.addIssue({ code: "custom", path: ["ends_at"], message: "The exam must last 12 hours or less." });
    }
  });

export const scribeProfileSchema = z.object({
  full_name: text("your full name", 2, 100),
  phone,
  city: text("your city", 2, 80),
  education_level: oneOf(EDUCATION_LEVELS, "Choose your education level."),
  subjects: z.array(oneOf(SUBJECTS, "Choose from the list.")).min(1, "Choose at least one subject."),
  languages: z.array(oneOf(LANGUAGES, "Choose from the list.")).min(1, "Choose at least one language."),
});

export const contactSchema = z.object({ full_name: text("your full name", 2, 100), phone });

export function fieldErrors(error: z.ZodError): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) fields[String(issue.path[0])] ??= issue.message;
  return fields;
}