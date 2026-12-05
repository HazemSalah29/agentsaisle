import type { Metadata } from "next";
import { MotionExample } from "./MotionExample";

export const metadata: Metadata = {
  title: "UI motion example · Agents Aisle",
  description: "A live page that follows the design-motion-ui rules, built with Framer Motion.",
  robots: { index: false },
};

// Embedded on the design-motion-ui skill page with ?embed=1: the site header and footer are hidden before first paint.
const embedScript = `try{if(location.search.indexOf("embed=1")>-1)document.documentElement.dataset.embed="1"}catch(e){}`;

export default function Page() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: embedScript }} />
      <MotionExample />
    </>
  );
}
