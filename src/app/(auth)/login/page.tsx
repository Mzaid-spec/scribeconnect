import type { Metadata } from "next";
import Link from "next/link";
import { logIn } from "@/app/actions";
import { ActionForm, Field, SubmitButton } from "@/components/form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const { confirmed } = await searchParams;
  return (
    <div className="mx-auto w-full max-w-md space-y-5">
      <h1>Log in</h1>
      {confirmed && <p className="note">If you opened the link from your email, you can now log in.</p>}
      <ActionForm action={logIn} className="panel space-y-5">
        <Field label="Email" name="email" type="email" autoComplete="email" />
        <Field label="Password" name="password" type="password" autoComplete="current-password" />
        <SubmitButton>Log in</SubmitButton>
      </ActionForm>
      <p>New here? <Link href="/signup" className="link">Create an account</Link></p>
    </div>
  );
}