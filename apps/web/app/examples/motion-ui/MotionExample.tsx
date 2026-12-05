"use client";

import { AnimatePresence, MotionConfig, m } from "framer-motion";
import { useState } from "react";
import {
  PERSONALITIES,
  staggerDelay,
  type Personality,
  type Tokens,
} from "../../../lib/motion-demo";

const NAMES = Object.keys(PERSONALITIES) as Personality[];
const ITEMS = [
  { title: "Invoice paid", body: "Acme Studio, just now" },
  { title: "New teammate", body: "Rana joined the project" },
  { title: "Export ready", body: "Q3 report, 2.4 MB" },
  { title: "Comment added", body: "Sam on the pricing page" },
];
const sec = (ms: number) => ms / 1000;

function Section({
  n,
  title,
  rule,
  children,
}: {
  n: string;
  title: string;
  rule: string;
  children: React.ReactNode;
}) {
  return (
    <section className="border-b border-line p-6 sm:p-8">
      <p className="hud-label text-accent-ink">Principle {n}</p>
      <h2 className="mt-1 text-2xl">{title}</h2>
      <p className="mt-2 max-w-2xl text-sm text-muted">{rule}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

const btn =
  "hud-label border border-line-strong px-4 py-3 hover:bg-invert-bg hover:text-invert-fg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";

/** A press shrinks to 0.96 fast and comes back: feedback without a delay. */
function PressButton({
  t,
  children,
  onClick,
}: {
  t: Tokens;
  children: React.ReactNode;
  onClick?: () => void;
}) {
  return (
    <m.button
      type="button"
      onClick={onClick}
      whileTap={{ scale: 0.96 }}
      transition={{ duration: sec(t.dur.instant), ease: t.exit }}
      className={`${btn} bg-invert-bg text-invert-fg`}
    >
      {children}
    </m.button>
  );
}

function List({ t, choreographed, run }: { t: Tokens; choreographed: boolean; run: number }) {
  return (
    <ul key={run} className="grid gap-3 sm:grid-cols-2">
      {ITEMS.map((it, i) => (
        <m.li
          key={it.title}
          initial={choreographed ? { opacity: 0, y: t.travel } : { opacity: 0 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            choreographed
              ? {
                  duration: sec(t.dur.slow),
                  delay: staggerDelay(t, i, ITEMS.length),
                  ease: t.enter,
                }
              : { duration: 0.9, ease: "linear" }
          }
          className="border border-line bg-bg-raised p-4"
        >
          <b className="block">{it.title}</b>
          <span className="text-sm text-muted">{it.body}</span>
        </m.li>
      ))}
    </ul>
  );
}

export function MotionExample() {
  const [name, setName] = useState<Personality>("calm");
  const [reduced, setReduced] = useState(false);
  const [good, setGood] = useState(true);
  const [run, setRun] = useState(0);
  const [toast, setToast] = useState(false);
  const [dialog, setDialog] = useState(false);
  const t = PERSONALITIES[name];

  return (
    <MotionConfig reducedMotion={reduced ? "always" : "user"}>
      <div>
        <header className="border-b border-line p-6 sm:p-8">
          <p className="hud-label text-muted">design-motion-ui · live example</p>
          <h1 className="mt-1 text-3xl">Motion that explains change</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Every duration and curve on this page comes from one token set. Change the personality
            and everything changes together.
          </p>
          <div
            className="mt-5 flex flex-wrap items-center gap-2"
            role="group"
            aria-label="Personality"
          >
            {NAMES.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={n === name}
                onClick={() => {
                  setName(n);
                  setRun((r) => r + 1);
                }}
                className={`${btn} ${n === name ? "bg-invert-bg text-invert-fg" : ""}`}
              >
                {n}
              </button>
            ))}
            <label className="hud-label ml-2 flex items-center gap-2 text-muted">
              <input
                type="checkbox"
                checked={reduced}
                onChange={(e) => setReduced(e.target.checked)}
              />
              Simulate reduced motion
            </label>
          </div>
          <dl className="hud-label mt-5 grid grid-cols-2 gap-x-6 gap-y-1 text-muted sm:grid-cols-4">
            <div>base {t.dur.base} ms</div>
            <div>fast {t.dur.fast} ms</div>
            <div>stagger {t.stagger} ms</div>
            <div>travel {t.travel} px</div>
          </dl>
        </header>

        <Section
          n="01"
          title="Lead, then follow"
          rule="Items arrive one after another with a short, capped stagger and the same direction. The eye is led through the group instead of hit by it."
        >
          <div className="mb-4 flex flex-wrap gap-2">
            <button
              type="button"
              aria-pressed={good}
              onClick={() => {
                setGood(true);
                setRun((r) => r + 1);
              }}
              className={`${btn} ${good ? "bg-invert-bg text-invert-fg" : ""}`}
            >
              After
            </button>
            <button
              type="button"
              aria-pressed={!good}
              onClick={() => {
                setGood(false);
                setRun((r) => r + 1);
              }}
              className={`${btn} ${!good ? "bg-invert-bg text-invert-fg" : ""}`}
            >
              Before
            </button>
            <button type="button" onClick={() => setRun((r) => r + 1)} className={btn}>
              Replay
            </button>
          </div>
          <List t={t} choreographed={good} run={run} />
          <p className="hud-label mt-3 text-muted">
            {good ? "ease-out, travel + fade, staggered" : "linear, fade only, all at once"}
          </p>
        </Section>

        <Section
          n="02"
          title="Enter slow, leave fast"
          rule="The toast eases out when it arrives and eases in, shorter, when it leaves. The user waits for the new thing, never for the old one."
        >
          <PressButton t={t} onClick={() => setToast((v) => !v)}>
            {toast ? "Dismiss toast" : "Show toast"}
          </PressButton>
          <div className="mt-4 h-16">
            <AnimatePresence>
              {toast && (
                <m.div
                  role="status"
                  initial={{ opacity: 0, y: t.travel }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    transition: { duration: sec(t.dur.base), ease: t.enter },
                  }}
                  exit={{
                    opacity: 0,
                    y: t.travel / 2,
                    transition: { duration: sec(t.dur.fast), ease: t.exit },
                  }}
                  className="bg-invert-bg px-4 py-4 text-sm text-invert-fg"
                >
                  Saved. Changes are live.
                </m.div>
              )}
            </AnimatePresence>
          </div>
          <p className="hud-label text-muted">
            in {t.dur.base} ms · out {t.dur.fast} ms
          </p>
        </Section>

        <Section
          n="03"
          title="Feedback within one frame of a touch"
          rule="Press any button on this page: it shrinks to 0.96 in the instant duration and returns. Hover changes colour only, so it never competes with the press."
        >
          <div className="flex flex-wrap gap-3">
            <PressButton t={t}>Publish</PressButton>
            <PressButton t={t}>Archive</PressButton>
          </div>
        </Section>

        <Section
          n="04"
          title="Layers arrive in order"
          rule="The dialog fades its scrim first, then the panel rises and settles. Closing reverses it faster. Focus and Escape work without any motion."
        >
          <PressButton t={t} onClick={() => setDialog(true)}>
            Open dialog
          </PressButton>
          <AnimatePresence>
            {dialog && (
              <m.div
                className="fixed inset-0 z-[70] grid place-items-center p-4"
                onKeyDown={(e) => e.key === "Escape" && setDialog(false)}
              >
                <m.div
                  className="absolute inset-0 bg-black/55"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1, transition: { duration: sec(t.dur.fast), ease: t.enter } }}
                  exit={{ opacity: 0, transition: { duration: sec(t.dur.fast), ease: t.exit } }}
                  onClick={() => setDialog(false)}
                />
                <m.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Publish to everyone"
                  className="relative w-full max-w-sm border border-line-strong bg-bg p-6"
                  initial={{ opacity: 0, y: t.travel, scale: 0.96 }}
                  animate={{
                    opacity: 1,
                    y: 0,
                    scale: 1,
                    transition: {
                      duration: sec(t.dur.base),
                      delay: sec(t.dur.instant / 2),
                      ease: t.enter,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    scale: 0.98,
                    transition: { duration: sec(t.dur.fast), ease: t.exit },
                  }}
                >
                  <h3 className="text-xl">Publish to everyone?</h3>
                  <p className="mt-2 text-sm text-muted">
                    Your team sees the update right away. You can undo for 30 days.
                  </p>
                  <div className="mt-5 flex gap-2">
                    <PressButton t={t} onClick={() => setDialog(false)}>
                      Publish
                    </PressButton>
                    <button
                      type="button"
                      autoFocus
                      onClick={() => setDialog(false)}
                      className={btn}
                    >
                      Cancel
                    </button>
                  </div>
                </m.div>
              </m.div>
            )}
          </AnimatePresence>
        </Section>

        <section className="p-6 sm:p-8">
          <p className="hud-label text-muted">
            Only transform and opacity animate here. Check your own project with
            <code className="mx-1">motion-lint</code> and generate tokens with
            <code className="mx-1">motion-tokens</code>.{" "}
            <a href="/examples/storm-and-iron" className="underline underline-offset-4">
              See the same rules at film scale
            </a>
            .
          </p>
        </section>
      </div>
    </MotionConfig>
  );
}
