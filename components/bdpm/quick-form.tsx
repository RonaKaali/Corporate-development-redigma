"use client";

import { useState, type FormEvent } from "react";
import { isOk, type ApiResult } from "@/lib/bdpm/api";
import { errorMessage, issueMessage } from "@/lib/bdpm/messages";
import { Field, FormError, SubmitButton } from "@/components/bdpm/common";

export type FieldSpec = {
  name: string;
  label: string;
  kind?: "text" | "textarea" | "date" | "month" | "rp" | "select" | "int" | "monday";
  options?: { value: string; label: string }[];
  required?: boolean;
  hint?: string;
  initial?: string;
  signed?: boolean;
};

export type FormValues = Record<string, string>;

function initialValues(fields: FieldSpec[]): FormValues {
  return Object.fromEntries(fields.map((field) => [field.name, field.initial ?? field.options?.[0]?.value ?? ""]));
}

/** Client checks before the request. Server `invalid` issues are mapped back by `path`. */
export function validate(fields: FieldSpec[], values: FormValues): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const field of fields) {
    const value = (values[field.name] ?? "").trim();
    if (field.required && !value) {
      errors[field.name] = `${field.label} wajib diisi`;
    } else if (field.kind === "rp" && value) {
      const pattern = field.signed ? /^-?[\d.\s]+$/ : /^[\d.\s]+$/;
      if (!pattern.test(value)) errors[field.name] = `${field.label} harus angka rupiah`;
    } else if (field.kind === "int" && value) {
      const pattern = field.signed ? /^-?\d+$/ : /^\d+$/;
      if (!pattern.test(value)) {
        errors[field.name] = field.signed
          ? `${field.label} harus bilangan bulat`
          : `${field.label} harus bilangan bulat, 0 atau lebih`;
      }
    } else if (field.kind === "monday" && value) {
      const isMonday = new Date(`${value}T00:00:00Z`).getUTCDay() === 1;
      if (!isMonday) {
        errors[field.name] = `${field.label} harus hari Senin`;
      }
    }
  }
  return errors;
}

/** Small add/edit form driven by a field list. `prefix` keeps input ids unique per page. */
export function QuickForm({
  prefix,
  fields,
  submitLabel,
  onSubmit,
  onDone,
  reset = true,
}: {
  prefix: string;
  fields: FieldSpec[];
  submitLabel: string;
  onSubmit: (values: FormValues) => Promise<ApiResult<unknown>>;
  onDone: () => void;
  reset?: boolean;
}) {
  const [values, setValues] = useState<FormValues>(() => initialValues(fields));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaved(false);
    setFormError(null);
    const found = validate(fields, values);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    try {
      const res = await onSubmit(values);
      if (isOk(res)) {
        if (reset) setValues(initialValues(fields));
        setSaved(true);
        onDone();
        return;
      }
      if (res.status === "invalid") {
        const mapped: Record<string, string> = {};
        const rest: string[] = [];
        for (const issue of res.issues) {
          if (fields.some((field) => field.name === issue.path)) mapped[issue.path] = issueMessage(issue);
          else rest.push(issueMessage(issue));
        }
        setErrors(mapped);
        setFormError(rest.length ? `Data belum valid: ${rest.join("; ")}` : null);
      } else {
        setFormError(errorMessage(res));
      }
    } catch {
      setFormError(errorMessage({ status: "error" }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-3 border-t border-border pt-3">
      {fields.map((field) => {
        const id = `${prefix}-${field.name}`;
        const value = values[field.name] ?? "";
        const set = (next: string) => setValues((prev) => ({ ...prev, [field.name]: next }));
        const common = {
          id,
          className: "field-input",
          value,
          "aria-invalid": errors[field.name] ? true : undefined,
        };
        const inputType = field.kind === "monday" ? "date" : field.kind === "date" || field.kind === "month" ? field.kind : "text";

        return (
          <Field key={field.name} id={id} label={field.required ? field.label : `${field.label} (opsional)`} hint={field.hint} error={errors[field.name]}>
            {field.kind === "textarea" ? (
              <textarea {...common} rows={3} onChange={(e) => set(e.target.value)} />
            ) : field.kind === "select" ? (
              <select {...common} onChange={(e) => set(e.target.value)}>
                {(field.options ?? []).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                {...common}
                type={inputType}
                inputMode={field.kind === "rp" || field.kind === "int" ? "numeric" : undefined}
                onChange={(e) => set(e.target.value)}
              />
            )}
          </Field>
        );
      })}
      <FormError message={formError} />
      {saved ? (
        <p className="text-sm font-semibold text-link" role="status">
          Tersimpan.
        </p>
      ) : null}
      <SubmitButton busy={busy} label={submitLabel} />
    </form>
  );
}

/** Read-only label/value list. Empty values show "-". Long text wraps. */
export function ReadList({ items }: { items: [string, string | number | null | undefined][] }) {
  return (
    <dl className="grid min-w-0 gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
      {items.map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
          <dd className="whitespace-pre-wrap break-words">{value === null || value === undefined || value === "" ? "-" : value}</dd>
        </div>
      ))}
    </dl>
  );
}
