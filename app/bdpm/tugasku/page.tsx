import type { Metadata } from "next";
import { MyWorkScreen } from "@/components/bdpm/my-work-screen";

export const metadata: Metadata = {
  title: "Tugasku",
};

export default function Page() {
  return <MyWorkScreen />;
}
