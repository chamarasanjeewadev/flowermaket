import { createFileRoute, Link } from "@tanstack/react-router";
import { buttonVariants } from "@flowers/ui/components/button";
import { cn } from "@flowers/ui/lib/utils";
import {
  BadgePercent,
  MessageCircle,
  Store,
} from "lucide-react";
import { SELLER_TYPES, type SellerType } from "@flowers/api/constants";
import { QuickRequest } from "../../components/home/QuickRequest";
import { listFeaturedVariants, listFlowerVariants } from "../../server/flowers";
import { ProductCard } from "../../components/catalog/ProductCard";
import { ShopCard } from "../../components/sellers/ShopCard";
import { SellerTypeTiles } from "../../components/sellers/SellerTypeTiles";
import { localizedCategoryName } from "../../i18n";
import { useT } from "../../i18n/react";
import { absoluteUrl, hreflangLinks } from "../../lib/site";
import {
  jsonLdScript,
  organizationJsonLd,
  socialMeta,
  webSiteJsonLd,
} from "../../lib/seo";
import {
  getCategoriesWithCounts,
  getFeaturedProducts,
  listShops,
} from "../../server/catalog";

export const Route = createFileRoute("/$locale/")({
  loader: async () => {
    const [categories, featured, shops, flowers, popularFlowers] =
      await Promise.all([
        getCategoriesWithCounts(),
        getFeaturedProducts(),
        listShops({ data: {} }),
        listFlowerVariants(),
        listFeaturedVariants(),
      ]);
    return { categories, featured, shops, flowers, popularFlowers };
  },
  head: ({ params }) => {
    const locale = params.locale as import("../../i18n").Locale;
    const title =
      locale === "si"
        ? "ශ්‍රී ලංකාවේ මල් වෙළෙඳපොළ | FlowerMarket.lk"
        : "Online Flower Marketplace in Sri Lanka | FlowerMarket.lk";
    const description =
      locale === "si"
        ? "ශ්‍රී ලංකාවේ සිල්ලර මල් කළඹ සහ තොග මල් කඳ ලැයිස්තු බලන්න. ප්‍රවර්ගය, දිස්ත්‍රික්කය සහ වර්ගය අනුව සොයා විමසුමක් යවන්න."
        : "Browse retail bouquets and wholesale flower stems listed in Sri Lanka. Filter by category, district and type, then send an enquiry.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        ...socialMeta({
          title,
          description,
          url: absoluteUrl(`/${locale}`),
          locale,
        }),
      ],
      links: hreflangLinks("/", locale),
      scripts: [
        jsonLdScript(organizationJsonLd()),
        jsonLdScript(webSiteJsonLd()),
      ],
    };
  },
  component: HomePage,
});

function HomePage() {
  const { categories, featured, shops, flowers, popularFlowers } =
    Route.useLoaderData();
  const { locale, t, f } = useT();
  const sellerCounts = Object.fromEntries(
    SELLER_TYPES.map((type) => [
      type,
      shops.filter((s) => s.sellerTypes.includes(type)).length,
    ]),
  ) as Record<SellerType, number>;
  // Directory already sorts sellers with products first.
  const featuredShops = shops.filter((s) => s.productCount > 0).slice(0, 3);
  // Stocked categories first (stable, so admin sort order is kept within each group).
  const orderedCategories = [...categories].sort(
    (a, b) => Number(b.productCount > 0) - Number(a.productCount > 0),
  );

  // Categories with a cover photo become picture tiles; the rest stay as links.
  const pictured = orderedCategories.filter((c) => c.coverImageUrl);
  const unpictured = orderedCategories.filter((c) => !c.coverImageUrl);

  return (
    <>
      {/* Hero: one bouquet set large on the neutral stage, bleeding off the
          right edge, so the page opens on flowers rather than a form. */}
      <section className="px-4 pt-3 sm:pt-5">
        <div className="relative mx-auto grid max-w-6xl grid-cols-1 overflow-hidden rounded-3xl bg-stage lg:min-h-[34rem] lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <div className="relative z-10 flex min-w-0 flex-col justify-center px-6 pb-2 pt-10 text-center sm:px-12 sm:pt-14 lg:py-16 lg:pr-0 lg:text-left">
            <h1 className="animate-rise min-w-0 font-display text-[2.625rem] leading-[1] [overflow-wrap:break-word] sm:text-[4rem] lg:text-[4.75rem]">
              {t.home.heroLead} {t.home.heroHighlight}
            </h1>
            <p
              className="animate-rise text-lead mx-auto mt-5 hidden max-w-md sm:block lg:mx-0"
              style={{ animationDelay: "80ms" }}
            >
              {t.home.heroSubtitle}
            </p>
            <div
              className="animate-rise mt-6 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 sm:mt-8 lg:justify-start"
              style={{ animationDelay: "160ms" }}
            >
              <Link
                to="/$locale/products"
                params={{ locale }}
                search={{ type: "retail" }}
                className={cn(buttonVariants({ size: "lg" }), "px-7")}
              >
                {t.home.ctaShopRetail}
              </Link>
              <Link
                to="/$locale/products"
                params={{ locale }}
                search={{ type: "wholesale" }}
                className="text-[15px] font-medium text-brand-ink underline decoration-brand-ink/30 underline-offset-4 transition-colors hover:decoration-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
              >
                {t.home.ctaBuyWholesale}
              </Link>
            </div>
          </div>
          <div
            className="animate-rise relative h-56 min-w-0 sm:h-80 lg:h-auto"
            style={{ animationDelay: "120ms" }}
          >
            <img
              src="/flowers/hero-bouquet.webp"
              alt="Fresh gerbera bouquet"
              width={1254}
              height={1254}
              fetchPriority="high"
              className="absolute left-1/2 top-4 w-[30rem] max-w-none -translate-x-1/2 sm:top-6 sm:w-[38rem] lg:left-[4%] lg:top-1/2 lg:w-[118%] lg:translate-x-0 lg:-translate-y-1/2"
            />
          </div>
        </div>
      </section>

      {/* Categories as picture tiles, the florist-site shortcut row. Scrolls
          sideways on phones, a grid from tablet up. */}
      <section
        aria-labelledby="browse-categories"
        className="mx-auto max-w-6xl px-4 pt-12 sm:pt-20"
      >
        <SectionHeader
          id="browse-categories"
          title={t.home.browseByCategory}
          sub={t.home.browseByCategorySub}
          link={{ to: "/$locale/products", label: t.home.allItems }}
        />
        {categories.length === 0 ? (
          <div className="rounded-3xl bg-stage px-6 py-14 text-center">
            <p className="font-semibold text-foreground">{t.home.noCategories}</p>
            <p className="mt-2 text-sm text-muted-foreground">
              {t.home.noCategoriesBody}
            </p>
          </div>
        ) : (
          <>
            {pictured.length > 0 && (
            <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-[repeat(3,minmax(0,1fr))] sm:gap-x-5 sm:gap-y-8 sm:overflow-visible sm:px-0 lg:grid-cols-[repeat(6,minmax(0,1fr))] [&::-webkit-scrollbar]:hidden">
              {pictured.map((cat) => (
                <li key={cat.id} className="w-[40%] shrink-0 snap-start sm:w-auto">
                  <Link
                    to="/$locale/c/$slug"
                    params={{ locale, slug: cat.slug }}
                    className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
                  >
                    <span className="block aspect-[4/5] overflow-hidden rounded-2xl bg-stage transition-opacity group-hover:opacity-90">
                      <img
                        src={cat.coverImageUrl ?? undefined}
                        alt=""
                        loading="lazy"
                        className="size-full object-cover"
                      />
                    </span>
                    <span className="mt-3 block font-display text-lg leading-tight text-foreground">
                      {localizedCategoryName(cat, locale)}
                    </span>
                    {cat.productCount > 0 && (
                      <span className="mt-0.5 block text-[13px] text-muted-foreground">
                        {f(t.home.categoryCount, { count: cat.productCount })}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
            )}
            {unpictured.length > 0 && (
              <ul className="mt-6 flex flex-wrap gap-2 sm:mt-8">
                {unpictured.map((cat) => (
                  <li key={cat.id}>
                    <Link
                      to="/$locale/c/$slug"
                      params={{ locale, slug: cat.slug }}
                      className="inline-flex h-10 items-center rounded-full border border-border px-4 text-sm font-medium text-foreground transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                    >
                      {localizedCategoryName(cat, locale)}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>

      {/* Latest listings */}
      {featured.length > 0 && (
        <section
          aria-labelledby="featured"
          className="mx-auto max-w-6xl px-4 pt-16 sm:pt-24"
        >
          <SectionHeader
            id="featured"
            title={t.home.featuredTitle}
            sub={t.home.featuredSub}
            link={{ to: "/$locale/products", label: t.nav.browse }}
          />
          <ul className="grid grid-cols-[repeat(2,minmax(0,1fr))] gap-x-3 gap-y-8 sm:gap-x-5 md:grid-cols-[repeat(3,minmax(0,1fr))] lg:grid-cols-[repeat(4,minmax(0,1fr))] lg:gap-y-12">
            {featured.map((p) => (
              <li key={p.id}>
                <ProductCard product={p} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* The request card beside the three plain facts of how buying works.
          Card first on phones: it is the page's main action. */}
      <section className="mx-auto max-w-6xl px-4 pt-14 sm:pt-24">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-16">
          <ul className="order-last divide-y divide-border border-y border-border lg:order-first lg:mt-2">
            {[
              {
                icon: BadgePercent,
                title: t.home.trust1Title,
                body: t.home.trust1Body,
              },
              {
                icon: Store,
                title: t.home.trust2Title,
                body: t.home.trust2Body,
              },
              {
                icon: MessageCircle,
                title: t.home.trust3Title,
                body: t.home.trust3Body,
              },
            ].map(({ icon: Icon, title, body }) => (
              <li key={title} className="flex gap-4 py-6">
                <Icon
                  className="mt-0.5 size-6 shrink-0 text-brand-ink"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <div>
                  <h3 className="font-display text-xl leading-snug">{title}</h3>
                  <p className="mt-1.5 text-[15px] leading-relaxed text-muted-foreground">
                    {body}
                  </p>
                </div>
              </li>
            ))}
          </ul>
          <div className="min-w-0">
            <QuickRequest flowers={flowers} featured={popularFlowers} />
          </div>
        </div>
      </section>

      {/* Seller types, a calm band of its own */}
      <section aria-labelledby="sellers" className="px-4 pt-16 sm:pt-24">
        <div className="mx-auto max-w-6xl rounded-3xl bg-stage px-5 py-10 sm:px-12 sm:py-16">
          <SectionHeader
            id="sellers"
            title={t.home.sellersTitle}
            sub={t.home.sellersSub}
          />
          <SellerTypeTiles counts={sellerCounts} />
        </div>
      </section>

      {/* Featured sellers */}
      {featuredShops.length > 0 && (
        <section
          aria-labelledby="featured-sellers"
          className="mx-auto max-w-6xl px-4 pb-20 pt-16 sm:pb-28 sm:pt-24"
        >
          <SectionHeader
            id="featured-sellers"
            title={t.home.featuredShopsTitle}
            sub={t.home.featuredShopsSub}
            link={{ to: "/$locale/shops", label: t.home.viewAllShops }}
          />
          <ul className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-[repeat(2,minmax(0,1fr))] sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-[repeat(3,minmax(0,1fr))] [&::-webkit-scrollbar]:hidden">
            {featuredShops.map((shop) => (
              <li
                key={shop.slug}
                className="w-[82%] shrink-0 snap-start sm:w-auto"
              >
                <ShopCard shop={shop} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {featuredShops.length === 0 && <div className="pb-20 sm:pb-28" />}
    </>
  );
}

function SectionHeader({
  id,
  title,
  sub,
  link,
}: {
  id: string;
  title: string;
  sub?: string;
  link?: { to: "/$locale/products" | "/$locale/shops"; label: string };
}) {
  const { locale } = useT();
  return (
    <div className="mb-6 flex items-end justify-between gap-4 sm:mb-10">
      <div className="max-w-2xl">
        <h2
          id={id}
          className="min-w-0 font-display text-[2rem] leading-[1.05] [overflow-wrap:break-word] sm:text-[3rem]"
        >
          {title}
        </h2>
        {sub && (
          <p className="mt-2 hidden text-[15px] leading-relaxed text-muted-foreground sm:block sm:text-[17px]">
            {sub}
          </p>
        )}
      </div>
      {link && (
        <Link
          to={link.to}
          params={{ locale }}
          search={{}}
          className="shrink-0 text-[15px] font-medium text-brand-ink underline decoration-brand-ink/30 underline-offset-4 transition-colors hover:decoration-brand-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
        >
          {link.label}
        </Link>
      )}
    </div>
  );
}
