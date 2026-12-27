import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Search, ShieldCheck, Truck, Globe, BadgeCheck, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProductCard from "@/components/ProductCard";
import { getShopifyProducts, mapShopifyProduct } from "@/lib/shopify-commerce";
import heroMain from "@/assets/editorial-hero.jpg";
import editorialRunway from "@/assets/editorial-runway.jpg";
import editorialAccessories from "@/assets/editorial-accessories.jpg";
import editorialLookbook from "@/assets/editorial-lookbook.jpg";

type FeaturedVendor = {
  id: string;
  name: string;
  logoUrl: string | null;
  description: string;
  location: string;
  category: string;
  productCount: number;
};

const HomePage = () => {
  const vendorsQuery = useQuery({
    queryKey: ["approved-storefronts-home"],
    queryFn: async () => {
      const response = await fetch("/api/storefronts?limit=6");
      const payload = await response.json() as FeaturedVendor[] | { error?: string };
      if (!response.ok) {
        const message = !Array.isArray(payload) && payload.error ? payload.error : "Approved storefronts could not be loaded.";
        throw new Error(message);
      }
      return payload as FeaturedVendor[];
    },
    staleTime: 60_000,
  });
  const vendors = vendorsQuery.data ?? [];
  const productsQuery = useQuery({
    queryKey: ["shopify-home-products"],
    queryFn: async () => {
      const result = await getShopifyProducts({ first: 50, sort: "latest" });
      return result.nodes.map(mapShopifyProduct);
    },
    staleTime: 60_000,
  });
  const products = productsQuery.data ?? [];
  const taggedTrending = products.filter((product) =>
    product.tags?.some((tag) => /trending|popular|featured/i.test(tag)),
  );
  const trending = taggedTrending.length > 0 ? taggedTrending.slice(0, 4) : products.slice(0, 4);
  const newArrivals = products.filter((product) => product.isNew).slice(0, 4);
  const [email, setEmail] = useState("");
  const [newsletterConsent, setNewsletterConsent] = useState(false);
  const [newsletterSubmitting, setNewsletterSubmitting] = useState(false);
  const [newsletterMessage, setNewsletterMessage] = useState("");
  const [newsletterError, setNewsletterError] = useState("");
  const [search, setSearch] = useState("");
  const navigate = useNavigate();

  const handleNewsletterSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setNewsletterSubmitting(true);
    setNewsletterMessage("");
    setNewsletterError("");
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ email, consent: newsletterConsent }),
      });
      const result = await response.json() as { message?: string; error?: string };
      if (!response.ok) throw new Error(result.error || "Your subscription could not be saved.");
      setNewsletterMessage(result.message || "Your email and consent preference have been recorded. Email delivery is not active yet.");
      setEmail("");
      setNewsletterConsent(false);
    } catch (error) {
      setNewsletterError(error instanceof Error ? error.message : "Your subscription could not be saved.");
    } finally {
      setNewsletterSubmitting(false);
    }
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(`/shop?q=${encodeURIComponent(search)}`);
  };

  const categoryCards = [
    { img: "https://i.pinimg.com/236x/1d/0a/bb/1d0abb07282b084c6956a692094534a7.jpg", title: "Ankara Styles", count: "Explore collection" },
    { img: "https://i.pinimg.com/236x/1d/d9/b9/1dd9b9fc6358f56d2f42b69fe12c238d.jpg", title: "Kente & Woven", count: "Explore collection" },
    { img: "https://i.pinimg.com/236x/1e/94/9f/1e949f3757974c9eb7e4d34446c43f16.jpg", title: "Aso-Oke & Ceremonial", count: "Explore collection" },
    { img: "https://i.pinimg.com/236x/1f/d1/3f/1fd13fcc918f6e7f04d4b7bb4c5a4088.jpg", title: "Adire & Indigo", count: "Explore collection" },
    { img: "https://i.pinimg.com/236x/23/81/53/2381531cd5a6140498d83eb08317bb6e.jpg", title: "Mudcloth & Bogolan", count: "Explore collection" },
    { img: "https://i.pinimg.com/236x/25/d3/b3/25d3b3cb7d2c0072dd7d006c2581e9ab.jpg", title: "Kitenge & East African", count: "Explore collection" },
    { img: "https://i.pinimg.com/236x/25/d6/7d/25d67d8d81441101f510ebda608ad2b3.jpg", title: "Accessories & Bags", count: "Explore collection" },
  ];

  const regionCards = [
    { name: "West Africa", desc: "Lagos · Accra · Dakar", count: "Explore makers" },
    { name: "East Africa", desc: "Nairobi · Addis · Zanzibar", count: "Explore makers" },
    { name: "Southern Africa", desc: "Cape Town · Joburg · Maputo", count: "Explore makers" },
    { name: "Diaspora", desc: "London · NYC · Paris", count: "Explore makers" },
  ];

  return (
    <div className="min-h-screen">
      <section className="relative min-h-[92vh] flex items-center overflow-hidden">
        <div className="absolute inset-0">
          <img src={heroMain} alt="Model wearing a contemporary African print ensemble" width={1600} height={1200} className="w-full h-full object-cover object-center" />
          <div className="absolute inset-0 bg-gradient-to-r from-background via-background/85 to-background/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-background/30" />
        </div>

        <div className="container mx-auto px-4 relative z-10 pt-16">
          <div className="max-w-2xl mx-auto text-center space-y-8 animate-fade-up">
            <span className="inline-block font-sans text-xs uppercase tracking-[0.3em] text-primary border border-primary/30 px-4 py-1.5 rounded-full">
              African Fashion & Textile Marketplace
            </span>
            <h1 className="text-5xl md:text-7xl font-serif font-bold leading-[1.05] text-foreground">
              Discover the
              <br />
              <span className="text-gradient-gold">Soul of African</span>
              <br />
              Fashion.
            </h1>
            <p className="text-lg text-muted-foreground max-w-md mx-auto font-sans leading-relaxed">
              From Lagos ateliers to Cape Town boutiques — shop from thousands of verified African designers, fabric merchants, and artisans on one trusted marketplace.
            </p>

            <form onSubmit={handleSearch} className="relative max-w-lg mx-auto">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Ankara, Kente, vendors, accessories…"
                className="w-full h-14 pl-12 pr-32 rounded-full bg-card/90 backdrop-blur border border-border text-foreground placeholder:text-muted-foreground font-sans text-sm focus:outline-none focus:border-primary transition-colors"
              />
              <Button type="submit" variant="hero" className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full h-11 px-6">
                Search
              </Button>
            </form>

            <div className="flex flex-wrap gap-4 justify-center">
              <Button asChild variant="hero" size="lg" className="text-base px-8">
                <Link to="/shop">Explore Marketplace <ArrowRight className="ml-2 w-4 h-4" /></Link>
              </Button>
              <Button asChild variant="heroOutline" size="lg" className="text-base px-8">
                <Link to="/vendor">Sell on Afrotextile</Link>
              </Button>
              <Button asChild variant="outline" size="lg" className="text-base px-8">
                <Link to="/trends">Explore Nigerian fashion trends <ArrowRight className="ml-2 h-4 w-4" /></Link>
              </Button>
            </div>

            <div className="flex flex-wrap gap-6 pt-4 justify-center text-xs text-muted-foreground font-sans">
              <span className="flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" /> Verified Vendors</span>
              <span className="flex items-center gap-2"><Truck className="w-4 h-4 text-primary" /> Vendor-managed fulfilment</span>
              <span className="flex items-center gap-2"><Globe className="w-4 h-4 text-primary" /> Discover African design</span>
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 md:py-24">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12 space-y-3">
            <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">Shop By</span>
            <h2 className="text-3xl md:text-5xl font-serif font-bold text-foreground">Popular Categories</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
            {categoryCards.map((cat) => (
              <Link
                key={cat.title}
                to={`/shop?category=${encodeURIComponent(cat.title)}`}
                className="group relative aspect-[3/4] overflow-hidden rounded-sm bg-muted"
              >
                <img src={cat.img} alt={cat.title} loading="lazy" width={800} height={800} className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110" />
                <div className="absolute inset-0 bg-gradient-to-t from-background via-background/40 to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 text-left">
                  <h3 className="font-serif text-sm md:text-base font-bold text-foreground leading-tight">{cat.title}</h3>
                  <p className="text-[10px] text-muted-foreground font-sans uppercase tracking-wider">{cat.count}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="border-y border-border bg-card py-20 md:py-24">
        <div className="container mx-auto grid gap-10 px-4 lg:grid-cols-[0.9fr_1.1fr] lg:items-center">
          <div className="max-w-xl">
            <div className="mb-5 flex items-center gap-3">
              <span className="h-px w-10 bg-primary" />
              <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">New / Style Lab</span>
            </div>
            <h2 className="text-balance text-4xl font-serif font-medium leading-[1.02] text-foreground md:text-6xl">
              Your next look is already in the archive.
            </h2>
            <p className="mt-6 max-w-md font-sans text-base leading-relaxed text-muted-foreground">
              Choose your occasion and your energy. Style Lab makes a shoppable edit from the people, fabrics, and silhouettes already here.
            </p>
            <Button asChild variant="hero" size="lg" className="mt-8">
              <Link to="/style-lab">Build a three-piece look <Sparkles className="ml-1 h-4 w-4" /></Link>
            </Button>
          </div>
          <div className="grid grid-cols-[1.05fr_0.95fr] gap-3">
            <div className="relative aspect-[4/5] overflow-hidden">
              <img src={editorialRunway} alt="Contemporary African fashion on a gallery runway" loading="lazy" width={1024} height={1024} className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" />
              <span className="absolute bottom-4 left-4 bg-background/85 px-3 py-2 font-sans text-[10px] uppercase tracking-[0.2em] text-primary backdrop-blur">The moving archive</span>
            </div>
            <div className="grid gap-3">
              <div className="relative aspect-[4/3] overflow-hidden">
                <img src={editorialLookbook} alt="Editorial lookbook portrait in indigo and cream" loading="lazy" width={1024} height={1024} className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" />
              </div>
              <div className="relative aspect-[4/3] overflow-hidden">
                <img src={editorialAccessories} alt="Woven accessory editorial still life" loading="lazy" width={1024} height={1024} className="h-full w-full object-cover transition-transform duration-700 hover:scale-105" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="py-20 md:py-24 bg-card">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12 space-y-2">
            <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">Popular Now</span>
            <h2 className="text-3xl md:text-5xl font-serif font-bold text-foreground">{taggedTrending.length > 0 ? "Shopify-tagged highlights" : "Discover the catalogue"}</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {productsQuery.isLoading ? (
              <p className="col-span-full py-10 text-center text-sm text-muted-foreground">Loading the latest Shopify collection…</p>
            ) : productsQuery.isError ? (
              <div className="col-span-full py-10 text-center">
                <p className="text-sm text-muted-foreground">The live catalogue is temporarily unavailable.</p>
                <Button variant="outline" className="mt-3" onClick={() => void productsQuery.refetch()}>Try again</Button>
              </div>
            ) : trending.length > 0 ? (
              trending.map((product) => <ProductCard key={product.id} product={product} />)
            ) : (
              <p className="col-span-full py-10 text-center text-sm text-muted-foreground">New products will appear here when the Shopify catalogue is published.</p>
            )}
          </div>
          <div className="text-center mt-10">
            <Button asChild variant="heroOutline">
              <Link to="/shop">View All Products <ArrowRight className="w-4 h-4 ml-2" /></Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="py-20 md:py-24">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12 space-y-3">
            <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">Verified Designers</span>
            <h2 className="text-3xl md:text-5xl font-serif font-bold text-foreground">Featured Vendors</h2>
            <p className="text-muted-foreground font-sans max-w-xl mx-auto">
              Independent African designers, fabric merchants, and tailors — each one verified by our team.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {vendorsQuery.isLoading ? (
              <p className="col-span-full py-10 text-center text-sm text-muted-foreground">Loading approved storefronts…</p>
            ) : vendorsQuery.isError ? (
              <div className="col-span-full py-10 text-center">
                <p className="text-sm text-muted-foreground">Featured storefronts are temporarily unavailable.</p>
                <Button variant="outline" className="mt-3" onClick={() => void vendorsQuery.refetch()}>Try again</Button>
              </div>
            ) : vendors.length > 0 ? vendors.map((v) => (
              <Link to={"/store/" + v.id} key={v.id} className="group overflow-hidden rounded-sm border border-border bg-card transition-all hover:border-primary/50">
                <div className="aspect-[5/3] overflow-hidden bg-muted">
                  {v.logoUrl ? (
                    <img src={v.logoUrl} alt={v.name + " storefront"} loading="lazy" width={800} height={1000} className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105" />
                  ) : (
                    <div className="flex h-full items-center justify-center font-serif text-3xl text-primary">{v.name.slice(0, 1)}</div>
                  )}
                </div>
                <div className="p-5">
                  <div className="mb-2 flex items-center gap-2">
                    <h3 className="font-serif text-lg font-semibold text-foreground transition-colors group-hover:text-primary">{v.name}</h3>
                    <BadgeCheck className="h-4 w-4 shrink-0 text-primary" />
                  </div>
                  <p className="mb-3 text-xs font-sans uppercase tracking-wider text-muted-foreground">{v.location} · {v.category}</p>
                  <p className="mb-3 line-clamp-2 text-sm font-sans leading-relaxed text-muted-foreground">{v.description}</p>
                  <span className="inline-flex items-center gap-1 text-xs font-sans uppercase tracking-wider text-primary">
                    {v.productCount} listed catalogue products <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            )) : (
              <p className="col-span-full py-10 text-center text-sm text-muted-foreground">Approved designers and merchants will appear here when their storefronts are ready.</p>
            )}
          </div>
        </div>
      </section>

      <section className="py-20 md:py-24 bg-card">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12 space-y-3">
            <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">From the Continent</span>
            <h2 className="text-3xl md:text-5xl font-serif font-bold text-foreground">Regional Collections</h2>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {regionCards.map((r) => (
              <Link key={r.name} to={`/shop?region=${encodeURIComponent(r.name)}`} className="group p-6 md:p-8 bg-background rounded-sm border border-border hover:border-primary/50 transition-colors">
                <p className="font-sans text-xs uppercase tracking-[0.3em] text-primary mb-2">{r.count}</p>
                <h3 className="font-serif text-xl md:text-2xl font-bold text-foreground mb-1 group-hover:text-primary transition-colors">{r.name}</h3>
                <p className="text-sm text-muted-foreground font-sans">{r.desc}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="py-20 md:py-24">
        <div className="container mx-auto px-4">
          <div className="text-center mb-12 space-y-2">
            <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">Just Landed</span>
            <h2 className="text-3xl md:text-5xl font-serif font-bold text-foreground">New Arrivals</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            {newArrivals.length > 0 ? (
              newArrivals.map((product) => <ProductCard key={product.id} product={product} />)
            ) : (
              <p className="col-span-full py-10 text-center text-sm text-muted-foreground">Fresh arrivals will appear here as new products are published.</p>
            )}
          </div>
        </div>
      </section>

      <section className="bg-card bg-pattern-african py-20 md:py-24">
        <div className="container mx-auto px-4">
          <div className="mb-12 space-y-3 text-center">
            <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">The Afrotextile approach</span>
            <h2 className="font-serif text-3xl font-bold text-foreground md:text-5xl">A marketplace built around African fashion</h2>
            <p className="mx-auto max-w-2xl text-sm leading-7 text-muted-foreground">Discover independent designers, explore fabrics and collections, and complete purchases through a connected commerce experience.</p>
          </div>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
            <article className="space-y-4 border border-border bg-background p-8">
              <Sparkles className="h-8 w-8 text-primary" />
              <h3 className="font-serif text-xl font-semibold text-foreground">Discover African design</h3>
              <p className="text-sm leading-7 text-muted-foreground">Browse contemporary fashion, heritage textiles and independent creative businesses across the continent.</p>
            </article>
            <article className="space-y-4 border border-border bg-background p-8">
              <ShieldCheck className="h-8 w-8 text-primary" />
              <h3 className="font-serif text-xl font-semibold text-foreground">Vendor-led storefronts</h3>
              <p className="text-sm leading-7 text-muted-foreground">Explore individual vendor collections, product details and availability from each approved storefront.</p>
            </article>
            <article className="space-y-4 border border-border bg-background p-8">
              <Globe className="h-8 w-8 text-primary" />
              <h3 className="font-serif text-xl font-semibold text-foreground">Connected checkout</h3>
              <p className="text-sm leading-7 text-muted-foreground">Shop through a hosted Shopify checkout, with order and fulfilment workflows connected to vendor operations.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="py-20 md:py-24">
        <div className="container mx-auto px-4">
          <div className="bg-gradient-gold rounded-sm p-10 md:p-16 text-center max-w-4xl mx-auto">
            <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary-foreground/80">For Designers & Vendors</span>
            <h2 className="text-3xl md:text-5xl font-serif font-bold text-primary-foreground mt-3 mb-4">
              Build Your Afrotextile Storefront
            </h2>
            <p className="text-primary-foreground/90 font-sans mb-8 max-w-2xl mx-auto">
              Apply to open your storefront, manage products and stock through Shopify, and present your collections to shoppers exploring African fashion.
            </p>
            <Button asChild size="lg" className="bg-background text-foreground hover:bg-background/90 text-base px-8">
              <Link to="/vendor">Become a Vendor <ArrowRight className="w-4 h-4 ml-2" /></Link>
            </Button>
          </div>
        </div>
      </section>

      <section className="py-20 md:py-24 bg-card">
        <div className="container mx-auto px-4 text-center max-w-2xl">
          <span className="font-sans text-xs uppercase tracking-[0.3em] text-primary">Launch updates</span>
          <h2 className="text-3xl md:text-4xl font-serif font-bold text-foreground mt-3 mb-4">Stay Connected to Afrotextile</h2>
          <p className="text-muted-foreground font-sans mb-4">
            Register your interest in future collection launches and vendor updates.
          </p>
          <p className="mb-8 text-xs text-muted-foreground">This is an early-access interest list. Email delivery and campaign subscriptions are not active yet.</p>
          <form onSubmit={handleNewsletterSubmit} className="flex flex-col gap-3 max-w-md mx-auto">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Your email address"
              className="flex-1 h-11 px-4 rounded-sm bg-muted border border-border text-foreground placeholder:text-muted-foreground font-sans text-sm focus:outline-none focus:border-primary transition-colors"
              required
            />
            <label className="flex items-start gap-2 text-left text-xs leading-5 text-muted-foreground">
              <input
                type="checkbox"
                className="mt-1"
                checked={newsletterConsent}
                onChange={(event) => setNewsletterConsent(event.target.checked)}
                required
              />
              I agree that Afrotextile may retain my email address and consent preference for future launch communications.
            </label>
            {newsletterError && <p role="alert" className="text-left text-sm text-destructive">{newsletterError}</p>}
            {newsletterMessage && <p role="status" className="text-left text-sm text-primary">{newsletterMessage}</p>}
            <Button type="submit" variant="hero" className="h-11 px-6" disabled={newsletterSubmitting || !newsletterConsent}>
              {newsletterSubmitting ? "Recording…" : "Join the interest list"}
            </Button>
          </form>
        </div>
      </section>
    </div>
  );
};

export default HomePage;