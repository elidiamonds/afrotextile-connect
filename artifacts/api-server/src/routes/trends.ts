import { Router, type IRouter } from "express";

type TrendSource = "Nigerian" | "African";
type PinItem = {
  id: string;
  title: string;
  image: string;
  link: string;
  date: string;
  source: TrendSource;
};
type FeedName = "combined" | "nigerian" | "african";
type FeedCache = { items: PinItem[]; refreshedAt: number; checkedAt: number };

const NIGERIAN_FEEDS = [
  "bukkysun/ankara-styles",
  "michelleogu4857/nigerian-fashion",
  "akosuagabriel/ankara-styles",
  "evylina/nigerian-fashion",
  "biskhid6/ankara-styles",
  "blesseddivas1/ankara-fashion",
];
const AFRICAN_FEEDS = [
  "georginakquaye/african-dresses",
  "khozatina1/african-dress",
  "trini2hearttt/african-print-dresses",
  "newunderthesun/african-print-dresses",
  "ashantigoddess7/african-print",
];

const router: IRouter = Router();
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const cache = new Map<FeedName, FeedCache>();
const inFlight = new Map<FeedName, Promise<FeedCache>>();

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'");
}

function tagValue(block: string, tag: string): string {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return block.match(new RegExp("<" + escaped + ">([\\s\\S]*?)</" + escaped + ">", "i"))?.[1]?.trim() ?? "";
}

function parseRss(xml: string, source: TrendSource): PinItem[] {
  const items: PinItem[] = [];
  const itemPattern = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;
  while ((match = itemPattern.exec(xml)) !== null && items.length < 100) {
    const block = match[1];
    const title = decodeEntities(tagValue(block, "title").replace(/<!\[CDATA\[|\]\]>/g, ""));
    const link = decodeEntities(tagValue(block, "link").replace(/<!\[CDATA\[|\]\]>/g, ""));
    const date = decodeEntities(tagValue(block, "pubDate"));
    const description = decodeEntities(tagValue(block, "description"));
    const image = description.match(/src=["'](https:\/\/i\.pinimg\.com[^"'\s]+)["']/i)?.[1] ?? "";
    if (!image || !/^https:\/\/www\.pinterest\.com\//i.test(link)) continue;
    items.push({
      id: image.split("/").pop()?.split("?")[0] ?? link,
      title: title || "African fashion inspiration",
      image,
      link,
      date,
      source,
    });
  }
  return items;
}

function uniqueNewest(items: PinItem[]): PinItem[] {
  const seen = new Set<string>();
  return items
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .filter((item) => {
      if (seen.has(item.image)) return false;
      seen.add(item.image);
      return true;
    });
}

async function fetchBoard(board: string, source: TrendSource): Promise<PinItem[]> {
  const response = await fetch("https://www.pinterest.com/" + board + ".rss", {
    headers: { "User-Agent": "Afrotextile/1.0 (public trend feed)" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) return [];
  return parseRss(await response.text(), source);
}

async function refreshFeed(name: "nigerian" | "african"): Promise<FeedCache> {
  const boards = name === "nigerian" ? NIGERIAN_FEEDS : AFRICAN_FEEDS;
  const source: TrendSource = name === "nigerian" ? "Nigerian" : "African";
  const results = await Promise.allSettled(boards.map((board) => fetchBoard(board, source)));
  const items = uniqueNewest(results.flatMap((result) => result.status === "fulfilled" ? result.value : []));
  const checkedAt = Date.now();
  const previous = cache.get(name);
  const entry: FeedCache = items.length > 0 || !previous
    ? { items, refreshedAt: checkedAt, checkedAt }
    : { ...previous, checkedAt };
  cache.set(name, entry);
  return entry;
}

async function loadFeed(name: FeedName): Promise<FeedCache> {
  const cached = cache.get(name);
  if (cached && Date.now() - cached.checkedAt < CACHE_TTL_MS) return cached;
  const running = inFlight.get(name);
  if (running) return running;

  const task = (async () => {
    if (name === "nigerian" || name === "african") return refreshFeed(name);
    const [nigerian, african] = await Promise.all([
      loadFeed("nigerian"),
      loadFeed("african"),
    ]);
    const combined = uniqueNewest([
      ...nigerian.items.filter((item) => item.source === "Nigerian"),
      ...african.items,
    ]);
    const checkedAt = Date.now();
    const previous = cache.get("combined");
    const entry: FeedCache = combined.length > 0 || !previous
      ? { items: combined, refreshedAt: Math.max(nigerian.refreshedAt, african.refreshedAt), checkedAt }
      : { ...previous, checkedAt };
    cache.set("combined", entry);
    return entry;
  })();
  inFlight.set(name, task);
  try {
    return await task;
  } finally {
    inFlight.delete(name);
  }
}

router.get("/trends", async (req, res): Promise<void> => {
  const value = typeof req.query.feed === "string" ? req.query.feed : "combined";
  if (value !== "combined" && value !== "nigerian" && value !== "african") {
    res.status(400).json({ error: "Feed must be combined, nigerian, or african." });
    return;
  }
  try {
    const previous = cache.get(value);
    const feed = await loadFeed(value);
    res.setHeader("Cache-Control", "public, max-age=300, stale-while-revalidate=3600");
    res.json({
      items: feed.items,
      source: value,
      cached: Boolean(previous && previous.refreshedAt === feed.refreshedAt),
      lastRefreshed: new Date(feed.refreshedAt).toISOString(),
      refreshIntervalHours: 24,
    });
  } catch (error) {
    req.log.error({ err: error }, "Pinterest trend feed unavailable");
    const previous = cache.get(value);
    if (previous) {
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json({
        items: previous.items,
        source: value,
        cached: true,
        lastRefreshed: new Date(previous.refreshedAt).toISOString(),
        refreshIntervalHours: 24,
      });
      return;
    }
    res.status(502).json({ error: "The public Pinterest inspiration feed is temporarily unavailable." });
  }
});

export default router;
