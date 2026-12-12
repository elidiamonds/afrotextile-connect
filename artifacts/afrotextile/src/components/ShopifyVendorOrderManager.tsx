import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Loader2, PackageCheck, RefreshCw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

type ShopifyVendorOrderItem = {
  id: string;
  title: string;
  sku: string | null;
  variant: string | null;
  quantity: number;
  currentQuantity: number;
  fulfillmentStatus: string | null;
  unitPrice: number;
  currencyCode: string;
  fulfillmentOrderId: string | null;
  fulfillmentOrderLineItemId: string | null;
  remainingQuantity: number;
};

type ShopifyVendorOrder = {
  id: string;
  canFulfill: boolean;
  name: string;
  createdAt: string;
  financialStatus: string | null;
  fulfillmentStatus: string | null;
  currencyCode: string;
  vendorSubtotal: number;
  shippingAddress: {
    name: string | null;
    address1: string | null;
    address2: string | null;
    city: string | null;
    province: string | null;
    zip: string | null;
    country: string | null;
  } | null;
  items: ShopifyVendorOrderItem[];
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
  });
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || "Shopify request failed.");
  return payload;
}

function money(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(amount);
  } catch {
    return currency + " " + amount.toFixed(2);
  }
}

export default function ShopifyVendorOrderManager({ vendorId }: { vendorId: string }) {
  const { toast } = useToast();
  const client = useQueryClient();
  const queryKey = ["shopify-vendor-orders", vendorId];
  const orders = useQuery({
    queryKey,
    queryFn: () => request<ShopifyVendorOrder[]>(`/api/shopify/vendors/${encodeURIComponent(vendorId)}/orders`),
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
  const fulfill = useMutation({
    mutationFn: (input: { orderId: string; items: Array<{ fulfillmentOrderLineItemId: string; quantity: number }> }) =>
      request(`/api/shopify/vendors/${encodeURIComponent(vendorId)}/orders/${encodeURIComponent(input.orderId)}/fulfill`, {
        method: "POST",
        body: JSON.stringify({ items: input.items, notifyCustomer: false }),
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey });
      toast({ title: "Shopify fulfillment created", description: "The vendor items have been submitted to Shopify." });
    },
    onError: (error) => toast({
      title: "Could not fulfill this order",
      description: error instanceof Error ? error.message : "Refresh the order and try again.",
      variant: "destructive",
    }),
  });

  return (
    <section className="space-y-5 rounded-sm border border-border bg-card p-6 md:p-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="text-xs uppercase tracking-[0.3em] text-primary">Shopify orders</span>
          <h2 className="mt-2 font-serif text-2xl font-bold">Live customer orders</h2>
          <p className="mt-1 text-sm text-muted-foreground">Orders are read from Shopify. Fulfillment actions update Shopify directly.</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => void orders.refetch()} disabled={orders.isFetching}>
          {orders.isFetching ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}
          Refresh
        </Button>
      </div>

      {orders.isLoading && <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading Shopify orders…</div>}
      {orders.isError && (
        <div role="alert" className="flex flex-col items-start gap-3 border border-destructive/30 p-4 text-sm">
          <div className="flex items-center gap-2 text-destructive"><AlertCircle className="h-4 w-4" /> Shopify orders could not be loaded.</div>
          <p className="text-muted-foreground">{orders.error instanceof Error ? orders.error.message : "Check the Shopify connection and order permissions."}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void orders.refetch()}>Try again</Button>
        </div>
      )}
      {!orders.isLoading && !orders.isError && orders.data?.length === 0 && (
        <div className="border border-dashed border-border py-12 text-center">
          <PackageCheck className="mx-auto h-8 w-8 text-primary" />
          <h3 className="mt-3 font-serif text-xl font-bold">No Shopify orders yet</h3>
          <p className="mt-2 text-sm text-muted-foreground">Paid and unpaid Shopify orders containing your mapped products appear here.</p>
        </div>
      )}

      <div className="space-y-4">
        {orders.data?.map((order) => {
          const fulfillable = order.items.filter((item) =>
            item.fulfillmentOrderLineItemId && item.remainingQuantity > 0,
          );
          const currency = order.currencyCode || "USD";
          return (
            <article key={order.id} className="space-y-4 border border-border p-5">
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
                <div>
                  <p className="text-xs uppercase tracking-[0.2em] text-primary">{order.name}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{new Date(order.createdAt).toLocaleString()}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="outline" className="capitalize">{(order.financialStatus ?? "unknown").toLowerCase().replaceAll("_", " ")}</Badge>
                  <Badge variant="secondary" className="capitalize">{(order.fulfillmentStatus ?? "unfulfilled").toLowerCase().replaceAll("_", " ")}</Badge>
                </div>
              </header>
              <div className="grid gap-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Deliver to</p>
                  <p className="mt-1 text-foreground">{order.shippingAddress?.name || "Customer"}</p>
                  <p className="text-muted-foreground">{[order.shippingAddress?.address1, order.shippingAddress?.address2, order.shippingAddress?.city, order.shippingAddress?.province, order.shippingAddress?.zip, order.shippingAddress?.country].filter(Boolean).join(", ") || "Shipping address not available"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">Your items</p>
                  <p className="mt-1 font-serif text-xl text-primary">{money(order.vendorSubtotal, currency)}</p>
                  <p className="text-xs text-muted-foreground">Vendor subtotal before any vendor-side fees.</p>
                </div>
              </div>
              <div className="divide-y divide-border border-t border-border">
                {order.items.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-start justify-between gap-3 py-3 text-sm">
                    <div>
                      <p className="font-medium text-foreground">{item.title}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{item.variant || "Default variant"}{item.sku ? " · SKU " + item.sku : ""} · Ordered {item.quantity} · Remaining {item.remainingQuantity}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-foreground">{money(item.unitPrice * item.currentQuantity, currency)}</p>
                      <p className="text-xs capitalize text-muted-foreground">{(item.fulfillmentStatus ?? "unfulfilled").toLowerCase().replaceAll("_", " ")}</p>
                    </div>
                  </div>
                ))}
              </div>
              {fulfillable.length > 0 && order.financialStatus === "PAID" && order.canFulfill && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                  <p className="text-xs text-muted-foreground">{fulfillable.reduce((sum, item) => sum + item.remainingQuantity, 0)} unit(s) ready for fulfillment.</p>
                  <Button
                    type="button"
                    size="sm"
                    disabled={fulfill.isPending}
                    onClick={() => {
                      const confirmed = window.confirm(`Create a Shopify fulfillment for the remaining ${fulfillable.reduce((sum, item) => sum + item.remainingQuantity, 0)} vendor unit(s) in ${order.name}?`);
                      if (!confirmed) return;
                      fulfill.mutate({
                        orderId: order.id,
                        items: fulfillable.map((item) => ({
                          fulfillmentOrderLineItemId: item.fulfillmentOrderLineItemId!,
                          quantity: item.remainingQuantity,
                        })),
                      });
                    }}
                  >
                    {fulfill.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <PackageCheck className="mr-2 h-4 w-4" />}
                    Fulfill remaining items
                  </Button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
