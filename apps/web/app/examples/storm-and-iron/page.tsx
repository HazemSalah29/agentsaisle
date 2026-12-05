import type { Metadata } from "next";
import { StormAndIron } from "./StormAndIron";

export const metadata: Metadata = {
  title: "Storm and Iron · scroll film example · Agents Aisle",
  description:
    "A scroll-driven film-scene page built with Framer Motion and the design-motion-ui rules.",
  robots: { index: false },
};

// Embedded on the design-motion-ui skill page with ?embed=1: the site header and footer are hidden before first paint.
const embedScript = `try{if(location.search.indexOf("embed=1")>-1)document.documentElement.dataset.embed="1"}catch(e){}`;

export default function Page() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: embedScript }} />
      <StormAndIron />
    </>
  );
}
