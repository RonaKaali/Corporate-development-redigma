import type { Metadata } from "next";
import { IdeaDetailScreen } from "@/components/bdpm/idea-detail-screen";

export const metadata: Metadata = {
  title: "Detail proyek",
};

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const { edit } = await searchParams;
  return <IdeaDetailScreen id={id} startEditing={edit === "1"} />;
}
