import { Router, type IRouter, type Request } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import { db, shopifyVendorProductsTable, shopifyVendorProductHistoryTable, vendorsTable } from "@workspace/db";
import { desc, eq } from "drizzle-orm";
import { hasAdministratorAccess } from "../lib/adminAccess";
import { ShopifyAdminError, shopifyAdminRequest as admin } from "../lib/shopifyAdminClient";

const router: IRouter = Router();
type Variant = {
  id: string;
  price: string;
  compareAtPrice: string | null;
  inventoryQuantity: number;
  inventoryItem: { id: string; tracked: boolean;
    inventoryLevel: { quantities: Array<{ name: string; quantity: number }> } | null };
  selectedOptions: Array<{ name: string; value: string }>;
};
type ShopProduct = {
  id: string; title: string; descriptionHtml: string; productType: string;
  status: string; updatedAt: string;
  options: Array<{ id: string; name: string; optionValues: Array<{ name: string }> }>;
  media: { nodes: Array<{ id: string; originalSource?: string;
    image?: { url: string } | null }> };
  collections: { nodes: Array<{ id: string; ruleSet: unknown | null }> };
  variants: { nodes: Variant[] };
};
const PRODUCT_FIELDS = `id title descriptionHtml productType status updatedAt
  options { id name optionValues { name } }
  media(first: 20) { nodes { id ... on MediaImage { image { url } } } }
  collections(first: 50) { nodes { id ruleSet { appliedDisjunctively } } }
  variants(first: 100) { nodes {
    id price compareAtPrice inventoryQuantity selectedOptions { name value }
    inventoryItem { id tracked inventoryLevel(locationId: $locationId) {
      quantities(names: ["available"]) { name quantity }
    } }
  } }`;
const PRODUCT_QUERY = `query($id: ID!, $locationId: ID!) {
  product(id: $id) { ${PRODUCT_FIELDS} }
}`;

type VariantInput = { size: string; color: string; inventory: number; expectedInventory: number | null };
type CatalogInput = {
  title: string; description: string; category: string;
  imageUrl: string | null;
  price: string; compareAtPrice: string | null;
  variants: VariantInput[]; collectionId: string | null;
  status: "draft" | "published" | "archived";
};
function parseInput(value: unknown): CatalogInput | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const title = typeof v.title === "string" ? v.title.trim() : "";
  const description = typeof v.description === "string" ? v.description.trim() : "";
  const category = typeof v.category === "string" ? v.category.trim() : "";
  const price = Number(v.price);
  const compare = v.compareAtPrice == null || v.compareAtPrice === "" ? null : Number(v.compareAtPrice);
  const collectionId = v.collectionId == null || v.collectionId === "" ? null : v.collectionId;
  const imageUrl = v.imageUrl == null || v.imageUrl === "" ? null : v.imageUrl;
  if (!title || title.length > 255 || !description || !category || category.length > 255 ||
      !Number.isFinite(price) || price < 0 || Math.abs(price * 100 - Math.round(price * 100)) > 1e-6 ||
      (compare !== null && (!Number.isFinite(compare) || compare < 0 ||
        Math.abs(compare * 100 - Math.round(compare * 100)) > 1e-6)) ||
      !["draft", "published", "archived"].includes(String(v.status)) ||
      (imageUrl !== null && (typeof imageUrl !== "string" || imageUrl.length > 2048 ||
        !/^https:\/\/[^/]+\/.+/i.test(imageUrl))) ||
      (collectionId !== null && (typeof collectionId !== "string" || !/^gid:\/\/shopify\/Collection\/\d+$/.test(collectionId))) ||
      !Array.isArray(v.variants) || v.variants.length < 1 || v.variants.length > 100) return null;
  const variants: VariantInput[] = [];
  const keys = new Set<string>();
  for (const item of v.variants) {
    if (!item || typeof item !== "object") return null;
    const size = typeof item.size === "string" ? item.size.trim() : "";
    const color = typeof item.color === "string" ? item.color.trim() : "";
    const inventory = item.inventory;
    const expectedInventory = item.expectedInventory == null ? null : item.expectedInventory;
    const key = JSON.stringify([size.toLowerCase(), color.toLowerCase()]);
    if (size.length > 100 || color.length > 100 || !Number.isInteger(inventory) ||
        inventory < 0 || (expectedInventory !== null &&
          (!Number.isInteger(expectedInventory) || expectedInventory < 0)) || keys.has(key)) return null;
    keys.add(key);
    variants.push({ size, color, inventory, expectedInventory: expectedInventory as number | null });
  }
  // Each option must be present for every variant; Shopify rejects partial option sets.
  if (variants.some((variant) => Boolean(variant.size) !== Boolean(variants[0].size) ||
      Boolean(variant.color) !== Boolean(variants[0].color))) return null;
  if (variants.length > 1 && !variants[0].size && !variants[0].color) return null;
  return {
    title, description, category, price: price.toFixed(2),
    compareAtPrice: compare === null ? null : compare.toFixed(2),
    collectionId: collectionId as string | null, imageUrl: imageUrl as string | null, variants,
    status: v.status as CatalogInput["status"],
  };
}
const escapeHtml = (value: string) =>
  value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;").replaceAll("'", "&#39;");

async function access(req: Request, vendorId: string, readOnly = false) {
  const userId = getAuth(req).userId;
  if (!userId) return { error: 401, message: "Sign in required." } as const;
  const [vendor] = await db.select().from(vendorsTable).where(eq(vendorsTable.id, vendorId));
  if (!vendor) return { error: 404, message: "Vendor not found." } as const;
  if (vendor.ownerUserId !== userId) {
    const user = await clerkClient.users.getUser(userId);
    const reviewer = readOnly && (
      user.publicMetadata.role === "vendor_reviewer" ||
      user.publicMetadata.role === "vendor-reviewer" ||
      user.publicMetadata.vendorReviewer === true
    );
    if (!hasAdministratorAccess(user) && !reviewer) {
      return { error: 403, message: "Vendor access required." } as const;
    }
  }
  if (vendor.status !== "approved") return { error: 403, message: "Only approved vendors can manage Shopify products." } as const;
  return { vendor, userId };
}
async function loadProduct(id: string, locationId: string): Promise<ShopProduct | null> {
  const result = await admin<{ product: ShopProduct | null }>(PRODUCT_QUERY, { id, locationId });
  return result.product;
}
function availableAtLocation(variant: Variant): number {
  return variant.inventoryItem.inventoryLevel?.quantities
    .find((quantity) => quantity.name === "available")?.quantity ?? 0;
}
async function ownedProduct(req: Request, id: string, readOnly = false) {
  const [mapping] = await db.select().from(shopifyVendorProductsTable)
    .where(eq(shopifyVendorProductsTable.productId, id));
  if (!mapping) return { error: 404, message: "Shopify product not found in your catalog." } as const;
  const permission = await access(req, mapping.vendorId, readOnly);
  return { ...permission, mapping };
}
async function record(productId: string, actorUserId: string, action: string) {
  await db.insert(shopifyVendorProductHistoryTable).values({ productId, actorUserId, action });
}
async function catalogOptions() {
  const result = await admin<{
    locations: { nodes: Array<{ id: string; name: string }> };
    currentAppInstallation: { publication: { id: string } | null } | null;
    collections: { nodes: Array<{ id: string; title: string; ruleSet: unknown | null }> };
  }>(`query { locations(first: 1, includeInactive: false, sortKey: ID) { nodes { id name } }
    currentAppInstallation { publication { id } }
    collections(first: 100) { nodes { id title ruleSet { appliedDisjunctively } } }`);
  return result;
}
function variantKey(size: string, color: string) { return JSON.stringify([size, color]); }
function selected(variant: Variant) {
  return variantKey(
    variant.selectedOptions.find((option) => option.name === "Size")?.value ?? "",
    variant.selectedOptions.find((option) => option.name === "Color")?.value ?? "",
  );
}
function variantValues(variant: VariantInput) {
  return [
    ...(variant.size ? [{ optionName: "Size", name: variant.size }] : []),
    ...(variant.color ? [{ optionName: "Color", name: variant.color }] : []),
  ];
}
async function syncVariants(product: ShopProduct, input: CatalogInput, locationId: string) {
  const removedOptions = product.options.filter((option) =>
    (option.name === "Size" && !input.variants[0].size) ||
    (option.name === "Color" && !input.variants[0].color));
  if (removedOptions.length) {
    await admin(`mutation($productId: ID!, $options: [ID!]!) {
      productOptionsDelete(productId: $productId, options: $options,
        strategy: DEFAULT) { userErrors { field message } }
    }`, { productId: product.id, options: removedOptions.map((option) => option.id) });
    product = (await loadProduct(product.id, locationId))!;
  }
  const desired = new Set(input.variants.map((v) => variantKey(v.size, v.color)));
  const existing = new Map(product.variants.nodes.map((v) => [selected(v), v]));
  const missing = input.variants.filter((v) => !existing.has(variantKey(v.size, v.color)));
  if (missing.length) {
    const additions = [
      ["Size", [...new Set(input.variants.map((v) => v.size).filter(Boolean))]],
      ["Color", [...new Set(input.variants.map((v) => v.color).filter(Boolean))]],
    ] as const;
    for (const [name, values] of additions) {
      if (!values.length) continue;
      const option = product.options.find((o) => o.name === name);
      if (!option) {
        await admin(`mutation($productId: ID!, $options: [OptionCreateInput!]!) {
          productOptionsCreate(productId: $productId, options: $options,
            variantStrategy: LEAVE_AS_IS) { userErrors { field message } }
        }`, { productId: product.id, options: [{ name, values: values.map((value) => ({ name: value })) }] });
      } else {
        const known = new Set(option.optionValues.map((v) => v.name));
        const newValues = values.filter((value) => !known.has(value));
        if (newValues.length) {
          await admin(`mutation($productId: ID!, $option: OptionUpdateInput!,
            $values: [OptionValueCreateInput!]!) {
            productOptionUpdate(productId: $productId, option: $option,
              optionValuesToAdd: $values) { userErrors { field message } }
          }`, { productId: product.id, option: { id: option.id },
            values: newValues.map((value) => ({ name: value })) });
        }
      }
    }
    await admin(`mutation($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
      productVariantsBulkCreate(productId: $productId, variants: $variants,
        strategy: REMOVE_STANDALONE_VARIANT) { userErrors { field message } }
    }`, { productId: product.id, variants: missing.map((v) => ({
      price: input.price, compareAtPrice: input.compareAtPrice,
      optionValues: variantValues(v),
    })) });
    product = (await loadProduct(product.id, locationId))!;
  }
  const updates = input.variants.map((v) => {
    const match = product.variants.nodes.find((item) => selected(item) === variantKey(v.size, v.color));
    if (!match) throw new ShopifyAdminError(`Shopify did not create variant ${v.size} ${v.color}.`);
    return { id: match.id, price: input.price, compareAtPrice: input.compareAtPrice };
  });
  await admin(`mutation($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
    productVariantsBulkUpdate(productId: $productId, variants: $variants) { userErrors { field message } }
  }`, { productId: product.id, variants: updates });
  product = (await loadProduct(product.id, locationId))!;
  for (const desiredVariant of input.variants) {
    const variant = product.variants.nodes.find((v) =>
      selected(v) === variantKey(desiredVariant.size, desiredVariant.color));
    if (!variant) throw new ShopifyAdminError("Shopify variant could not be loaded.");
    await admin(`mutation($id: ID!, $input: InventoryItemInput!) {
      inventoryItemUpdate(id: $id, input: $input) { userErrors { field message } }
    }`, { id: variant.inventoryItem.id, input: { tracked: true } });
    await admin(`mutation($inventoryItemId: ID!, $locationId: ID!) {
      inventoryActivate(inventoryItemId: $inventoryItemId, locationId: $locationId) {
        userErrors { field message }
      }
    }`, { inventoryItemId: variant.inventoryItem.id, locationId });
    const levels = await admin<{
      inventoryItem: { inventoryLevel: {
        quantities: Array<{ name: string; quantity: number }>;
      } | null } | null;
    }>(`query($id: ID!, $locationId: ID!) {
      inventoryItem(id: $id) {
        inventoryLevel(locationId: $locationId) {
          quantities(names: ["available"]) { name quantity }
        }
      }
    }`, { id: variant.inventoryItem.id, locationId });
    const available = levels.inventoryItem?.inventoryLevel?.quantities
      .find((quantity) => quantity.name === "available")?.quantity;
    if (available === undefined) throw new ShopifyAdminError("Shopify inventory location could not be loaded.");
    if (desiredVariant.expectedInventory !== null && available !== desiredVariant.expectedInventory) {
      throw new ShopifyAdminError("Stock at the managed Shopify location changed. Refresh before saving.");
    }
    await admin(`mutation($input: InventorySetQuantitiesInput!) {
      inventorySetQuantities(input: $input) { userErrors { field message } }
    }`, { input: { name: "available", reason: "correction",
      quantities: [{ inventoryItemId: variant.inventoryItem.id, locationId,
        quantity: desiredVariant.inventory, changeFromQuantity: available }] } });
  }
  const obsolete = product.variants.nodes.filter((v) => !desired.has(selected(v))).map((v) => v.id);
  if (obsolete.length) {
    await admin(`mutation($productId: ID!, $variantsIds: [ID!]!) {
      productVariantsBulkDelete(productId: $productId, variantsIds: $variantsIds) {
        userErrors { field message }
      }
    }`, { productId: product.id, variantsIds: obsolete });
  }
  const verified = await loadProduct(product.id, locationId);
  for (const desiredVariant of input.variants) {
    const variant = verified?.variants.nodes.find((v) =>
      selected(v) === variantKey(desiredVariant.size, desiredVariant.color));
    if (!variant || !variant.inventoryItem.tracked ||
        availableAtLocation(variant) !== desiredVariant.inventory) {
      throw new ShopifyAdminError("Shopify did not confirm stock at the managed inventory location.");
    }
  }
}
async function syncProduct(product: ShopProduct, input: CatalogInput,
  options: Awaited<ReturnType<typeof catalogOptions>>) {
  const locationId = options.locations.nodes[0]?.id;
  if (!locationId) throw new ShopifyAdminError("Shopify has no active inventory location.");
  if (input.collectionId && !options.collections.nodes.some((c) => c.id === input.collectionId && !c.ruleSet)) {
    throw new ShopifyAdminError("Choose an available Shopify collection.");
  }
  const previous = product.collections.nodes.filter((c) => !c.ruleSet).map((c) => c.id);
  const previousMediaIds = new Set(product.media.nodes.map((m) => m.id));
  const oldImage = product.media.nodes.find((m) => m.image?.url)?.image?.url;
  const addImage = input.imageUrl && oldImage !== input.imageUrl;
  await admin(`mutation($product: ProductUpdateInput!, $media: [CreateMediaInput!]) {
    productUpdate(product: $product, media: $media) { userErrors { field message } }
  }`, { product: { id: product.id, title: input.title,
    descriptionHtml: `<p>${escapeHtml(input.description).replaceAll("\n", "<br>")}</p>`,
    productType: input.category, status: "DRAFT",
    collectionsToLeave: previous.filter((id) => id !== input.collectionId),
    collectionsToJoin: input.collectionId && !previous.includes(input.collectionId)
      ? [input.collectionId] : [] },
    media: addImage ? [{ mediaContentType: "IMAGE", originalSource: input.imageUrl,
      alt: input.title }] : [] });
  product = (await loadProduct(product.id, locationId))!;
  if (addImage && product.media.nodes.length > 1) {
    const added = product.media.nodes.find((media) =>
      !previousMediaIds.has(media.id));
    if (added) {
      await admin(`mutation($id: ID!, $moves: [MoveInput!]!) {
        productReorderMedia(id: $id, moves: $moves) { mediaUserErrors { field message } }
      }`, { id: product.id, moves: [{ id: added.id, newPosition: "0" }] });
    }
  }
  await syncVariants(product, input, locationId);
  if (input.status === "published") {
    const publicationId = options.currentAppInstallation?.publication?.id;
    if (!publicationId) throw new ShopifyAdminError("Shopify Sales Channel publication is not provisioned yet.");
    await admin(`mutation($product: ProductUpdateInput!) {
      productUpdate(product: $product) { userErrors { field message } }
    }`, { product: { id: product.id, status: "ACTIVE" } });
    const publication = await admin<{
      publishablePublish: {
        publishable: { publishedOnPublication: boolean } | null;
      };
    }>(`mutation($id: ID!, $input: [PublicationInput!]!, $publicationId: ID!) {
      publishablePublish(id: $id, input: $input) {
        publishable { publishedOnPublication(publicationId: $publicationId) }
        userErrors { field message }
      }
    }`, { id: product.id, input: [{ publicationId }], publicationId });
    if (!publication.publishablePublish.publishable?.publishedOnPublication) {
      throw new ShopifyAdminError("Shopify did not confirm storefront publication.");
    }
  } else if (input.status === "archived") {
    await admin(`mutation($product: ProductUpdateInput!) {
      productUpdate(product: $product) { userErrors { field message } }
    }`, { product: { id: product.id, status: "ARCHIVED" } });
  }
}
function respondError(req: Request, res: import("express").Response, error: unknown) {
  req.log.error({ err: error }, "Shopify vendor catalog request failed");
  res.status(error instanceof ShopifyAdminError ? 422 : 502)
    .json({ error: error instanceof Error ? error.message : "Shopify catalog unavailable." });
}
router.get("/shopify/vendor-catalog/options", async (req, res): Promise<void> => {
  try {
    const vendorId = String(req.query.vendorId ?? "");
    const permission = await access(req, vendorId);
    if (permission.error) { res.status(permission.error).json({ error: permission.message }); return; }
    const options = await catalogOptions();
    res.json({ collections: options.collections.nodes.filter((c) => !c.ruleSet),
      location: options.locations.nodes[0] ?? null,
      hasPublication: Boolean(options.currentAppInstallation?.publication) });
  } catch (error) { respondError(req, res, error); }
});
router.get("/shopify/vendors/:vendorId/products", async (req, res): Promise<void> => {
  try {
    const permission = await access(req, req.params.vendorId, true);
    if (permission.error) { res.status(permission.error).json({ error: permission.message }); return; }
    const mappings = await db.select().from(shopifyVendorProductsTable)
      .where(eq(shopifyVendorProductsTable.vendorId, req.params.vendorId));
    const options = await catalogOptions();
    const locationId = options.locations.nodes[0]?.id;
    if (!locationId) throw new ShopifyAdminError("Shopify has no active inventory location.");
    const products = await Promise.all(mappings.map(async (mapping) => ({
      productId: mapping.productId, product: await loadProduct(mapping.productId, locationId),
    })));
    res.setHeader("Cache-Control", "no-store");
    res.json(products);
  } catch (error) { respondError(req, res, error); }
});
router.get("/shopify/vendor-products/:id/history", async (req, res): Promise<void> => {
  try {
    const permission = await ownedProduct(req, req.params.id, true);
    if (permission.error) { res.status(permission.error).json({ error: permission.message }); return; }
    const entries = await db.select().from(shopifyVendorProductHistoryTable)
      .where(eq(shopifyVendorProductHistoryTable.productId, req.params.id))
      .orderBy(desc(shopifyVendorProductHistoryTable.changedAt));
    res.json(entries);
  } catch (error) { respondError(req, res, error); }
});
router.post("/shopify/vendors/:vendorId/products", async (req, res): Promise<void> => {
  const permission = await access(req, req.params.vendorId);
  if (permission.error) { res.status(permission.error).json({ error: permission.message }); return; }
  const input = parseInput(req.body);
  if (!input) { res.status(400).json({ error: "Check product details and variant stock." }); return; }
  try {
    const options = await catalogOptions();
    if (input.status === "published" && !options.currentAppInstallation?.publication) {
      throw new ShopifyAdminError("Shopify Sales Channel publication is not provisioned yet.");
    }
    if (!options.locations.nodes.length) throw new ShopifyAdminError("Shopify has no active inventory location.");
    if (input.collectionId && !options.collections.nodes.some((c) => c.id === input.collectionId && !c.ruleSet)) {
      throw new ShopifyAdminError("Choose an available Shopify collection.");
    }
    const result = await admin<{ productCreate: { product: ShopProduct | null } }>(
      `mutation($product: ProductCreateInput!) {
        productCreate(product: $product) { product { id } userErrors { field message } }
      }`, { product: { title: input.title, vendor: permission.vendor.businessName, status: "DRAFT",
        productOptions: [
          ...(input.variants[0].size ? [{ name: "Size", values: [...new Set(input.variants.map((v) => v.size))].map((name) => ({ name })) }] : []),
          ...(input.variants[0].color ? [{ name: "Color", values: [...new Set(input.variants.map((v) => v.color))].map((name) => ({ name })) }] : []),
        ] } });
    const id = result.productCreate.product?.id;
    if (!id) throw new ShopifyAdminError("Shopify did not create the product.");
    // Save ownership immediately: if later Shopify operations fail the draft remains editable.
    await db.insert(shopifyVendorProductsTable).values({ productId: id, vendorId: permission.vendor.id });
    await record(id, permission.userId, "created");
    await syncProduct((await loadProduct(id, options.locations.nodes[0].id))!, input, options);
    res.status(201).json({ productId: id, product: await loadProduct(id, options.locations.nodes[0].id) });
  } catch (error) { respondError(req, res, error); }
});
router.put("/shopify/vendor-products/:id", async (req, res): Promise<void> => {
  const permission = await ownedProduct(req, req.params.id);
  if (permission.error) { res.status(permission.error).json({ error: permission.message }); return; }
  const input = parseInput(req.body);
  if (!input) { res.status(400).json({ error: "Check product details and variant stock." }); return; }
  try {
    const options = await catalogOptions();
    const locationId = options.locations.nodes[0]?.id;
    if (!locationId) throw new ShopifyAdminError("Shopify has no active inventory location.");
    const product = await loadProduct(req.params.id, locationId);
    if (!product) { res.status(404).json({ error: "Shopify product was deleted." }); return; }
    if (req.get("If-Match") !== product.updatedAt) {
      res.status(409).json({ error: "Shopify product changed. Refresh before saving." }); return;
    }
    await syncProduct(product, input, options);
    await record(product.id, permission.userId, input.status === "archived" ? "archived" : "edited");
    res.json({ productId: product.id, product: await loadProduct(product.id, locationId) });
  } catch (error) { respondError(req, res, error); }
});

type ShopifyOrderNode = {
  id: string;
  name: string;
  createdAt: string;
  displayFinancialStatus: string | null;
  displayFulfillmentStatus: string | null;
  totalPriceSet: { shopMoney: { amount: string; currencyCode: string } };
  shippingAddress: {
    name: string | null; address1: string | null; address2: string | null;
    city: string | null; province: string | null; zip: string | null; country: string | null;
  } | null;
  lineItems: { nodes: Array<{
    id: string; title: string; sku: string | null; quantity: number;
    currentQuantity: number; fulfillmentStatus: string | null;
    variant: { title: string } | null;
    product: { id: string } | null;
    discountedUnitPriceSet: { shopMoney: { amount: string; currencyCode: string } };
  }> };
  fulfillmentOrders: { nodes: Array<{
    id: string; status: string;
    lineItems: { nodes: Array<{
      id: string; remainingQuantity: number;
      lineItem: { id: string; product: { id: string } | null };
    }> };
  }> };
};

const SHOPIFY_VENDOR_ORDERS_QUERY = `
  query AfrotextileVendorOrders($first: Int!) {
    orders(first: $first, sortKey: CREATED_AT, reverse: true) {
      nodes {
        id name createdAt displayFinancialStatus displayFulfillmentStatus
        totalPriceSet { shopMoney { amount currencyCode } }
        shippingAddress { name address1 address2 city province zip country }
        lineItems(first: 100) {
          nodes {
            id title sku quantity currentQuantity fulfillmentStatus
            variant { title }
            product { id }
            discountedUnitPriceSet { shopMoney { amount currencyCode } }
          }
        }
        fulfillmentOrders(first: 20) {
          nodes {
            id status
            lineItems(first: 100) {
              nodes {
                id remainingQuantity
                lineItem { id product { id } }
              }
            }
          }
        }
      }
    }
  }
`;

router.get("/shopify/vendors/:vendorId/orders", async (req, res): Promise<void> => {
  try {
    const permission = await access(req, req.params.vendorId, true);
    if (permission.error) {
      res.status(permission.error).json({ error: permission.message });
      return;
    }
    const actor = permission.vendor.ownerUserId === permission.userId
      ? null
      : await clerkClient.users.getUser(permission.userId);
    const canFulfill = permission.vendor.ownerUserId === permission.userId ||
      (actor ? hasAdministratorAccess(actor) : false);
    const mappings = await db.select().from(shopifyVendorProductsTable)
      .where(eq(shopifyVendorProductsTable.vendorId, permission.vendor.id));
    if (mappings.length === 0) {
      res.setHeader("Cache-Control", "no-store");
      res.json([]);
      return;
    }

    const ownedProductIds = new Set(mappings.map((mapping) => mapping.productId));
    const result = await admin<{ orders: { nodes: ShopifyOrderNode[] } }>(
      SHOPIFY_VENDOR_ORDERS_QUERY, { first: 50 },
    );

    const vendorOrders = result.orders.nodes.flatMap((order) => {
      const fulfillmentLines = order.fulfillmentOrders.nodes.flatMap((fulfillmentOrder) =>
        fulfillmentOrder.lineItems.nodes.map((line) => ({
          ...line,
          fulfillmentOrderId: fulfillmentOrder.id,
          fulfillmentOrderStatus: fulfillmentOrder.status,
        })),
      );
      const lines = order.lineItems.nodes.flatMap((line) => {
        const productId = line.product?.id;
        if (!productId || !ownedProductIds.has(productId)) return [];
        const fulfillment = fulfillmentLines.find((candidate) =>
          candidate.lineItem.id === line.id && candidate.lineItem.product?.id === productId,
        );
        const unitPrice = Number(line.discountedUnitPriceSet.shopMoney.amount);
        return [{
          id: line.id,
          title: line.title,
          sku: line.sku,
          variant: line.variant?.title ?? null,
          quantity: line.quantity,
          currentQuantity: line.currentQuantity,
          fulfillmentStatus: line.fulfillmentStatus,
          unitPrice,
          currencyCode: line.discountedUnitPriceSet.shopMoney.currencyCode,
          fulfillmentOrderId: fulfillment?.fulfillmentOrderId ?? null,
          fulfillmentOrderLineItemId: fulfillment?.id ?? null,
          remainingQuantity: fulfillment?.remainingQuantity ?? 0,
        }];
      });
      if (lines.length === 0) return [];
      const vendorSubtotal = lines.reduce((sum, line) =>
        sum + line.unitPrice * line.currentQuantity, 0,
      );
      return [{
        id: order.id,
        canFulfill,
        name: order.name,
        createdAt: order.createdAt,
        financialStatus: order.displayFinancialStatus,
        fulfillmentStatus: order.displayFulfillmentStatus,
        currencyCode: lines[0].currencyCode,
        vendorSubtotal: Number(vendorSubtotal.toFixed(2)),
        shippingAddress: order.shippingAddress,
        items: lines,
      }];
    });

    res.setHeader("Cache-Control", "no-store");
    res.json(vendorOrders);
  } catch (error) {
    respondError(req, res, error);
  }
});

router.post("/shopify/vendors/:vendorId/orders/:orderId/fulfill", async (req, res): Promise<void> => {
  try {
    const permission = await access(req, req.params.vendorId);
    if (permission.error) {
      res.status(permission.error).json({ error: permission.message });
      return;
    }
    const orderId = req.params.orderId;
    if (!/^gid:\/\/shopify\/Order\/\d+$/.test(orderId)) {
      res.status(400).json({ error: "A valid Shopify order ID is required." });
      return;
    }

    const requested = req.body?.items;
    if (!Array.isArray(requested) || requested.length < 1 || requested.length > 100) {
      res.status(400).json({ error: "Select between 1 and 100 order items to fulfill." });
      return;
    }
    const uniqueIds = new Set<string>();
    for (const item of requested) {
      if (!item || typeof item !== "object" ||
          typeof item.fulfillmentOrderLineItemId !== "string" ||
          !/^gid:\/\/shopify\/FulfillmentOrderLineItem\/\d+$/.test(item.fulfillmentOrderLineItemId) ||
          !Number.isInteger(item.quantity) || item.quantity < 1 ||
          uniqueIds.has(item.fulfillmentOrderLineItemId)) {
        res.status(400).json({ error: "Each fulfillment item must have a unique Shopify fulfillment line ID and a positive whole-number quantity." });
        return;
      }
      uniqueIds.add(item.fulfillmentOrderLineItemId);
    }

    const mappings = await db.select().from(shopifyVendorProductsTable)
      .where(eq(shopifyVendorProductsTable.vendorId, permission.vendor.id));
    const ownedProductIds = new Set(mappings.map((mapping) => mapping.productId));
    const orderResult = await admin<{
      order: {
        id: string;
        displayFinancialStatus: string | null;
        fulfillmentOrders: { nodes: Array<{
          id: string;
          status: string;
          lineItems: { nodes: Array<{
            id: string; remainingQuantity: number;
            lineItem: { product: { id: string } | null };
          }> };
        }> };
      } | null;
    }>(`
      query AfrotextileFulfillmentOrder($id: ID!) {
        order(id: $id) {
          id
          displayFinancialStatus
          fulfillmentOrders(first: 50) {
            nodes {
              id status
              lineItems(first: 100) {
                nodes { id remainingQuantity lineItem { product { id } } }
              }
            }
          }
        }
      }
    `, { id: orderId });

    if (!orderResult.order) {
      res.status(404).json({ error: "Shopify order not found." });
      return;
    }
    if (orderResult.order.displayFinancialStatus !== "PAID") {
      res.status(409).json({ error: "Only fully paid Shopify orders can be fulfilled." });
      return;
    }

    const fulfillmentGroups: Array<{
      fulfillmentOrderId: string;
      fulfillmentOrderLineItems: Array<{ id: string; quantity: number }>;
    }> = [];
    for (const item of requested as Array<{ fulfillmentOrderLineItemId: string; quantity: number }>) {
      let match: { fulfillmentOrderId: string; lineItemId: string; remainingQuantity: number } | null = null;
      for (const fulfillmentOrder of orderResult.order.fulfillmentOrders.nodes) {
        if (fulfillmentOrder.status !== "OPEN" && fulfillmentOrder.status !== "IN_PROGRESS") continue;
        const candidate = fulfillmentOrder.lineItems.nodes.find((line) =>
          line.id === item.fulfillmentOrderLineItemId &&
          Boolean(line.lineItem.product?.id && ownedProductIds.has(line.lineItem.product.id)),
        );
        if (candidate) {
          match = {
            fulfillmentOrderId: fulfillmentOrder.id,
            lineItemId: candidate.id,
            remainingQuantity: candidate.remainingQuantity,
          };
          break;
        }
      }
      if (!match) {
        res.status(403).json({ error: "One or more selected items do not belong to this vendor or order." });
        return;
      }
      if (item.quantity > match.remainingQuantity) {
        res.status(409).json({ error: "Requested fulfillment quantity exceeds the remaining quantity. Refresh the order and try again." });
        return;
      }
      let group = fulfillmentGroups.find((entry) => entry.fulfillmentOrderId === match!.fulfillmentOrderId);
      if (!group) {
        group = { fulfillmentOrderId: match.fulfillmentOrderId, fulfillmentOrderLineItems: [] };
        fulfillmentGroups.push(group);
      }
      group.fulfillmentOrderLineItems.push({ id: match.lineItemId, quantity: item.quantity });
    }

    const tracking = req.body?.trackingInfo;
    const trackingInfo = tracking && typeof tracking === "object"
      ? {
          ...(typeof tracking.company === "string" && tracking.company.trim()
            ? { company: tracking.company.trim().slice(0, 100) } : {}),
          ...(typeof tracking.number === "string" && tracking.number.trim()
            ? { number: tracking.number.trim().slice(0, 100) } : {}),
          ...(typeof tracking.url === "string" && /^https:\/\//i.test(tracking.url)
            ? { url: tracking.url } : {}),
        }
      : undefined;
    const result = await admin<{
      fulfillmentCreate: {
        fulfillment: { id: string; status: string; trackingInfo: Array<{ company: string | null; number: string | null; url: string | null }> } | null;
      };
    }>(`
      mutation AfrotextileCreateFulfillment($fulfillment: FulfillmentInput!, $message: String) {
        fulfillmentCreate(fulfillment: $fulfillment, message: $message) {
          fulfillment { id status trackingInfo { company number url } }
          userErrors { field message }
        }
      }
    `, {
      fulfillment: {
        notifyCustomer: req.body?.notifyCustomer === true,
        ...(trackingInfo ? { trackingInfo } : {}),
        lineItemsByFulfillmentOrder: fulfillmentGroups,
      },
      message: "Fulfilled by the Afrotextile vendor.",
    });

    res.status(201).json(result.fulfillmentCreate.fulfillment);
  } catch (error) {
    respondError(req, res, error);
  }
});


type PublicShopifyVariant = {
  id: string;
  title: string;
  price: string;
  compareAtPrice: string | null;
  inventoryQuantity: number;
  availableForSale: boolean;
  selectedOptions: Array<{ name: string; value: string }>;
  image: { url: string; altText: string | null } | null;
};
type PublicShopifyProduct = {
  id: string;
  handle: string;
  title: string;
  description: string;
  productType: string;
  tags: string[];
  status: string;
  publishedOnCurrentPublication: boolean;
  createdAt: string;
  featuredImage: { url: string; altText: string | null } | null;
  images: { nodes: Array<{ url: string; altText: string | null }> };
  variants: { nodes: PublicShopifyVariant[] };
};
const publicStorefrontCache = new Map<string, { expiresAt: number; products: unknown[] }>();

router.get("/shopify/storefronts/:vendorId/products", async (req, res): Promise<void> => {
  try {
    const vendorId = String(req.params.vendorId ?? "");
    const [vendor] = await db.select({
      id: vendorsTable.id,
      businessName: vendorsTable.businessName,
      location: vendorsTable.location,
      status: vendorsTable.status,
    }).from(vendorsTable).where(eq(vendorsTable.id, vendorId));
    if (!vendor || vendor.status !== "approved") {
      res.status(404).json({ error: "Approved storefront not found." });
      return;
    }

    const cached = publicStorefrontCache.get(vendorId);
    if (cached && cached.expiresAt > Date.now()) {
      res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
      res.json(cached.products);
      return;
    }

    const mappings = await db.select({ productId: shopifyVendorProductsTable.productId })
      .from(shopifyVendorProductsTable)
      .where(eq(shopifyVendorProductsTable.vendorId, vendorId));
    if (mappings.length === 0) {
      publicStorefrontCache.set(vendorId, { expiresAt: Date.now() + 60_000, products: [] });
      res.setHeader("Cache-Control", "public, max-age=60");
      res.json([]);
      return;
    }

    const ids = mappings.slice(0, 100).map((mapping) => mapping.productId);
    const result = await admin<{ shop: { currencyCode: string }; nodes: Array<PublicShopifyProduct | null> }>(`
      query AfrotextilePublicVendorProducts($ids: [ID!]!) {
        shop { currencyCode }
        nodes(ids: $ids) {
          ... on Product {
            id handle title description productType tags status
            publishedOnCurrentPublication createdAt
            featuredImage { url altText }
            images(first: 20) { nodes { url altText } }
            variants(first: 100) {
              nodes {
                id title price compareAtPrice inventoryQuantity availableForSale
                selectedOptions { name value }
                image { url altText }
              }
            }
          }
        }
      }
    `, { ids });

    const products = result.nodes.flatMap((product) => {
      if (!product || product.status !== "ACTIVE" || !product.publishedOnCurrentPublication) return [];
      const variants = product.variants.nodes.map((variant) => ({
        id: variant.id,
        title: variant.title,
        price: Number(variant.price),
        ...(variant.compareAtPrice && Number(variant.compareAtPrice) > Number(variant.price)
          ? { originalPrice: Number(variant.compareAtPrice) } : {}),
        currencyCode: result.shop.currencyCode,
        availableForSale: variant.availableForSale,
        quantityAvailable: variant.inventoryQuantity,
        options: variant.selectedOptions,
        ...(variant.image?.url ? { image: variant.image.url } : {}),
      }));
      const availableVariants = variants.filter((variant) => variant.availableForSale);
      const images = product.images.nodes.map((image) => image.url);
      if (images.length === 0 && product.featuredImage?.url) images.push(product.featuredImage.url);
      const price = variants[0]?.price ?? 0;
      const originalPrice = variants.find((variant) => variant.originalPrice)?.originalPrice;
      const optionLabels = variants.map((variant) => {
        const size = variant.options.find((option) => option.name.toLowerCase() === "size")?.value;
        return variant.options.length > 1 ? variant.title : size ?? (variant.title === "Default Title" ? "One size" : variant.title);
      });
      const fabricType = product.tags.find((tag) => /cotton|linen|silk|wool|ankara|kente|aso-oke|adire|lace|mudcloth/i.test(tag)) ?? "African textile";
      return [{
        id: product.handle,
        shopifyProductId: product.id,
        commerceSource: "shopify",
        name: product.title,
        price,
        ...(originalPrice !== undefined ? { originalPrice } : {}),
        images: images.length > 0 ? images : ["/placeholder.svg"],
        category: product.productType || "Fashion",
        vendor: vendor.businessName,
        vendorId,
        sizes: [...new Set(optionLabels)],
        fabricType,
        location: vendor.location,
        tags: product.tags,
        description: product.description,
        rating: 0,
        reviews: 0,
        inStock: availableVariants.length > 0,
        inventory: variants.reduce((sum, variant) => sum + Math.max(0, variant.quantityAvailable ?? 0), 0),
        isNew: Date.now() - new Date(product.createdAt).getTime() < 30 * 24 * 60 * 60 * 1000,
        variants,
      }];
    });

    publicStorefrontCache.set(vendorId, { expiresAt: Date.now() + 60_000, products });
    res.setHeader("Cache-Control", "public, max-age=60, stale-while-revalidate=300");
    res.json(products);
  } catch (error) {
    req.log.error({ err: error }, "Could not load Shopify vendor storefront");
    const previous = publicStorefrontCache.get(String(req.params.vendorId ?? ""));
    if (previous) {
      res.setHeader("Cache-Control", "public, max-age=30, stale-while-revalidate=300");
      res.setHeader("Warning", '110 - "Response is stale"');
      res.json(previous.products);
      return;
    }
    res.status(502).json({ error: error instanceof Error ? error.message : "Could not load vendor products." });
  }
});

export default router;