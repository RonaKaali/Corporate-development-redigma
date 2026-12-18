import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectsScreen } from "@/components/screens/projects-screen";

export const metadata: Metadata = { title: "Proyek" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ProjectsScreen />
    </Suspense>
  );
}
