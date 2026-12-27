import type { STATUS_LABELS } from "./constants";

export type Role = "student" | "scribe" | "admin";
export type RequestStatus = keyof typeof STATUS_LABELS;

export type Profile = {
  id: string;
  role: Role;
  full_name: string;
  phone: string;
  city: string;
};

export type ScribeProfile = {
  user_id: string;
  subjects: string[];
  languages: string[];
  education_level: string;
  verification_status: "pending" | "verified" | "rejected";
};

export type Assignment = {
  request_id: string;
  scribe_id: string;
  kind: "primary" | "backup";
  status: "active" | "withdrawn" | "completed" | "released";
};

export type ExamRequest = {
  id: string;
  student_id: string;
  exam_name: string;
  subject: string;
  language: string;
  city: string;
  venue: string;
  starts_at: string;
  ends_at: string;
  support_needed: string;
  scribe_rules: string;
  status: RequestStatus;
  rejection_reason: string | null;
  student_confirmed_at: string | null;
  scribe_confirmed_at: string | null;
  updated_at: string;
  assignments?: Assignment[];
};

export type ActionState = {
  error?: string;
  ok?: string;
  fields?: Record<string, string>;
};