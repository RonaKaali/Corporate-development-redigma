"use client";

import { useState } from "react";
import type { ApiResult } from "@/lib/bdpm/api";
import { FormError, useSubmit } from "@/components/bdpm/common";
import { QuickForm, type FieldSpec, type FormValues } from "@/components/bdpm/quick-form";

/** Tombol Ubah dan Hapus untuk satu catatan di daftar (sprint, tugas, risiko, dan sejenisnya). */
export function RowTools({
  id,
  name,
  edit,
  onDelete,
  onDone,
}: {
  id: string;
  /** Nama catatan, untuk pembaca layar dan pertanyaan konfirmasi. */
  name: string;
  edit?: { fields: FieldSpec[]; onSubmit: (values: FormValues) => Promise<ApiResult<unknown>> };
  onDelete?: () => Promise<ApiResult<unknown>>;
  onDone: () => void;
}) {
  const [mode, setMode] = useState<"idle" | "edit" | "delete">("idle");
  const { busy, error, run, setError } = useSubmit();
  const close = () => {
    setMode("idle");
    setError(null);
  };

  if (mode === "edit" && edit) {
    return (
      <div className="flex flex-col gap-2" role="group" aria-label={`Ubah ${name}`}>
        <QuickForm
          prefix={`ubah-${id}`}
          fields={edit.fields}
          submitLabel="Simpan perubahan"
          reset={false}
          onSubmit={edit.onSubmit}
          onDone={() => {
            close();
            onDone();
          }}
        />
        <button type="button" className="link self-start text-sm" onClick={close}>Batal</button>
      </div>
    );
  }

  if (mode === "delete" && onDelete) {
    return (
      <div className="flex flex-col gap-2">
        <FormError message={error} />
        <span className="flex flex-wrap items-center gap-2 text-xs">
          Hapus &quot;{name}&quot;?
          <button
            type="button"
            className="btn-danger is-solid"
            disabled={busy}
            onClick={() =>
              void run(onDelete, () => {
                close();
                onDone();
              })
            }
          >
            {busy ? "Menghapus..." : "Ya, hapus"}
          </button>
          <button type="button" className="btn-line" disabled={busy} onClick={close}>Batal</button>
        </span>
      </div>
    );
  }

  return (
    <span className="flex flex-wrap gap-1.5">
      {edit ? <button type="button" className="chip text-xs" aria-label={`Ubah ${name}`} onClick={() => setMode("edit")}>Ubah</button> : null}
      {onDelete ? <button type="button" className="chip text-xs" aria-label={`Hapus ${name}`} onClick={() => setMode("delete")}>Hapus</button> : null}
    </span>
  );
}
