"use client";

import {
  createContext, startTransition, useActionState, useContext, useEffect, useId, useRef,
} from "react";
import type { ActionState } from "@/lib/types";
import { announce } from "./announcer";

const FormState = createContext<{ fields: Record<string, string>; pending: boolean }>({
  fields: {},
  pending: false,
});

type FormProps = {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  prepare?: (form: FormData) => void;
  className?: string;
  children: React.ReactNode;
};

/** Keeps answers after an error, announces the result and moves focus to the problem. */
export function ActionForm({ action, prepare, className = "space-y-5", children }: FormProps) {
  const [state, run, pending] = useActionState(async (previous: ActionState, data: FormData) => {
    const result = await action(previous, data);
    // Announced here because this form may be gone once the page refreshes.
    if (result.ok) announce(result.ok);
    return result;
  }, {});
  const form = useRef<HTMLFormElement>(null);
  const alert = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    if (!state.error) return;
    const invalid = form.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    (invalid ?? alert.current)?.focus();
  }, [state]);

  return (
    <FormState value={{ fields: state.fields ?? {}, pending }}>
      <form
        ref={form}
        noValidate
        className={className}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending) return;
          const submitter = (event.nativeEvent as SubmitEvent).submitter;
          const data = new FormData(event.currentTarget, submitter);
          prepare?.(data);
          startTransition(() => run(data));
        }}
      >
        <div aria-live="polite">
          {state.error && (
            <p ref={alert} tabIndex={-1} className="note note-bad font-bold text-bad">{state.error}</p>
          )}
        </div>
        {children}
      </form>
    </FormState>
  );
}

export function SubmitButton({
  children, look = "main", name, value,
}: { children: React.ReactNode; look?: "main" | "quiet" | "bad"; name?: string; value?: string }) {
  const { pending } = useContext(FormState);
  return (
    <button className={`btn btn-${look}`} disabled={pending} name={name} value={value}>
      {pending ? "Please wait…" : children}
    </button>
  );
}

function useField(name: string, hint?: string) {
  const id = useId();
  const error = useContext(FormState).fields[name];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return { id, error, props: { "aria-invalid": error ? true : undefined, "aria-describedby": describedBy } };
}

function Notes({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {hint && <p id={`${id}-hint`} className="text-muted">{hint}</p>}
      {error && <p id={`${id}-error`} className="font-bold text-bad">{error}</p>}
    </>
  );
}

type FieldProps = {
  label: string;
  name: string;
  hint?: string;
  options?: readonly string[];
  multiline?: boolean;
  optional?: boolean;
} & Omit<React.ComponentProps<"input">, "name">;

export function Field({ label, name, hint, options, multiline, optional, ...input }: FieldProps) {
  const { id, error, props } = useField(name, hint);
  const shared = { id, name, className: "input", "aria-required": !optional, ...props };
  const defaultValue = input.defaultValue ?? "";
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-bold">
        {label}{optional && <span className="font-normal text-muted"> (optional)</span>}
      </label>
      <Notes id={id} hint={hint} error={error} />
      {options ? (
        <select {...shared} defaultValue={defaultValue}>
          <option value="">Choose one</option>
          {options.map((option) => <option key={option}>{option}</option>)}
        </select>
      ) : multiline ? (
        <textarea {...shared} rows={4} defaultValue={defaultValue} />
      ) : (
        <input {...input} {...shared} />
      )}
    </div>
  );
}

export function ChoiceGroup({
  legend, name, hint, options, type = "checkbox", selected = [],
}: {
  legend: string;
  name: string;
  hint?: string;
  options: readonly { value: string; label: string }[];
  type?: "checkbox" | "radio";
  selected?: string[];
}) {
  const { id, error, props } = useField(name, hint);
  return (
    <fieldset className="space-y-1" aria-describedby={props["aria-describedby"]}>
      <legend className="font-bold">{legend}</legend>
      <Notes id={id} hint={hint} error={error} />
      <div className="grid gap-x-4 sm:grid-cols-2">
        {options.map((option, index) => (
          <label key={option.value} className="flex min-h-11 items-center gap-3 py-1">
            <input
              type={type} name={name} value={option.value}
              defaultChecked={selected.includes(option.value)}
              aria-invalid={index === 0 ? props["aria-invalid"] : undefined}
              className="size-5 shrink-0 accent-pen"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Confirmation({ name, children }: { name: string; children: React.ReactNode }) {
  const { id, error, props } = useField(name);
  return (
    <div>
      <Notes id={id} error={error} />
      <label className="flex min-h-11 items-start gap-3 py-2">
        <input type="checkbox" name={name} {...props} className="mt-1 size-5 shrink-0 accent-pen" />
        <span>{children}</span>
      </label>
    </div>
  );
}