import type { Metadata } from "next";
import { CalendarScreen } from "@/components/bdpm/calendar-screen";

export const metadata: Metadata = {
  title: "Kalender",
};

export default function Page() {
  return <CalendarScreen />;
}
