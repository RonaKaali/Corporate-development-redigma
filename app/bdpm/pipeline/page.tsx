import type { Metadata } from "next";
import { PipelineScreen } from "@/components/bdpm/pipeline-screen";

export const metadata: Metadata = {
  title: "Pipeline BD/PM",
};

export default function Page() {
  return <PipelineScreen />;
}
