import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Store } from "lucide-react";
import { getGetVendorQueryKey, useGetVendor } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import VendorProductManager from "@/components/VendorProductManager";
import VendorOrderManager from "@/components/VendorOrderManager";
import ShopifyVendorOrderManager from "@/components/ShopifyVendorOrderManager";

export default function VendorDashboardPage() {
  const { id = "" } = useParams<{ id: string }>();
  const vendorQuery = useGetVendor(id, { query: { enabled: Boolean(id), queryKey: getGetVendorQueryKey(id) } });
  const vendor = vendorQuery.data;

  if (!id) {
    return <main className="container mx-auto min-h-screen px-4 pb-16 pt-28"><h1 className="font-serif text-3xl font-bold">Vendor workspace</h1><p className="mt-3 text-muted-foreground">Open your vendor application to continue.</p><Button asChild className="mt-5"><Link to="/vendor">View vendor application</Link></Button></main>;
  }
  if (vendorQuery.isLoading) {
    return <main className="container mx-auto flex min-h-screen items-center justify-center px-4 pt-24"><Loader2 className="mr-3 h-5 w-5 animate-spin" />Loading your vendor workspace…</main>;
  }
  if (vendorQuery.isError || !vendor) {
    return <main className="container mx-auto min-h-screen px-4 pb-16 pt-28"><h1 className="font-serif text-3xl font-bold">Workspace unavailable</h1><p className="mt-3 text-muted-foreground">We could not load this vendor account. Check that you are signed in with the account that owns it.</p><Button variant="outline" className="mt-5" onClick={() => vendorQuery.refetch()}>Retry</Button></main>;
  }

  const approved = vendor.status === "approved";
  return (
    <main className="container mx-auto min-h-screen space-y-8 px-4 pb-16 pt-28">
      <header className="flex flex-col justify-between gap-4 border-b border-border pb-6 sm:flex-row sm:items-center">
        <div>
          <Link to="/vendor" className="mb-3 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" /> Vendor portal</Link>
          <p className="text-xs uppercase tracking-[0.3em] text-primary">Vendor workspace</p>
          <h1 className="mt-2 font-serif text-3xl font-bold text-foreground">{vendor.businessName}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{vendor.location} · {vendor.category}</p>
        </div>
        <span className={`inline-flex w-fit items-center gap-2 rounded-full border px-3 py-2 text-sm ${approved ? "border-primary/40 text-primary" : "border-border text-muted-foreground"}`}><Store className="h-4 w-4" />{approved ? "Approved vendor" : `Application ${vendor.status}`}</span>
      </header>
      {!approved ? (
        <section role="status" className="max-w-2xl rounded-sm border border-border bg-card p-6">
          <h2 className="font-serif text-2xl font-bold">Your application is under review</h2>
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{vendor.status === "rejected" ? "The review team has not approved this application. Please contact support for the review note and next steps." : "Thanks for applying. Product publishing and order fulfilment become available after the Afrotextile review team approves your business."}</p>
          {vendor.reviewNote && <p className="mt-3 rounded-sm bg-muted p-3 text-sm">Review note: {vendor.reviewNote}</p>}
          <Button asChild variant="outline" className="mt-5"><Link to="/contact">Contact support</Link></Button>
        </section>
      ) : (
        <div className="space-y-12">
          <VendorProductManager vendorId={vendor.id} approved={approved} />
          <VendorOrderManager vendorId={vendor.id} enabled={approved} />
          <ShopifyVendorOrderManager vendorId={vendor.id} />
        </div>
      )}
    </main>
  );
}
