import { Dictation } from "@/components/dictation";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid items-center gap-10 lg:grid-cols-2">
      <div className="hidden space-y-6 rounded-3xl bg-cobalt p-8 text-white lg:block">
        <p className="text-3xl font-extrabold leading-tight">Your answers, in safe hands.</p>
        <Dictation />
      </div>
      {children}
    </div>
  );
}