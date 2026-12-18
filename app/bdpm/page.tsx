import type { Metadata } from "next";
import { DashboardScreen } from "@/components/bdpm/dashboard-screen";

export const metadata: Metadata = {
  title: "BD/PM Tracker",
};

export default function Page() {
  return <DashboardScreen />;
}
