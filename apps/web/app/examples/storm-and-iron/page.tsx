import type { Metadata } from "next";
import { PhotoFilm } from "./PhotoFilm";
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
      {/* With the photos in public/examples/storm-and-iron/film (git-ignored) the film kit plays them; otherwise the
          procedural 3D set below is shown. */}
      {process.env.NEXT_PUBLIC_STORM_PHOTOS ? <PhotoFilm /> : <StormAndIron />}
    </>
  );
}
