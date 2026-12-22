import type { Metadata } from "next";
import { TeamScreen } from "@/components/bdpm/team-screen";

export const metadata: Metadata = {
  title: "Tim",
};

export default function Page() {
  return <TeamScreen />;
}
