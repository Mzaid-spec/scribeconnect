import type { Metadata } from "next";
import { Band } from "@/components/band";
import { RequestForm } from "@/components/request-form";
import { requireProfile } from "@/lib/auth";

export const metadata: Metadata = { title: "Request a scribe" };

export default async function NewRequestPage() {
  await requireProfile("student");
  return (
    <div className="space-y-5">
      <Band title="Request a scribe" intro="An admin checks each request before scribes can see it. You can edit it until then." />
      <RequestForm />
    </div>
  );
}