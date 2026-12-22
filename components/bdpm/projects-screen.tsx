"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BdpmPage, LoadView, useLoad } from "@/components/bdpm/common";
import { EmptyState } from "@/components/bdpm/screen-state";
import { ProjectTracker } from "@/components/bdpm/project-tracker";
import { DeleteProjectButton } from "@/components/bdpm/project-actions";
import { EditIcon } from "@/components/bdpm/nav-icons";
import { PlusIcon } from "@/components/bdpm/ui-bits";
import { isOk, type ApiResult } from "@/lib/bdpm/api";
import { getBdpmApi } from "@/lib/bdpm/source";
import { canDeleteProject, canEditProject, projectHref } from "@/lib/bdpm/project-access";
import type { Actor, IdeaSummary } from "@/lib/bdpm/types";

/** Menu Proyek: daftar semua proyek + tombol Edit & Hapus per proyek. */
export function ProjectsScreen({ justDeleted = false }: { justDeleted?: boolean }) {
  const api = getBdpmApi();
  const router = useRouter();
  const [version, setVersion] = useState(0);
  const [notice, setNotice] = useState<string | null>(justDeleted ? "Proyek sudah dihapus." : null);

  const { state, reload } = useLoad(async (): Promise<ApiResult<{ ideas: IdeaSummary[]; actor: Actor }>> => {
    const [ideasRes, meRes] = await Promise.all([api.listIdeas(), api.me()]);
    if (!isOk(ideasRes)) return ideasRes;
    if (!isOk(meRes)) return meRes;
    return { status: "ok", ideas: ideasRes.ideas, actor: meRes.actor };
  }, `proyek-${version}`);

  return (
    <BdpmPage
      title="Proyek"
      subtitle="Semua proyek Corporate Development. Klik nama proyek untuk membuka detailnya."
      actions={
        <Link href="/bdpm/ide/baru" className="btn-accent">
          <PlusIcon className="h-4 w-4" /> Ide baru
        </Link>
      }
    >
      {notice ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800">
          {notice}
        </p>
      ) : null}
      <LoadView state={state} reload={reload}>
        {({ ideas, actor }) => {
          if (ideas.length === 0) {
            return (
              <EmptyState
                title="Belum ada proyek"
                description="Mulai dengan mencatat ide baru."
                action="Catat ide baru"
                onAction={() => router.push("/bdpm/ide/baru")}
                icon={<PlusIcon className="h-6 w-6" />}
              />
            );
          }
          const count = (fn: (i: IdeaSummary) => boolean) => ideas.filter(fn).length;
          const stats: [string, number][] = [
            ["Total", ideas.length],
            ["Berjalan", count((i) => i.status === "aktif" && !i.onHold)],
            ["Hold", count((i) => i.status === "aktif" && !!i.onHold)],
            ["Selesai", count((i) => i.status === "selesai")],
            ["Tidak dilanjutkan", count((i) => i.status === "tidak_dilanjutkan")],
          ];
          return (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {stats.map(([label, value]) => (
                  <div key={label} className="ocard flex flex-col gap-0.5 !py-3">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{label}</span>
                    <span className="text-2xl font-extrabold text-slate-900">{value}</span>
                  </div>
                ))}
              </div>
              <ProjectTracker
                ideas={ideas}
                title="Daftar proyek"
                rowActions={(idea) => (
                  <>
                    {canEditProject(idea, actor) ? (
                      <Link href={`${projectHref(idea.id)}?edit=1`} className="btn-line" aria-label={`Edit proyek ${idea.title}`} title="Edit proyek">
                        <EditIcon />
                      </Link>
                    ) : null}
                    {canDeleteProject(actor) ? (
                      <DeleteProjectButton
                        compact
                        ideaId={idea.id}
                        title={idea.title}
                        onDeleted={() => {
                          setNotice(`Proyek "${idea.title}" sudah dihapus.`);
                          setVersion((v) => v + 1);
                        }}
                      />
                    ) : null}
                  </>
                )}
              />
              {!canDeleteProject(actor) ? (
                <p className="text-xs text-muted-foreground">Tombol Hapus hanya muncul untuk atasan.</p>
              ) : null}
            </>
          );
        }}
      </LoadView>
    </BdpmPage>
  );
}
