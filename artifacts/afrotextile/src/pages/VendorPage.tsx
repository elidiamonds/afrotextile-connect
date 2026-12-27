import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { useParams, Link } from "react-router-dom";
import {
  Star,
  BadgeCheck,
  MapPin,
  MessageCircle,
  ArrowLeft,
  Package,
  Bookmark,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import ProductCard from "@/components/ProductCard";
import {
  getGetStorefrontQueryKey,
  useGetStorefront,
} from "@workspace/api-client-react";
import { mapApiProduct } from "@/lib/product-mapper";
import type { Product } from "@/types";

const SAVED_VENDORS_KEY = "afrotextile-saved-vendors-v1";

function readSavedVendors(): string[] {
  try {
    const saved = localStorage.getItem(SAVED_VENDORS_KEY);
    const parsed: unknown = saved ? JSON.parse(saved) : [];
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === "string")
      : [];
  } catch {
    return [];
  }
}

const VendorPage = () => {
  const { id } = useParams<{ id: string }>();
  const { isSignedIn, getToken } = useAuth();
  const [saveError, setSaveError] = useState("");
  const [savedVendorIds, setSavedVendorIds] = useState<string[]>(readSavedVendors);
  const {
    data: storedVendor,
    isLoading,
    isError,
  } = useGetStorefront(id ?? "", {
    query: {
      queryKey: getGetStorefrontQueryKey(id ?? ""),
      retry: false,
    },
  });
  const shopifyProductsQuery = useQuery({
    queryKey: ["shopify-public-vendor-products", id],
    queryFn: async () => {
      const response = await fetch("/api/shopify/storefronts/" + encodeURIComponent(id ?? "") + "/products");
      const payload = await response.json() as Product[] | { error?: string };
      if (!response.ok) {
        const message = !Array.isArray(payload) && payload.error ? payload.error : "Vendor products could not be loaded."; 
        throw new Error(message);
      }
      if (!Array.isArray(payload)) throw new Error("The vendor product response was invalid.");
      return payload;
    },
    enabled: Boolean(storedVendor?.id && storedVendor.status === "approved"),
    staleTime: 60_000,
  });
  const internalVendorProducts = (storedVendor?.products ?? []).map(mapApiProduct);
  const shopifyVendorProducts = shopifyProductsQuery.data ?? [];
  const vendorProducts: Product[] = [
    ...shopifyVendorProducts,
    ...internalVendorProducts.filter((product) =>
      !shopifyVendorProducts.some((shopifyProduct) => shopifyProduct.id === product.id),
    ),
  ];
  const vendor = storedVendor
    ? {
        id: storedVendor.id,
        name: storedVendor.businessName,
        logo: storedVendor.logoUrl ?? "",
        description: storedVendor.description,
        location: storedVendor.location,
        productCount: vendorProducts.length,
        rating: 0,
        verified: storedVendor.status === "approved",
      }
    : undefined;
  const isSaved = vendor ? savedVendorIds.includes(vendor.id) : false;

  useEffect(() => {
    if (!isSignedIn || !vendor) return;
    let active = true;
    (async () => {
      try {
        const token = await getToken();
        const localIds = readSavedVendors();
        const response = await fetch("/api/vendor-follows", { headers: { Authorization: `Bearer ${token}` } });
        if (!response.ok) return;
        const saved = await response.json() as Array<{ vendorId: string }>;
        const alreadySaved = new Set(saved.map(item => item.vendorId));
        await Promise.allSettled(localIds.filter(localId => !alreadySaved.has(localId)).map(async localId => {
          const result = await fetch(`/api/vendor-follows/${encodeURIComponent(localId)}`, { method: "PUT", headers: { Authorization: `Bearer ${token}` } });
          if (result.ok) alreadySaved.add(localId);
        }));
        if (active) {
          setSavedVendorIds([...alreadySaved]);
          try { localStorage.setItem(SAVED_VENDORS_KEY, JSON.stringify(localIds.filter(localId => !alreadySaved.has(localId)))); } catch { /* optional migration cache */ }
        }
      } catch { /* A failed sync does not break browsing. */ }
    })();
    return () => { active = false; };
  }, [isSignedIn, vendor?.id, getToken]);

  const toggleSavedVendor = async () => {
    if (!vendor) return;
    setSaveError("");
    if (isSignedIn) {
      try {
        const token = await getToken();
        const response = await fetch(`/api/vendor-follows/${encodeURIComponent(vendor.id)}`, {
          method: isSaved ? "DELETE" : "PUT",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!response.ok) {
          const result = await response.json().catch(() => ({}));
          throw new Error(result.error || "Could not update saved vendors.");
        }
        setSavedVendorIds(current => isSaved ? current.filter(x => x !== vendor.id) : [...current, vendor.id]);
      } catch (error) {
        setSaveError(error instanceof Error ? error.message : "Could not save vendor.");
      }
      return;
    }
    const next = isSaved ? savedVendorIds.filter(x => x !== vendor.id) : [...savedVendorIds, vendor.id];
    setSavedVendorIds(next);
    try { localStorage.setItem(SAVED_VENDORS_KEY, JSON.stringify(next)); } catch { /* storage may be unavailable */ }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen pt-32 text-center text-muted-foreground">
        Loading storefront…
      </div>
    );
  }

  if (isError || !vendor) {
    return (
      <div className="min-h-screen pt-24 flex items-center justify-center">
        <div className="text-center">
          <p className="text-muted-foreground font-sans mb-4">
            Vendor not found.
          </p>
          <Button asChild variant="hero">
            <Link to="/shop">Browse Marketplace</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen pt-16 pb-16">
      <div className="relative h-64 md:h-80 overflow-hidden bg-card">
        {vendor.logo && (
          <img
            src={vendor.logo}
            alt={vendor.name}
            className="w-full h-full object-cover opacity-30"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-background via-background/60 to-transparent" />
      </div>

      <div className="container mx-auto px-4 -mt-24 relative z-10">
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors font-sans mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Back to marketplace
        </Link>

        <div className="bg-card border border-border rounded-sm p-6 md:p-8 mb-10">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-28 h-28 md:w-32 md:h-32 rounded-full overflow-hidden bg-muted border-4 border-background flex-shrink-0">
              {vendor.logo ? (
                <img
                  src={vendor.logo}
                  alt={vendor.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-gold font-serif text-4xl font-bold text-primary-foreground">
                  {vendor.name.charAt(0)}
                </div>
              )}
            </div>
            <div className="flex-1 space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-3xl md:text-4xl font-serif font-bold text-foreground">
                  {vendor.name}
                </h1>
                {vendor.verified && (
                  <>
                    <BadgeCheck className="w-6 h-6 text-primary" />
                    <span className="text-xs font-sans uppercase tracking-wider text-primary border border-primary/30 px-2 py-0.5 rounded-full">
                      Verified
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap gap-4 text-sm font-sans text-muted-foreground">
                <span className="flex items-center gap-1">
                  <MapPin className="w-4 h-4" /> {vendor.location}
                </span>
                {vendor.rating > 0 && (
                  <span className="flex items-center gap-1">
                    <Star className="w-4 h-4 fill-primary text-primary" />{" "}
                    {vendor.rating} rating
                  </span>
                )}
                <span className="flex items-center gap-1">
                  <Package className="w-4 h-4" /> {vendor.productCount} products
                </span>
              </div>
              <p className="text-muted-foreground font-sans leading-relaxed max-w-2xl">
                {vendor.description}
              </p>
            </div>
            <div className="flex gap-2 w-full md:w-auto">
              <Button asChild variant="hero" className="flex-1 md:flex-none">
                <Link to={`/messages?vendorId=${vendor.id}`}>
                  <MessageCircle className="w-4 h-4 mr-2" /> Message vendor
                </Link>
              </Button>
              <Button
                type="button"
                variant="heroOutline"
                className="flex-1 md:flex-none"
                onClick={toggleSavedVendor}
                aria-pressed={isSaved}
              >
                <Bookmark className="w-4 h-4 mr-2" />
                {isSaved ? "Saved" : "Save vendor"}
              </Button>
            </div>
          </div>
          <p className="mt-5 border-t border-border pt-3 text-xs text-muted-foreground">
            {isSignedIn ? "Saved vendors sync to your account." : "Saved locally on this device until you sign in."} Messaging is private to the signed-in customer and vendor.
          </p>
        </div>

        <div className="mb-8">
          <h2 className="text-2xl font-serif font-bold text-foreground mb-2">
            Storefront
          </h2>
          <p className="text-sm text-muted-foreground font-sans">
            {vendorProducts.length} products from {vendor.name}
          </p>
        </div>

        {shopifyProductsQuery.isLoading ? (
          <div role="status" className="py-16 text-center text-sm text-muted-foreground">Loading vendor products…</div>
        ) : shopifyProductsQuery.isError ? (
          <div role="alert" className="py-12 text-center">
            <p className="text-sm text-muted-foreground">Shopify products could not be loaded. {shopifyProductsQuery.error instanceof Error ? shopifyProductsQuery.error.message : ""}</p>
            <Button type="button" variant="outline" className="mt-4" onClick={() => void shopifyProductsQuery.refetch()}>Try again</Button>
          </div>
        ) : vendorProducts.length > 0 ? (
          <div className="grid grid-cols-2 gap-6 md:grid-cols-3 lg:grid-cols-4">
            {vendorProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        ) : (
          <div className="py-16 text-center font-sans text-muted-foreground">
            This vendor has not published products yet.
          </div>
        )}
      </div>
    </div>
  );
};

export default VendorPage;
