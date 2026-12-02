import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { Bookmark, MessageCircle, Store, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type SavedVendor = { vendorId: string; businessName: string; location: string; category: string; description: string; logoUrl: string | null; followedAt: string };

export default function SavedVendorsPage() {
  const { isSignedIn, getToken } = useAuth();
  const [items, setItems] = useState<SavedVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = async () => {
    setLoading(true); setError("");
    try {
      const token = await getToken();
      const response = await fetch("/api/vendor-follows", { headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error(response.status === 401 ? "Please sign in again." : "Saved vendors could not be loaded.");
      setItems(await response.json() as SavedVendor[]);
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to load saved vendors."); }
    finally { setLoading(false); }
  };
  useEffect(() => { if (isSignedIn) void load(); else setLoading(false); }, [isSignedIn]);
  const remove = async (vendorId: string) => {
    try {
      const token = await getToken();
      const response = await fetch(`/api/vendor-follows/${encodeURIComponent(vendorId)}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } });
      if (!response.ok) throw new Error("Could not remove this vendor.");
      setItems(current => current.filter(item => item.vendorId !== vendorId));
    } catch (e) { setError(e instanceof Error ? e.message : "Could not remove vendor."); }
  };
  return <div className="min-h-screen px-4 pb-16 pt-28"><div className="mx-auto max-w-4xl">
    <p className="text-xs uppercase tracking-[0.3em] text-primary">Your account</p><h1 className="mt-2 font-serif text-4xl font-bold">Saved vendors</h1><p className="mt-3 text-muted-foreground">Your followed storefronts, synced to your signed-in account.</p>
    {!isSignedIn ? <div className="mt-8 rounded border border-border p-8 text-center"><Bookmark className="mx-auto h-8 w-8 text-primary"/><p className="mt-3">Sign in to access your saved vendors across devices.</p><Button asChild className="mt-5" variant="hero"><Link to="/sign-in" state={{returnTo:"/saved-vendors"}}>Sign in</Link></Button></div>
    : loading ? <p className="py-12 text-center text-muted-foreground">Loading saved vendors…</p>
    : error ? <div role="alert" className="mt-6 text-destructive">{error}<Button variant="heroOutline" className="ml-3" onClick={()=>void load()}>Retry</Button></div>
    : items.length===0 ? <div className="mt-8 rounded border border-dashed border-border p-12 text-center"><Store className="mx-auto h-8 w-8 text-primary"/><h2 className="mt-3 font-serif text-xl">No saved vendors yet</h2><p className="mt-2 text-sm text-muted-foreground">Save a storefront to keep it close.</p><Button asChild className="mt-5" variant="hero"><Link to="/shop">Explore marketplace</Link></Button></div>
    : <div className="mt-8 grid gap-4 sm:grid-cols-2">{items.map(v=><article key={v.vendorId} className="rounded border border-border bg-card p-5"><div className="flex gap-4">{v.logoUrl?<img src={v.logoUrl} alt="" className="h-16 w-16 rounded-full object-cover"/>:<div className="flex h-16 w-16 items-center justify-center rounded-full bg-muted"><Store/></div>}<div className="min-w-0 flex-1"><h2 className="font-serif text-xl font-semibold">{v.businessName}</h2><p className="text-sm text-muted-foreground">{v.location} · {v.category}</p></div></div><p className="mt-3 line-clamp-2 text-sm text-muted-foreground">{v.description}</p><div className="mt-4 flex gap-2"><Button asChild variant="heroOutline" size="sm"><Link to={`/store/${v.vendorId}`}>Visit</Link></Button><Button asChild variant="heroOutline" size="sm"><Link to={`/messages?vendorId=${v.vendorId}`}><MessageCircle className="mr-1 h-4 w-4"/>Message</Link></Button><Button variant="ghost" size="sm" onClick={()=>void remove(v.vendorId)} aria-label={`Remove ${v.businessName} from saved vendors`}><Trash2 className="h-4 w-4"/></Button></div></article>)}</div>}
  </div></div>;
}
