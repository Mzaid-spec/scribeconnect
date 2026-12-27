// Creates the test accounts. Safe to run again: npm run seed
import { ACCOUNTS, service, signIn, testPassword, type AccountName } from "./supabase";

async function main() {
  const password = testPassword();
  const { data, error } = await service.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;

  for (const account of Object.values(ACCOUNTS)) {
    const existing = data.users.find((user) => user.email === account.email);
    const result = existing
      ? await service.auth.admin.updateUserById(existing.id, { password })
      : await service.auth.admin.createUser({
          email: account.email,
          password,
          email_confirm: true,
          user_metadata: { full_name: account.name, role: account.role },
        });
    if (result.error) throw result.error;
    const update = await service
      .from("profiles")
      .update({ role: account.role, full_name: account.name, phone: "555 0100", city: "Lahore" })
      .eq("id", result.data.user!.id);
    if (update.error) throw update.error;
    console.log(`${existing ? "Updated" : "Created"} ${account.email} (${account.role})`);
  }

  const admin = await signIn("admin");
  for (const name of ["scribe1", "scribe2", "scribe3"] satisfies AccountName[]) {
    const scribe = await signIn(name);
    const saved = await scribe.db.rpc("save_scribe_profile", {
      p_full_name: ACCOUNTS[name].name,
      p_phone: "555 0100",
      p_city: "Lahore",
      p_subjects: ["Economics", "Mathematics", "English"],
      p_languages: ["English", "Urdu"],
      p_education_level: "Graduate",
    });
    if (saved.error) throw saved.error;
    const { data: profile } = await scribe.db
      .from("scribe_profiles").select("verification_status").eq("user_id", scribe.id).single();
    // scribe3 stays unverified, so there is someone to verify in the demo.
    if (name !== "scribe3" && profile?.verification_status !== "verified") {
      const verified = await admin.db.rpc("verify_scribe", { p_scribe: scribe.id, p_verify: true });
      if (verified.error) throw verified.error;
    }
  }
  console.log("Done. All test accounts use TEST_PASSWORD from .env.local.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});