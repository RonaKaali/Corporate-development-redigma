import type { ReactNode } from "react";
import { BdpmFrame } from "@/components/bdpm/frame";

export default function LoginLayout({ children }: { children: ReactNode }) {
  return <BdpmFrame>{children}</BdpmFrame>;
}
