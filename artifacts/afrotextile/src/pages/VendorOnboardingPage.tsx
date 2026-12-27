import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "@clerk/react";
import { useCreateVendor } from "@workspace/api-client-react";
import { Store, TrendingUp, Globe, Zap, ArrowRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const plans = [
  { name: "Starter", price: "Free", desc: "For new vendors getting started.", features: ["Up to 20 product listings", "Standard storefront"], featured: false },
  { name: "Growth", price: "Contact us", desc: "For established designers scaling up.", features: ["Expanded catalogue", "Custom branding", "Growth support"], featured: true },
  { name: "Enterprise", price: "Custom", desc: "For larger brands and fabric merchants.", features: ["Dedicated account support", "Custom integrations", "Priority assistance"], featured: false },
] as const;

const VendorOnboardingPage = () => {
  const { isLoaded, isSignedIn } = useAuth();
  const application = useCreateVendor();
  const [form, setForm] = useState({
    businessName: "", contactName: "", email: "", phone: "", location: "",
    category: "Fashion Designer", plan: "Starter" as "Starter" | "Growth" | "Enterprise",
    description: "", logoUrl: "",
  });
  const [submitted, setSubmitted] = useState<{ id: string; status: string } | null>(null);
  const [formError, setFormError] = useState("");

  const update = (field: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [field]: value }));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError("");
    try {
      const result = await application.mutateAsync({ data: {
        ...form,
        ...(form.logoUrl.trim() ? { logoUrl: form.logoUrl.trim() } : {}),
      } });
      setSubmitted({ id: result.id, status: result.status });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Your application could not be submitted.";
      setFormError(message.includes("409") || message.toLowerCase().includes("already")
        ? "An application already exists for this account. Please contact the Afrotextile team for an update."
        : message);
    }
  };

  const benefits = [
    { icon: Globe, title: "Global Reach", desc: "Present your African fashion and craft to buyers around the world." },
    { icon: Zap, title: "Simple Setup", desc: "Submit your business details and build your storefront after approval." },
    { icon: TrendingUp, title: "Grow with Insights", desc: "Manage catalogue items and fulfilment through your vendor workspace." },
    { icon: Store, title: "Your Brand, Your Store", desc: "Showcase your brand story, products and creative identity." },
  ];

  return (
    <div className="min-h-screen pt-24 pb-16">
      <div className="container mx-auto px-4">
        <section className="mx-auto mb-16 max-w-3xl space-y-6 text-center">
          <span className="inline-block rounded-full border border-primary/30 px-4 py-1.5 font-sans text-xs uppercase tracking-[0.3em] text-primary">Vendor Portal</span>
          <h1 className="font-serif text-4xl font-bold leading-tight text-foreground md:text-6xl">Sell Your Craft to <span className="text-gradient-gold">The World</span></h1>
          <p className="font-sans text-lg leading-relaxed text-muted-foreground">Apply to join Afrotextile as an African fashion designer, fabric merchant or artisan. Applications are reviewed before selling access is enabled.</p>
          <div className="flex flex-wrap justify-center gap-4">
            <Button asChild variant="hero" size="lg"><a href="#apply">Apply to become a vendor <ArrowRight className="ml-2 h-4 w-4" /></a></Button>
            <Button asChild variant="heroOutline" size="lg"><Link to="/contact">Talk to the team</Link></Button>
          </div>
        </section>

        <section className="mb-20 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit) => <article key={benefit.title} className="space-y-3 rounded-sm border border-border bg-card p-6">
            <div className="flex h-12 w-12 items-center justify-center rounded-sm bg-primary/10"><benefit.icon className="h-6 w-6 text-primary" /></div>
            <h2 className="font-serif text-lg font-semibold text-foreground">{benefit.title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{benefit.desc}</p>
          </article>)}
        </section>

        <section id="apply" className="mx-auto max-w-3xl scroll-mt-28 rounded-sm border border-border bg-card p-6 md:p-10">
          <div className="mb-8">
            <p className="text-xs uppercase tracking-[0.3em] text-primary">Vendor application</p>
            <h2 className="mt-2 font-serif text-3xl font-bold text-foreground">Tell us about your business</h2>
            <p className="mt-2 text-sm text-muted-foreground">Your application is saved to Afrotextile for review. You cannot publish products until it is approved.</p>
          </div>
          {!isLoaded ? <p className="text-sm text-muted-foreground">Checking your sign-in status…</p> : !isSignedIn ? (
            <div className="rounded-sm border border-border p-6">
              <p className="text-sm text-muted-foreground">Sign in or create an account before submitting a vendor application.</p>
              <div className="mt-4 flex flex-wrap gap-3"><Button asChild><Link to="/sign-in">Sign in</Link></Button><Button asChild variant="outline"><Link to="/sign-up">Create account</Link></Button></div>
            </div>
          ) : submitted ? (
            <div role="status" className="rounded-sm border border-primary/30 bg-primary/5 p-6">
              <CheckCircle2 className="h-8 w-8 text-primary" />
              <h3 className="mt-3 font-serif text-xl font-bold text-foreground">Application received</h3>
              <p className="mt-2 text-sm text-muted-foreground">Reference: {submitted.id}. Current status: <strong className="capitalize text-foreground">{submitted.status}</strong>. The review team must approve your application before vendor tools become available.</p>
              <Button asChild variant="outline" className="mt-5"><Link to="/contact">Contact support</Link></Button>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <label className="space-y-2 text-sm font-medium text-foreground">Business name<input required minLength={2} maxLength={120} value={form.businessName} onChange={(e) => update("businessName", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3" /></label>
                <label className="space-y-2 text-sm font-medium text-foreground">Contact name<input required maxLength={120} value={form.contactName} onChange={(e) => update("contactName", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3" /></label>
                <label className="space-y-2 text-sm font-medium text-foreground">Business email<input required type="email" maxLength={255} value={form.email} onChange={(e) => update("email", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3" /></label>
                <label className="space-y-2 text-sm font-medium text-foreground">Phone number<input required type="tel" minLength={7} maxLength={30} value={form.phone} onChange={(e) => update("phone", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3" /></label>
                <label className="space-y-2 text-sm font-medium text-foreground">Location<input required minLength={2} maxLength={160} placeholder="City, Country" value={form.location} onChange={(e) => update("location", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3" /></label>
                <label className="space-y-2 text-sm font-medium text-foreground">Business category<select value={form.category} onChange={(e) => update("category", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3"><option>Fashion Designer</option><option>Fabric Merchant</option><option>Tailor / Atelier</option><option>Accessories & Crafts</option><option>Other Artisan</option></select></label>
                <label className="space-y-2 text-sm font-medium text-foreground">Preferred plan<select value={form.plan} onChange={(e) => update("plan", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3"><option value="Starter">Starter</option><option value="Growth">Growth</option><option value="Enterprise">Enterprise</option></select></label>
                <label className="space-y-2 text-sm font-medium text-foreground">Logo URL (optional)<input type="url" maxLength={1000} value={form.logoUrl} onChange={(e) => update("logoUrl", e.target.value)} className="h-11 w-full rounded-sm border border-input bg-background px-3" /></label>
              </div>
              <label className="block space-y-2 text-sm font-medium text-foreground">Tell us about your business<textarea required minLength={20} maxLength={1200} rows={5} value={form.description} onChange={(e) => update("description", e.target.value)} className="w-full rounded-sm border border-input bg-background p-3" placeholder="Describe your products, craft, experience and the customers you serve." /></label>
              {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
              <Button type="submit" variant="hero" size="lg" disabled={application.isPending}>{application.isPending ? "Submitting application…" : "Submit vendor application"}</Button>
            </form>
          )}
        </section>

        <section className="mx-auto mt-20 max-w-5xl">
          <h2 className="mb-8 text-center font-serif text-3xl font-bold text-foreground">Choose a starting plan</h2>
          <div className="grid gap-6 md:grid-cols-3">
            {plans.map((plan) => <article key={plan.name} className={`rounded-sm p-8 ${plan.featured ? "bg-gradient-gold text-primary-foreground" : "border border-border bg-card"}`}>
              <h3 className="font-serif text-2xl font-bold">{plan.name}</h3><p className="mt-3 text-2xl font-bold">{plan.price}</p><p className="mt-2 text-sm opacity-80">{plan.desc}</p>
              <ul className="mt-5 space-y-2">{plan.features.map((feature) => <li key={feature} className="flex gap-2 text-sm"><CheckCircle2 className="h-4 w-4 shrink-0" />{feature}</li>)}</ul>
              <Button asChild className="mt-6 w-full" variant={plan.featured ? "default" : "heroOutline"}><a href="#apply">Apply for {plan.name}</a></Button>
            </article>)}
          </div>
        </section>
      </div>
    </div>
  );
};

export default VendorOnboardingPage;
