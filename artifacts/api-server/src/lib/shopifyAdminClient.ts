const API_VERSION = "2026-04";

export class ShopifyAdminError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShopifyAdminError";
  }
}

export async function shopifyAdminRequest<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<T> {
  const shopDomain = process.env.SHOPIFY_STORE_DOMAIN?.trim();
  const adminToken = process.env.SHOPIFY_ADMIN_ACCESS_TOKEN;
  let endpoint: string;
  let headers: Record<string, string>;
  if (shopDomain && adminToken) {
    const normalizedDomain = shopDomain.replace(/^https?:\/\//i, "").replace(/\/$/, "");
    if (!/^[a-z0-9][a-z0-9.-]*\.myshopify\.com$/i.test(normalizedDomain)) {
      throw new ShopifyAdminError("SHOPIFY_STORE_DOMAIN must be the store's *.myshopify.com domain.");
    }
    endpoint = `https://${normalizedDomain}/admin/api/${API_VERSION}/graphql.json`;
    headers = { "Content-Type": "application/json", "X-Shopify-Access-Token": adminToken };
  } else {
    const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
    const token = process.env.REPL_IDENTITY
      ? `repl ${process.env.REPL_IDENTITY}`
      : process.env.WEB_REPL_RENEWAL
        ? `depl ${process.env.WEB_REPL_RENEWAL}`
        : null;
    if (!hostname || !token) {
      throw new ShopifyAdminError("Configure SHOPIFY_STORE_DOMAIN and SHOPIFY_ADMIN_ACCESS_TOKEN, or connect Shopify through Replit.");
    }
    const protocol = hostname.startsWith("localhost") ? "http" : "https";
    endpoint = `${protocol}://${hostname}/api/v2/proxy/admin/api/${API_VERSION}/graphql.json`;
    headers = { "Content-Type": "application/json", "X-Replit-Token": token, "Connector-Name": "shopify-store" };
  }
  const response = await fetch(endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(30_000),
  });
  const payload = await response.json() as {
    data?: T;
    errors?: Array<{ message: string }>;
  };
  if (!response.ok || payload.errors?.length || !payload.data) {
    throw new ShopifyAdminError(
      payload.errors?.map((error) => error.message).join("; ") ||
        `Shopify Admin request failed (${response.status}). Reconnect Shopify if access has expired.`,
    );
  }
  const mutation = Object.values(payload.data as Record<string, unknown>).find(
    (value) => !!value && typeof value === "object",
  ) as Record<string, unknown> | undefined;
  const userErrors = Object.entries(mutation ?? {})
    .filter(([name, errors]) => name.toLowerCase().endsWith("usererrors") && Array.isArray(errors))
    .flatMap(([, errors]) => errors as Array<{ field?: string[]; message: string }>);
  if (userErrors.length) {
    throw new ShopifyAdminError(
      userErrors.map(({ field, message }) =>
        `${field?.join(".") || "Shopify"}: ${message}`,
      ).join("; "),
    );
  }
  return payload.data;
}