import type { SkillDemoVideo } from "@agentsaisle/registry-schema";
import { previewSrc } from "../lib/links";

/** "0:40" for 40.2 seconds. Pure. */
export const clock = (seconds: number): string => {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/**
 * A sample video made with a skill: a vertical player with a poster. It never autoplays and loads nothing until the
 * visitor presses play, so a page of nine of them stays light. `compact` drops the caption (for lists).
 */
export function VideoDemo({
  skill,
  video,
  compact = false,
}: {
  skill: string;
  video: SkillDemoVideo;
  compact?: boolean;
}) {
  const src = previewSrc(skill, video.file);
  return (
    <figure className="min-w-0">
      <div className="mx-auto aspect-[9/16] w-full max-w-[16rem] overflow-hidden border border-line-strong bg-bg-sunken">
        <video
          controls
          playsInline
          preload="none"
          poster={previewSrc(skill, video.poster)}
          aria-label={video.alt}
          className="h-full w-full object-contain"
        >
          <source src={src} type="video/mp4" />
          <a href={src}>Download the sample video ({clock(video.seconds)})</a>
        </video>
      </div>
      <figcaption className="mx-auto mt-3 max-w-[16rem] text-sm text-muted sm:max-w-none">
        <span className="hud-label text-accent-ink">Sample · {clock(video.seconds)}</span>
        {!compact && <span className="mt-1 block max-w-prose">{video.caption}</span>}
      </figcaption>
    </figure>
  );
}
