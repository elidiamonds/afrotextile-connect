import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, ExternalLink, Pause, Play } from "lucide-react";

export interface TrendPin {
  title: string;
  image: string;
  link: string;
  date: string;
  source: "Nigerian" | "African";
}

interface Props {
  pins: TrendPin[];
}

export function TrendSlideshow({ pins }: Props) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() =>
    typeof window !== "undefined" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [hovered, setHovered] = useState(false);
  const count = pins.length;
  const current = count ? index % count : 0;
  const pin = pins[current];

  useEffect(() => {
    if (!playing || hovered || count < 2) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % count), 6500);
    return () => window.clearInterval(timer);
  }, [playing, hovered, count]);

  const move = (step: number) => {
    if (count) setIndex((i) => (i + step + count) % count);
  };

  if (!pin) return null;

  return (
    <section
      aria-label="Fashion inspiration slideshow"
      aria-roledescription="carousel"
      className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocusCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPlaying(false);
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          move(event.key === "ArrowLeft" ? -1 : 1);
        }
      }}
    >
      <div className="grid md:grid-cols-[1.1fr_0.9fr]">
        <div className="relative aspect-[4/3] overflow-hidden bg-muted md:aspect-auto md:min-h-[420px]">
          <img
            key={pin.image}
            src={pin.image}
            alt={pin.title}
            className="absolute inset-0 h-full w-full object-cover"
          />
          <span className="absolute left-4 top-4 rounded-full bg-black/60 px-3 py-1.5 text-xs font-medium text-white">
            {pin.source} fashion
          </span>
        </div>
        <div className="flex flex-col justify-between gap-8 p-6 sm:p-9 lg:p-12">
          <div aria-live={playing && !hovered ? "off" : "polite"}>
            <p className="text-xs font-semibold uppercase tracking-[0.22em] text-primary">Featured inspiration</p>
            <h2 className="mt-4 font-serif text-3xl leading-tight text-foreground sm:text-4xl">
              {pin.title}
            </h2>
            <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">
              Explore this look on Pinterest for more details and original creator information.
            </p>
            {pin.link && (
              <a href={pin.link} target="_blank" rel="noopener noreferrer"
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground">
                View on Pinterest <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </div>
          <div>
            <p className="mb-3 text-xs font-medium text-muted-foreground">
              Look {current + 1} of {count}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => move(-1)} disabled={count < 2}
                aria-label="Previous look"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-40">
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button type="button" onClick={() => move(1)} disabled={count < 2}
                aria-label="Next look"
                className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border hover:bg-muted disabled:opacity-40">
                <ChevronRight className="h-5 w-5" />
              </button>
              {count > 1 && (
                <button type="button" onClick={() => setPlaying((value) => !value)}
                  aria-label={playing ? "Pause slideshow" : "Play slideshow"}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border hover:bg-muted">
                  {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
