import type { Metadata } from "next";
import { saveScribeProfile } from "@/app/actions";
import { Band } from "@/components/band";
import { ActionForm, ChoiceGroup, Field, SubmitButton } from "@/components/form";
import { requireProfile } from "@/lib/auth";
import { EDUCATION_LEVELS, LANGUAGES, SUBJECTS } from "@/lib/constants";
import { createClient } from "@/lib/supabase/server";
import type { ScribeProfile } from "@/lib/types";

export const metadata: Metadata = { title: "My profile" };

const choices = (list: string[]) => list.map((value) => ({ value, label: value }));

export default async function ScribeProfilePage() {
  const profile = await requireProfile("scribe");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("scribe_profiles").select("*").eq("user_id", profile.id).maybeSingle();
  if (error) throw new Error(error.message);
  const scribe = data as ScribeProfile | null;
  return (
    <div className="space-y-5">
      <Band
        title={scribe ? "My profile" : "Set up your scribe profile"}
        intro="We use this to match you with exams. Students see your name, phone number and education level only while you are helping them."
      />
      <ActionForm action={saveScribeProfile} className="panel max-w-2xl space-y-6">
        <Field label="Full name" name="full_name" autoComplete="name" defaultValue={profile.full_name} />
        <Field label="Phone number" name="phone" type="tel" autoComplete="tel" defaultValue={profile.phone} />
        <Field label="City" name="city" hint="You are matched with exams in this city, so check the spelling." defaultValue={profile.city} />
        <Field
          label="Education level" name="education_level" options={EDUCATION_LEVELS} defaultValue={scribe?.education_level}
          hint={scribe ? "Changing this means an admin checks your profile again." : undefined}
        />
        <ChoiceGroup
          legend="Subjects you can write" name="subjects" options={choices(SUBJECTS)} selected={scribe?.subjects}
          hint="Choose subjects whose terms and symbols you can write accurately."
        />
        <ChoiceGroup legend="Languages you can write" name="languages" options={choices(LANGUAGES)} selected={scribe?.languages} />
        <SubmitButton>{scribe ? "Save profile" : "Send for verification"}</SubmitButton>
      </ActionForm>
    </div>
  );
}