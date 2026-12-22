import type { Metadata } from "next";
import { IntakeScreen } from "@/components/bdpm/intake-screen";

export const metadata: Metadata = {
  title: "Ide baru",
};

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const dari = (await searchParams).dari;
  const parentId = typeof dari === "string" && dari.trim() ? dari.trim().slice(0, 200) : null;
  return <IntakeScreen parentId={parentId} />;
}
