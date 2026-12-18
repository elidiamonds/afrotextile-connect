import { useEffect, useState } from "react";
import { Bookmark, ExternalLink, RefreshCw, Search, Sparkles } from "lucide-react";
import { TrendSlideshow, type TrendPin } from "@/components/TrendSlideshow";
import { NigerianFashionCarousel } from "@/components/NigerianFashionCarousel";

type Feed = "nigerian" | "combined" | "african" | "saved" | string;
interface TrendsResponse {
  items: TrendPin[];
  lastRefreshed?: string | null;
  error?: string;
}

const presets = [
  { label: "Nigerian fashion", feed: "nigerian" },
  { label: "African fashion", feed: "combined" },
  { label: "Across Africa", feed: "african" },
  { label: "Saved looks", feed: "saved" },
];
const storageKey = "afrotextile-saved-inspiration";

function readSaved(): TrendPin[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
    return Array.isArray(value) ? value.filter((pin) =>
      pin && typeof pin.image === "string" && typeof pin.title === "string" &&
      typeof pin.link === "string" && typeof pin.date === "string" &&
      (pin.source === "Nigerian" || pin.source === "African")) : [];
  } catch {
    return [];
  }
}

export default function TrendsPage() {
  const [feed, setFeed] = useState<Feed>("nigerian");
  const [custom, setCustom] = useState("");
  const [customError, setCustomError] = useState("");
  const [saved, setSaved] = useState<TrendPin[]>(readSaved);
  const [data, setData] = useState<TrendsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    if (feed === "saved") {
      setLoading(false);
      setError("");
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    const query = new URLSearchParams({ feed });
    if (refresh > 0) query.set("refresh", "1");
    fetch("/api/trends?" + query.toString(), { signal: controller.signal })
      .then(async (response) => {
        const body: TrendsResponse = await response.json();
        if (!response.ok || !Array.isArray(body.items)) throw new Error(body.error || "Could not load Pinterest trends.");
        if (!controller.signal.aborted) setData(body);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Pinterest inspiration is unavailable right now.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [feed, refresh]);

  const selectFeed = (next: string) => {
    setFeed(next);
    setRefresh(0);
    setCustomError("");
  };

  const toggleSaved = (pin: TrendPin) => {
    setSaved((previous) => {
      const exists = previous.some((item) => item.image === pin.image);
      const next = exists ? previous.filter((item) => item.image !== pin.image) : [...previous, pin];
      try { window.localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
      return next;
    });
  };

  const searchBoard = (event: React.FormEvent) => {
    event.preventDefault();
    let board = custom.trim();
    if (board.startsWith("https://") || board.startsWith("http://")) {
      try {
        const url = new URL(board);
        if (url.hostname !== "pinterest.com" && url.hostname !== "www.pinterest.com") throw new Error();
        board = url.pathname;
      } catch {
        setCustomError("Enter a Pinterest board link or username/board.");
        return;
      }
    }
    board = board.replace(/^[/]+|[/]+$/g, "").replace(/[.]rss$/i, "");
    if (!/^[a-z0-9_-]+[/][a-z0-9_-]+$/i.test(board)) {
      setCustomError("Enter a Pinterest board link or username/board.");
      return;
    }
    if (board === feed) {
      setCustomError("");
      setRefresh((value) => value + 1);
    } else {
      selectFeed(board);
    }
  };

  const pins = feed === "saved" ? saved : data?.items ?? [];
  const isSaved = (pin: TrendPin) => saved.some((item) => item.image === pin.image);

  return (
    <div className="min-h-screen pb-20 pt-24">
      <div className="container mx-auto max-w-7xl px-4 sm:px-6">
        <header className="mb-8 max-w-3xl">
          <p className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.24em] text-primary">
            <Sparkles className="h-4 w-4" /> Afrotextile inspiration
          </p>
          <h1 className="font-serif text-4xl font-bold tracking-tight text-foreground sm:text-6xl">Fashion trends</h1>
          <p className="mt-3 max-w-2xl text-base leading-7 text-muted-foreground">
            Discover Nigerian looks and African fashion ideas from Pinterest. Browse the slideshow or save your favourites for later.
          </p>
        </header>

        <div className="mb-7 flex flex-wrap gap-2" aria-label="Trend feeds">
          {presets.map((preset) => (
            <button key={preset.feed} type="button" onClick={() => selectFeed(preset.feed)}
              aria-pressed={feed === preset.feed}
              className={"rounded-full border px-4 py-2.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring " +
                (feed === preset.feed ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-foreground hover:border-primary")}>
              {preset.label}
            </button>
          ))}
        </div>

        {loading && feed !== "saved" ? (
          <div role="status" className="aspect-[4/3] animate-pulse rounded-2xl bg-muted md:aspect-[2.6/1] motion-reduce:animate-none">
            <span className="sr-only">Loading fashion inspiration</span>
          </div>
        ) : pins.length > 0 ? (
          <TrendSlideshow key={feed} pins={pins} />
        ) : feed === "saved" ? (
          <p className="rounded-2xl border border-border bg-card p-8 text-muted-foreground">No saved looks yet. Use the bookmark on any look below to save it here.</p>
        ) : (
          <div className="space-y-4">
            <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
              <p className="text-sm text-muted-foreground">{error || "No Pinterest looks are available for this feed yet."} Explore the editorial edit below.</p>
              <button type="button" onClick={() => setRefresh((value) => value + 1)}
                className="inline-flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm hover:border-primary">
                <RefreshCw className="h-4 w-4" /> Try again
              </button>
            </div>
            <NigerianFashionCarousel />
          </div>
        )}

        <div className="mt-10 flex flex-col gap-4 border-t border-border pt-7 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="font-serif text-2xl font-bold text-foreground">Explore the looks</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {feed === "saved" ? "Saved on this device." : pins.length + " looks from Pinterest"}
              {feed !== "saved" && data?.lastRefreshed ? " · Feed updated " + new Date(data.lastRefreshed).toLocaleDateString() : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <form onSubmit={searchBoard} className="flex min-w-0 gap-2">
              <label htmlFor="board-search" className="sr-only">Pinterest board</label>
              <input id="board-search" value={custom} onChange={(event) => setCustom(event.target.value)}
                placeholder="Pinterest board link" className="min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-sm text-foreground" />
              <button type="submit" aria-label="Search Pinterest board" className="rounded-lg border border-border px-3 hover:border-primary">
                <Search className="h-4 w-4" />
              </button>
            </form>
            {feed !== "saved" && <button type="button" disabled={loading} onClick={() => setRefresh((value) => value + 1)}
              className="inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:border-primary disabled:opacity-50">
              <RefreshCw className="h-4 w-4" /> Refresh
            </button>}
          </div>
        </div>
        {customError && <p role="alert" className="mt-2 text-sm text-destructive">{customError}</p>}
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {pins.map((pin) => (
            <article key={pin.image} className="overflow-hidden rounded-xl border border-border bg-card">
              <div className="relative aspect-[3/4] overflow-hidden bg-muted">
                {pin.link ? <a href={pin.link} target="_blank" rel="noopener noreferrer" aria-label={"View " + pin.title + " on Pinterest"}>
                  <img src={pin.image} alt={pin.title} loading="lazy" className="h-full w-full object-cover transition-transform duration-500 hover:scale-105 motion-reduce:transition-none" />
                </a> : <img src={pin.image} alt={pin.title} loading="lazy" className="h-full w-full object-cover" />}
                <button type="button" onClick={() => toggleSaved(pin)} aria-label={isSaved(pin) ? "Remove saved look" : "Save look"}
                  aria-pressed={isSaved(pin)} className={"absolute right-2 top-2 flex h-10 w-10 items-center justify-center rounded-full shadow " +
                    (isSaved(pin) ? "bg-primary text-primary-foreground" : "bg-background text-foreground")}>
                  <Bookmark className={"h-4 w-4 " + (isSaved(pin) ? "fill-current" : "")} />
                </button>
              </div>
              <div className="p-3">
                <h3 className="line-clamp-2 font-sans text-sm font-semibold text-foreground">{pin.title}</h3>
                {pin.link && <a href={pin.link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-primary">
                  Pinterest <ExternalLink className="h-3 w-3" />
                </a>}
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  );
}
