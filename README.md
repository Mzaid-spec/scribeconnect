# ScribeConnect

ScribeConnect helps students who cannot write their own exam find a verified volunteer scribe, with a backup if the first one cancels.

## The problem
Students who are blind or have a hand injury may need someone to write their exam for them. Finding a suitable person is often informal, and a late cancellation can cost the student the exam.

## The solution
1. A **student** posts an exam: date, subject, language, venue and the help needed.
2. An **admin** approves it or asks for changes.
3. Verified **scribes** in the same city who know the subject and language, and are free at that time, are notified.
4. One scribe accepts the main place. Another can join as backup.
5. If the main scribe withdraws, the backup takes over. With no backup, the exam reopens and other matching scribes are alerted.
6. After the exam, the student and scribe both confirm that it took place.

## Core features
- Accounts with three roles and separate dashboards
- Matching by city, subject, language and availability
- Automatic backup, and protection against two scribes taking the same place
- Live in-app notifications and a progress timeline for each exam
- Scribe verification and request review by an admin
- Contact details shared only while a student and scribe are working together
- Built for accessibility: keyboard use, screen reader announcements, high contrast, a font made for low vision, dark mode and mobile layout

## Technology
Next.js, React, TypeScript and Tailwind CSS, with Supabase for login, the Postgres database and live updates.

| Table | Holds |
|---|---|
| `profiles` | Name, role, phone and city |
| `scribe_profiles` | Subjects, languages, education and verification |
| `exam_requests` | Each exam and its status |
| `assignments` | Main and backup scribes |
| `notifications` | In-app messages |
| `request_events` | The progress timeline |

Permissions are enforced in the database with Row Level Security. Status changes only happen through the functions in `supabase/migrations/003_functions.sql`.

## Set up
You need Node.js 20.9 or later and a free [Supabase](https://supabase.com) account.

1. Create a new Supabase project.
2. In its **SQL Editor**, run these files from `supabase/migrations`, one at a time and in order: `001_schema.sql`, `002_policies.sql`, `003_functions.sql`.
3. Copy `.env.example` to `.env.local`. Fill in the project URL, publishable key and secret key from the project's API settings. Keep the secret key private.
4. Install, create the test accounts and start the app:

```
npm install
npm run seed
npm run dev
```

Open http://localhost:3000. The seed script creates `admin@example.com`, `student@example.com`, `student2@example.com` and `scribe1@example.com` to `scribe3@example.com`. They share the `TEST_PASSWORD` that the script saves in `.env.local`.

To make your own account an admin, sign up, then run this in the SQL Editor:

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'you@example.com');
```

## Tests
| Command | Checks |
|---|---|
| `npm run test:db` | Workflow and permission rules, in a temporary local database |
| `npm run test:live` | The same workflow on your Supabase project with separate accounts |
| `npm run lint` and `npm run typecheck` | Code quality |

## Deploy
Import the repository in Vercel and add only `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Never add the secret key. Then, in Supabase's authentication URL settings, set the Site URL to the live address and add `https://your-address/auth/callback` as a redirect URL.

Supabase's built-in email service is limited, so public sign-up needs your own email provider, or email confirmation turned off.

## Known limits
- There is no password reset page yet.
- Notifications are in the app only, not by email or SMS.