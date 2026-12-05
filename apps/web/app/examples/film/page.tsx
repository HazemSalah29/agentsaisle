import type { Metadata } from "next";
import { FilmDemo } from "./FilmDemo";

export const metadata: Metadata = {
  title: "Scroll film example · Agents Aisle",
  description: "A cinematic scroll film built with the design-motion-ui film kit and original art.",
  robots: { index: false },
};

// Embedded on the design-motion-ui skill page with ?embed=1: the site header and footer are hidden before first paint.
const embedScript = `try{if(location.search.indexOf("embed=1")>-1)document.documentElement.dataset.embed="1"}catch(e){}`;

export default function Page() {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: embedScript }} />
      <FilmDemo />
    </>
  );
}
