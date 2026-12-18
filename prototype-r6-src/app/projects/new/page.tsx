import type { Metadata } from "next";
import { NewProjectScreen } from "@/components/screens/new-project-screen";

export const metadata: Metadata = { title: "Ide baru" };

export default function Page() {
  return <NewProjectScreen />;
}
