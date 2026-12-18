"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PageFrame } from "@/components/shell";
import { CharCount, DbGate, Field, FormError, SubmitButton, TEXTAREA } from "@/components/ui";
import { IDEA_ROLES, LIMITS } from "@/lib/rd/config";
import { can, createIdea, type IdeaInput } from "@/lib/rd/domain";
import { mutate, useActor } from "@/lib/rd/store";

/** Step 1 Ide masuk: only "Ide besar" + "Pengusul" (+ optional divisi). */
export function NewProjectScreen() {
  return (
    <PageFrame title="Ide baru" back={{ href: "/projects/", label: "Proyek" }}>
      <DbGate rows={3}>{() => <NewIdeaForm />}</DbGate>
    </PageFrame>
  );
}

function NewIdeaForm() {
  const router = useRouter();
  const actor = useActor();
  const allowed = can(actor, IDEA_ROLES);
  const [values, setValues] = useState<IdeaInput>({ bigIdea: "", proposer: "", division: "" });
  const [errors, setErrors] = useState<Partial<Record<keyof IdeaInput, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const update = (key: keyof IdeaInput, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setFormError(null);
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const res = mutate((db, act, now) => createIdea(db, act, values, now));
    if (!res.ok) {
      if (res.field) {
        setErrors({ [res.field]: res.error });
        document.getElementById(res.field)?.focus();
      } else setFormError(res.error);
      return;
    }
    router.push(`/projects/${res.value.id}/`);
  };

  return (
    <form noValidate onSubmit={submit} className="flex min-w-0 flex-col gap-4">
      <div className="ocard flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Langkah 1 dari 7</span>
          <h2 className="text-base font-bold">Ide masuk</h2>
          <p className="text-sm text-muted-foreground">Cukup tulis ide besarnya dan siapa pengusulnya. Detail dikumpulkan nanti saat wawancara.</p>
        </div>
        <Field label="Ide besar" id="bigIdea" error={errors.bigIdea} hint="Baris pertama jadi judul sementara.">
          <textarea
            id="bigIdea"
            className={TEXTAREA}
            value={values.bigIdea}
            aria-invalid={errors.bigIdea ? true : undefined}
            onChange={(e) => update("bigIdea", e.target.value)}
            placeholder="Contoh: Asisten AI untuk balas chat WhatsApp toko online klien"
          />
          <CharCount value={values.bigIdea} max={LIMITS.summary} />
        </Field>
        <Field label="Pengusul" id="proposer" error={errors.proposer}>
          <input
            id="proposer"
            type="text"
            className="field-input"
            value={values.proposer}
            aria-invalid={errors.proposer ? true : undefined}
            onChange={(e) => update("proposer", e.target.value)}
            placeholder="Nama yang mengusulkan"
          />
        </Field>
        <Field label="Divisi (opsional)" id="division">
          <input id="division" type="text" className="field-input" value={values.division} onChange={(e) => update("division", e.target.value)} />
        </Field>
      </div>
      {!allowed ? <p className="text-sm text-muted-foreground">Peranmu tidak bisa menambah ide.</p> : null}
      <FormError message={formError} />
      <div className="flex flex-wrap items-center gap-4">
        <SubmitButton label="Kirim ide" block={false} disabled={!allowed} />
        <Link href="/projects/" className="link">
          Batal
        </Link>
      </div>
    </form>
  );
}
