import { Router } from "express";

interface Pin {
  title: string;
  image: string;
  link: string;
  date: string;
  source: "Nigerian" | "African";
}

const boards = {
  nigerian: [
    "bukkysun/ankara-styles", "michelleogu4857/nigerian-fashion",
    "akosuagabriel/ankara-styles", "evylina/nigerian-fashion",
    "biskhid6/ankara-styles", "blesseddivas1/ankara-fashion",
  ],
  african: [
    "georginakquaye/african-dresses", "khozatina1/african-dress",
    "trini2hearttt/african-print-dresses", "newunderthesun/african-print-dresses",
    "ashantigoddess7/african-print",
  ],
};
const day = 24 * 60 * 60 * 1000;
const cache = new Map<string, { items: Pin[]; at: number }>();

function decode(text: string) {
  return text.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}

async function readBoard(board: string, source: Pin["source"]): Promise<Pin[]> {
  const response = await fetch("https://www.pinterest.com/" + board + ".rss", {
    headers: { "User-Agent": "Mozilla/5.0" },
    signal: AbortSignal.timeout(12000),
  });
  if (!response.ok) return [];
  const xml = await response.text();
  const items: Pin[] = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    const field = (name: string) => decode(new RegExp("<" + name + ">([\\s\\S]*?)</" + name + ">").exec(block)?.[1] ?? "").trim();
    const image = field("description").match(/src="(https:\/\/i\.pinimg\.com[^"]+)"/)?.[1];
    if (image) items.push({
      title: field("title") || "Fashion inspiration",
      image, link: field("link"), date: field("pubDate"), source,
    });
  }
  return items;
}

async function readGroup(group: keyof typeof boards): Promise<Pin[]> {
  const results = await Promise.allSettled(boards[group].map((board) =>
    readBoard(board, group === "nigerian" ? "Nigerian" : "African"),
  ));
  return results.flatMap((result) => result.status === "fulfilled" ? result.value : [])
    .sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));
}

async function getFeed(feed: string, force: boolean) {
  const previous = cache.get(feed);
  if (!force && previous && Date.now() - previous.at < day) return previous;
  let items: Pin[];
  if (feed === "nigerian" || feed === "african") {
    items = await readGroup(feed);
  } else if (feed === "combined") {
    const groups = await Promise.all([readGroup("nigerian"), readGroup("african")]);
    items = groups.flat();
  } else {
    items = await readBoard(feed, "African");
  }
  const seen = new Set<string>();
  items = items.filter((item) => {
    if (seen.has(item.image)) return false;
    seen.add(item.image);
    return true;
  });
  if (!items.length && previous) return previous;
  if (!items.length) throw new Error("No Pinterest looks available");
  const entry = { items, at: Date.now() };
  cache.set(feed, entry);
  return entry;
}

const router = Router();
router.get("/trends", async (req, res) => {
  const feed = typeof req.query.feed === "string" ? req.query.feed : "combined";
  if (!["combined", "nigerian", "african"].includes(feed) && !/^[a-z0-9_-]+\/[a-z0-9_-]+$/i.test(feed)) {
    res.status(400).json({ error: "Enter a Pinterest board name." });
    return;
  }
  try {
    const entry = await getFeed(feed, req.query.refresh === "1");
    res.json({
      items: entry.items,
      source: feed,
      lastRefreshed: new Date(entry.at).toISOString(),
      refreshIntervalHours: 24,
    });
  } catch {
    res.status(503).json({ error: "Pinterest inspiration is unavailable right now." });
  }
});

export default router;
