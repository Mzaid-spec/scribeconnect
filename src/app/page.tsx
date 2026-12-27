import Link from "next/link";
import { redirect } from "next/navigation";
import { Dictation } from "@/components/dictation";
import { Icon, type IconName } from "@/components/icon";
import { getProfile } from "@/lib/auth";

const STEPS: [IconName, string, string][] = [
  ["edit", "Post your exam", "Give the date, subject, language and what you need the scribe to do."],
  ["shield", "We check it", "An admin reviews the request, then alerts verified scribes who match."],
  ["users", "Scribes commit", "One takes the main place and another can stand by as backup."],
  ["check", "Sit your exam", "Afterwards you and your scribe both confirm that it took place."],
];

const HANDOVER: [IconName, string, string][] = [
  ["close", "Your scribe withdraws", "It can happen, even the night before."],
  ["swap", "The backup moves up", "They become your main scribe straight away."],
  ["bell", "You are told", "A message in the app, with their contact details on your exam page."],
];

export default async function Home() {
  const profile = await getProfile();
  if (profile) redirect(`/${profile.role}`);
  return (
    <div className="-mb-28 md:-mb-12">
      <section className="band band-top grid items-center gap-8 lg:grid-cols-[1fr_1.05fr] lg:gap-10">
        <div className="space-y-6">
          <h1 className="text-[clamp(2.4rem,1.5rem+3.4vw,4rem)]">You know the answers. We find someone to write them down.</h1>
          <p className="max-w-prose text-lg text-[#e3e7ff]">
            ScribeConnect matches students who cannot write their own exam, because of blindness, an
            injury or another reason, with verified volunteer scribes in their city.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link href="/signup?role=student" className="btn btn-mark">I need a scribe</Link>
            <Link href="/signup?role=scribe" className="btn btn-ghost">I want to volunteer</Link>
          </div>
        </div>
        <Dictation className="mx-auto max-w-xl" />
      </section>

      <section className="space-y-8 py-14">
        <h2 className="text-3xl">From request to exam day</h2>
        <ol className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(([icon, title, text]) => (
            <li key={title} className="flex gap-4 lg:block lg:space-y-3">
              <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-cobalt text-white"><Icon name={icon} className="size-7" /></span>
              <div><h3>{title}</h3><p className="text-muted">{text}</p></div>
            </li>
          ))}
        </ol>
      </section>

      <section className="band band-mark space-y-8">
        <h2 className="max-w-2xl text-3xl">A cancelled scribe should not mean a missed exam</h2>
        <ol className="grid gap-6 md:grid-cols-3">
          {HANDOVER.map(([icon, title, text]) => (
            <li key={title} className="flex gap-4">
              <Icon name={icon} className="mt-0.5 size-8" />
              <div><h3>{title}</h3><p>{text}</p></div>
            </li>
          ))}
        </ol>
        <p className="font-bold">No backup yet? The exam reopens and every matching scribe is alerted.</p>
      </section>

      <section className="grid gap-8 py-14 md:grid-cols-2">
        <div className="space-y-4">
          <h2 className="text-3xl">Lend your handwriting</h2>
          <p className="max-w-prose">
            Choose the subjects and languages you can write. An admin verifies you, then you see only
            exams in your city that fit, and never two at the same time.
          </p>
          <Link href="/signup?role=scribe" className="btn btn-main">Become a scribe</Link>
        </div>
        <div className="space-y-4">
          <h2 className="text-3xl">Private by default</h2>
          <p className="max-w-prose">
            Students never have to share medical details. Phone numbers are visible only to the student
            and scribes working together and to admins, and scribes and students stop seeing them once the exam is complete.
          </p>
        </div>
      </section>

      <footer className="band flex flex-wrap items-center justify-between gap-4">
        <p className="font-bold">ScribeConnect</p>
        <p className="text-[#e3e7ff]">A student project for Batch 20, Session 19</p>
      </footer>
    </div>
  );
}