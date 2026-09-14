/**
 * Decorative hero visual — an AI-generated still (see public/hero/), not a
 * product demo. Was a looping stock video; switched to a static image once
 * the video's stock phone no longer visually matched the generated poster
 * replacing it (docs/WEBSITE_IMAGE_PROMPTS.md) — a mismatched poster/video
 * pair would flash to a different phone the moment playback started.
 */
export function HeroMedia() {
  return (
    <div className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xl shadow-slate-200/60">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/hero/hero-phone-poster.jpg"
        alt=""
        aria-hidden="true"
        className="aspect-[4/5] w-full object-cover"
      />
    </div>
  );
}
