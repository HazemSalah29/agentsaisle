import type { Metadata } from "next";
import { StormAndIron } from "./StormAndIron";

export const metadata: Metadata = {
  title: "Storm and Iron · scroll film example · Agents Aisle",
  description:
    "A scroll-driven film-scene page built with Framer Motion and the design-motion-ui rules.",
  robots: { index: false },
};

export default function Page() {
  return <StormAndIron />;
}
