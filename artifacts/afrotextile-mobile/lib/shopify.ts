import { Platform } from "react-native";
import type { Product, ShopifyProductVariant } from "@/constants/mockData";

type ShopifyMoney = { amount: string; currencyCode: string };
type ShopifyRawProduct = {
  id: string;
  handle: string;
  title: string;
  description: string;
  vendor: string;
  productType: string;
  tags: string[];
  availableForSale: boolean;
  createdAt: string;
  featuredImage: { url: string; altText: string | null } | null;
  images: { nodes: Array<{ url: string; altText: string | null }> };
  priceRange: { minVariantPrice: ShopifyMoney };
  compareAtPriceRange: { minVariantPrice: ShopifyMoney };
  variants: { nodes: Array<{
    id: string;
    title: string;
    availableForSale: boolean;
    quantityAvailable: number | null;
    selectedOptions: Array<{ name: string; value: string }>;
    price: ShopifyMoney;
  }> };
};

type ShopifyProductsResponse = {
  nodes: ShopifyRawProduct[];
  pageInfo: {
    hasNextPage: boolean;
    hasPreviousPage: boolean;
    startCursor: string | null;
    endCursor: string | null;
  };
};

function apiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_BASE_URL?.trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (Platform.OS === "web") return "";
  throw new Error(
    "Afrotextile mobile is not connected to the API. Configure EXPO_PUBLIC_API_BASE_URL with the deployed API origin and rebuild the app.",
  );
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const base = apiBaseUrl();
  const response = await fetch(`${base}${path}`, {
    ...init,
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const text = await response.text();
  let payload: unknown = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    throw new Error("The Afrotextile API returned an unreadable response.");
  }
  if (!response.ok) {
    const message =
      payload && typeof payload === "object" && "error" in payload &&
      typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : `Request failed (${response.status}).`;
    throw new Error(message);
  }
  return payload as T;
}

function variantLabel(variant: ShopifyProductVariant): string {
  if (variant.selectedOptions.length > 1) return variant.title;
  const option = variant.selectedOptions[0];
  if (!option || option.value === "Default Title") return "One size";
  return option.value;
}

export function mapShopifyProduct(raw: ShopifyRawProduct): Product {
  const variants: ShopifyProductVariant[] = raw.variants.nodes.map((variant) => ({
    id: variant.id,
    title: variant.title,
    price: Number(variant.price.amount),
    currencyCode: variant.price.currencyCode,
    availableForSale: variant.availableForSale,
    quantityAvailable: variant.quantityAvailable,
    selectedOptions: variant.selectedOptions,
  }));
  const availableVariants = variants.filter((variant) => variant.availableForSale);
  const sizes = [...new Set(availableVariants.map(variantLabel))];
  const imageUrl = raw.featuredImage?.url || raw.images.nodes[0]?.url;
  const compareAt = Number(raw.compareAtPriceRange.minVariantPrice.amount);
  const currentPrice = Number(raw.priceRange.minVariantPrice.amount);
  const fabricTag = raw.tags.find((tag) =>
    /cotton|linen|silk|wool|ankara|kente|aso-oke|adire|lace|mudcloth/i.test(tag),
  );

  return {
    id: raw.handle,
    name: raw.title,
    price: currentPrice,
    ...(Number.isFinite(compareAt) && compareAt > currentPrice ? { originalPrice: compareAt } : {}),
    imageKey: "remote",
    ...(imageUrl ? { imageUrl } : {}),
    currencyCode: raw.priceRange.minVariantPrice.currencyCode,
    shopifyProductId: raw.id,
    variants,
    category: raw.productType || "Fashion",
    vendor: raw.vendor || "Afrotextile",
    vendorId: "",
    sizes,
    fabricType: fabricTag ?? "African textile",
    description: raw.description,
    rating: 0,
    reviews: 0,
    inStock: availableVariants.length > 0 && raw.availableForSale,
    isNew: Date.now() - new Date(raw.createdAt).getTime() < 30 * 24 * 60 * 60 * 1000,
  };
}

export function findVariantForSize(product: Product, size: string): ShopifyProductVariant | undefined {
  return product.variants?.find((variant) =>
    variant.availableForSale &&
    (variant.title === size ||
      (variant.selectedOptions.length === 1 && variant.selectedOptions[0]?.value === size) ||
      (size === "One size" && variant.selectedOptions.every((option) => option.value === "Default Title"))),
  );
}

export function priceForSize(product: Product, size: string): number {
  return findVariantForSize(product, size)?.price ?? product.price;
}

export function formatMobileMoney(amount: number, currencyCode = "USD"): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: "currency",
      currency: currencyCode,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currencyCode} ${amount.toFixed(2)}`;
  }
}

export async function getShopifyProducts(): Promise<Product[]> {
  const result = await apiRequest<ShopifyProductsResponse>("/api/shopify/products?first=50&sort=latest");
  return result.nodes.map(mapShopifyProduct);
}

export async function getShopifyProduct(handle: string): Promise<Product> {
  const raw = await apiRequest<ShopifyRawProduct>(
    `/api/shopify/products/${encodeURIComponent(handle)}`,
  );
  return mapShopifyProduct(raw);
}

export async function createShopifyCart(lines: Array<{ merchandiseId: string; quantity: number }>) {
  return apiRequest<{ id: string; checkoutUrl: string; totalQuantity: number }>(
    "/api/shopify/cart",
    { method: "POST", body: JSON.stringify({ lines }) },
  );
}
