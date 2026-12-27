export const SUBJECTS = [
  "Accounting", "Biology", "Business Studies", "Chemistry", "Computer Science", "Economics",
  "English", "Geography", "History", "Islamic Studies", "Law", "Mathematics", "Medicine",
  "Physics", "Political Science", "Psychology", "Sociology", "Statistics", "Urdu", "General Knowledge",
];

export const LANGUAGES = [
  "English", "Urdu", "Hindi", "Arabic", "Bengali", "Punjabi", "Pashto", "Sindhi", "Tamil", "Telugu",
];

export const EDUCATION_LEVELS = [
  "Secondary school", "Higher secondary", "Undergraduate student", "Graduate", "Postgraduate",
];

export const STATUS_LABELS = {
  pending_review: "Waiting for review",
  open: "Finding a scribe",
  assigned: "Scribe confirmed",
  completed: "Completed",
  rejected: "Changes needed",
  cancelled: "Cancelled",
} as const;