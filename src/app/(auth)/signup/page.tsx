import type { Metadata } from "next";
import Link from "next/link";
import { signUp } from "@/app/actions";
import { ActionForm, ChoiceGroup, Field, SubmitButton } from "@/components/form";

export const metadata: Metadata = { title: "Sign up" };

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const { role } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-md space-y-5">
      <h1>Create your account</h1>
      <ActionForm action={signUp} className="panel space-y-5">
        <ChoiceGroup
          legend="How will you use ScribeConnect?" name="role" type="radio"
          selected={typeof role === "string" ? [role] : []}
          options={[
            { value: "student", label: "I need a scribe" },
            { value: "scribe", label: "I want to volunteer" },
          ]}
        />
        <Field label="Full name" name="full_name" autoComplete="name" />
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="new-password" hint="At least 8 characters" />
        <SubmitButton>Create account</SubmitButton>
      </ActionForm>
      <p>Already have an account? <Link href="/login" className="link">Log in</Link></p>
    </div>
  );
}