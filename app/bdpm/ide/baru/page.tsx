import type { Metadata } from "next";
import { IntakeScreen } from "@/components/bdpm/intake-screen";

export const metadata: Metadata = {
  title: "Ide baru",
};

export default function Page() {
  return <IntakeScreen />;
}
