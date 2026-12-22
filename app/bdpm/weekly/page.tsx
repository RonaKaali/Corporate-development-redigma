import type { Metadata } from "next";
import { WeeklyScreen } from "@/components/bdpm/weekly-screen";

export const metadata: Metadata = {
  title: "Weekly follow-up",
};

export default function Page() {
  return <WeeklyScreen />;
}
