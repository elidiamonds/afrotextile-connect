import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ArrowRight, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import catWomen from "@/assets/nigerian-women-pinterest.jpg";
import catMen from "@/assets/nigerian-men-pinterest.jpg";
import asoEbi from "@/assets/nigerian-aso-ebi.jpg";
import editorialRunway from "@/assets/editorial-runway.jpg";
import catFabrics from "@/assets/cat-fabrics.jpg";

const boardUrl = "https://www.pinterest.com/maryodiaseugbo/nigeria-fashion/";

type CarouselSlide = {
  title: string;
  category: string;
  description: string;
  image: string;
  alt: string;
  shop: string;
  link?: string;
};

const fallbackSlides: CarouselSlide[] = [
  {
    title: "The modern Nigerian woman",
    category: "Women's fashion",
    description: "Contemporary occasion dressing, expressive tailoring and versatile silhouettes.",
    image: catWomen,
    alt: "Editorial image representing contemporary Nigerian women's fashion",
    shop: "/shop?category=Women%27s%20Fashion",
  },
  {
    title: "A new language for menswear",
    category: "Men's fashion",
    description: "Agbada, sharp tailoring and everyday pieces shaped by Nigerian design.",
    image: catMen,
    alt: "Editorial image representing Nigerian men's fashion",
    shop: "/shop?category=Men%27s%20Fashion",
  },
  {
    title: "Aso-Ebi, reimagined",
    category: "Celebration dressing",
    description: "Colour, coordinated details and memorable looks for special gatherings.",
    image: asoEbi,
    alt: "Editorial image representing Nigerian Aso-Ebi occasion fashion",
    shop: "/shop?category=Nigerian%20Styles",
  },
  {
    title: "Craft meets the runway",
    category: "Designer perspective",
    description: "A meeting point for heritage techniques and contemporary fashion ideas.",
    image: editorialRunway,
    alt: "Editorial runway image featuring African-inspired fashion",
    shop: "/shop?category=Ready-to-Wear",
  },
  {
    title: "Textiles with a point of view",
    category: "Fabric and craft",
    description: "Discover prints, woven textures and materials that inspire a finished look.",
    image: catFabrics,
    alt: "Editorial image representing African fabrics and textiles",
    shop: "/shop?category=Fabrics",
  },
];

type LiveTrendResponse = {
  items: Array<{ id: string; title: string; image: string; link: string; date: string; source: "Nigerian" | "African" }>;
  source: string;
  lastRefreshed: string;
};

export function NigerianFashionCarousel() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const trendsQuery = useQuery({
    queryKey: ["pinterest-trends", "combined"],
    queryFn: async () => {
      const response = await fetch("/api/trends?feed=combined");
      if (!response.ok) throw new Error("The public Pinterest inspiration feed is unavailable.");
      return response.json() as Promise<LiveTrendResponse>;
    },
    staleTime: 24 * 60 * 60 * 1000,
    refetchOnWindowFocus: false,
  });
  const liveSlides: CarouselSlide[] = (trendsQuery.data?.items ?? []).slice(0, 12).map((item) => ({
    title: item.title,
    category: item.source + " inspiration",
    description: "A public Pinterest pin from the Afrotextile trend-watch feed. Open the original pin to review its source context.",
    image: item.image,
    alt: item.title,
    shop: "/shop",
    link: item.link,
  }));
  const slides = liveSlides.length > 0 ? liveSlides : fallbackSlides;
  const activeSlide = slides[Math.min(activeIndex, slides.length - 1)];

  const goTo = (index: number) => {
    setActiveIndex((index + slides.length) % slides.length);
  };

  useEffect(() => {
    if (activeIndex >= slides.length) setActiveIndex(0);
  }, [activeIndex, slides.length]);

  useEffect(() => {
    if (paused || slides.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveIndex((current) => (current + 1) % slides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [paused, slides.length]);

  return (
    <section
      aria-label="Nigerian fashion inspiration slideshow"
      className="overflow-hidden border border-border bg-background"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPaused(false);
      }}
    >
      <div className="grid md:grid-cols-[1.05fr_0.95fr]">
        <div className="relative min-h-[280px] overflow-hidden bg-muted sm:min-h-[390px]">
          <img
            key={activeSlide.image}
            src={activeSlide.image}
            alt={activeSlide.alt}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/5 to-transparent" />
          <span className="absolute bottom-5 left-5 rounded-full border border-white/40 bg-black/35 px-3 py-1.5 text-[10px] font-sans uppercase tracking-[0.2em] text-white backdrop-blur">
            {activeSlide.category}
          </span>
          <span className="absolute right-5 top-5 rounded-full bg-black/45 px-3 py-1.5 text-xs text-white backdrop-blur">
            {activeIndex + 1} / {slides.length}
          </span>
        </div>
        <div className="flex flex-col justify-between p-6 sm:p-9">
          <div>
            <p className="text-[10px] font-sans uppercase tracking-[0.25em] text-primary">The Nigerian fashion edit</p>
            <h3 className="mt-4 max-w-md font-serif text-3xl leading-tight text-foreground sm:text-4xl">
              {activeSlide.title}
            </h3>
            <p className="mt-4 max-w-md text-sm leading-7 text-muted-foreground">
              {activeSlide.description}
            </p>
          </div>
          <div className="mt-8">
            <div className="mb-5 flex items-center gap-2" aria-label="Choose slideshow image">
              {slides.map((slide, index) => (
                <button
                  key={slide.title}
                  type="button"
                  onClick={() => goTo(index)}
                  aria-label={`Show slide ${index + 1}: ${slide.title}`}
                  aria-current={activeIndex === index ? "true" : undefined}
                  className={`h-1.5 rounded-full transition-all ${activeIndex === index ? "w-9 bg-primary" : "w-4 bg-border hover:bg-primary/50"}`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => goTo(activeIndex - 1)}
                aria-label="Previous fashion inspiration"
                className="inline-flex h-10 w-10 items-center justify-center border border-border text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => goTo(activeIndex + 1)}
                aria-label="Next fashion inspiration"
                className="inline-flex h-10 w-10 items-center justify-center border border-border text-foreground transition-colors hover:border-primary hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                to={activeSlide.shop}
                className="ml-auto inline-flex items-center gap-2 border border-primary px-4 py-2.5 text-[10px] font-sans uppercase tracking-[0.15em] text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
              >
                Explore the edit
              </Link>
            </div>
            <a
              href={activeSlide.link || boardUrl}
              target="_blank"
              rel="noreferrer"
              className="mt-5 inline-flex items-center gap-2 text-xs text-muted-foreground underline decoration-primary/50 underline-offset-4 hover:text-primary"
            >
              {activeSlide.link ? "View original Pinterest pin" : "Explore the original Pinterest board"} <ExternalLink className="h-3 w-3" />
            </a>
            <p className="mt-2 text-[10px] leading-5 text-muted-foreground" role="status">
              {trendsQuery.isLoading
                ? "Loading public Pinterest inspiration…"
                : trendsQuery.isError
                  ? "The live feed is unavailable. Showing Afrotextile-curated editorial fallback imagery."
                  : liveSlides.length > 0
                    ? "Public inspiration feed · refreshed " + new Date(trendsQuery.data!.lastRefreshed).toLocaleString()
                    : "No public pins were returned. Showing Afrotextile-curated editorial fallback imagery."}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
