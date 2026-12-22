import type { Metadata } from "next";
import { IdeaDetailScreen } from "@/components/bdpm/idea-detail-screen";
import { isDetailTab } from "@/lib/bdpm/ops";

export const metadata: Metadata = {
  title: "Detail proyek",
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string; tab?: string; fokus?: string }>;
}) {
  const { id } = await params;
  const { edit, tab, fokus } = await searchParams;
  return (
    <IdeaDetailScreen
      id={id}
      startEditing={edit === "1"}
      initialTab={isDetailTab(tab) ? tab : "ringkasan"}
      focusId={fokus && /^wp-[a-z-]+$/.test(fokus) ? fokus : undefined}
    />
  );
}
