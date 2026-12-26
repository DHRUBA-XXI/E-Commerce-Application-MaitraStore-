import Link from "next/link";
import { ArrowRight, Search, ShieldCheck, Truck, Zap } from "lucide-react";
import {
  getCategoriesServer,
  searchProductsServer,
} from "@/lib/api/inventory.server";
import { buildCatalogHref } from "@/lib/inventory/searchParams";
import { ProductCard } from "@/components/storefront/ProductCard";

export default async function HomePage() {
  let categories = [] as Awaited<ReturnType<typeof getCategoriesServer>>;
  let featuredProducts = [] as Awaited<
    ReturnType<typeof searchProductsServer>
  >["content"];
  let loadError = false;

  try {
    const [cats, pagedProducts] = await Promise.all([
      getCategoriesServer(),
      searchProductsServer({
        inStock: true,
        pageNo: 0,
        pageSize: 8,
        sortBy: "id",
        sortDir: "asc",
      }),
    ]);
    categories = cats;
    featuredProducts = pagedProducts.content;
  } catch {
    loadError = true;
  }

  return (
    <div className="pb-16">
      {/* Hero Section */}
      <section className="border-b border-slate-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-800 uppercase">
              MaitraStore • Everyday Essentials
            </span>
            <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl">
              Quality essentials for home, kitchen, desk &amp; pantry.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-700 sm:text-lg">
              Transparent INR pricing, real-time stock reservations, and fast
              Razorpay checkout—built for everyday reliability.
            </p>

            {/* Direct GET Search Form -> /products?keyword=... */}
            <form
              action="/products"
              method="GET"
              className="mt-8 flex max-w-xl flex-col gap-2.5 sm:flex-row"
            >
              <label htmlFor="home-search" className="sr-only">
                Search MaitraStore catalog
              </label>
              <div className="relative flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500"
                  aria-hidden="true"
                />
                <input
                  id="home-search"
                  name="keyword"
                  type="search"
                  placeholder="Search coffee, cookware, GaN adapters..."
                  className="block w-full rounded-lg border border-slate-300 bg-white py-3 pr-4 pl-10 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="cursor-pointer rounded-lg bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Search Catalog
              </button>
            </form>

            {/* Value Props */}
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-xs font-medium text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Zap className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                Live inventory tracking
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck
                  className="h-4 w-4 text-indigo-700"
                  aria-hidden="true"
                />
                Secured by Razorpay
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Truck className="h-4 w-4 text-indigo-700" aria-hidden="true" />
                10-minute checkout reservation
              </span>
            </div>
          </div>
        </div>
      </section>

      {loadError ? (
        <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
          <div
            role="alert"
            className="rounded-xl border border-amber-300 bg-amber-50 p-6 text-sm text-amber-950"
          >
            <p className="font-semibold">
              Unable to load store inventory right now. Please try again
              shortly.
            </p>
          </div>
        </section>
      ) : (
        <>
          {/* Shop by Category */}
          {categories.length > 0 && (
            <section className="mx-auto max-w-7xl px-4 pt-12 sm:px-6 lg:px-8">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-bold tracking-tight text-slate-950">
                    Shop by Category
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Explore curated essentials across {categories.length}{" "}
                    departments.
                  </p>
                </div>
                <Link
                  href="/products"
                  className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:text-indigo-900"
                >
                  View all
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    href={buildCatalogHref({ categoryId: category.id })}
                    className="group flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-slate-400 hover:shadow-sm"
                  >
                    <div>
                      <h3 className="text-base font-bold text-slate-950 group-hover:text-indigo-700">
                        {category.name}
                      </h3>
                      <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                        {category.description}
                      </p>
                    </div>
                    <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-slate-900 group-hover:text-indigo-700">
                      Browse category
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {/* Featured In-Stock Products */}
          <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="text-2xl font-bold tracking-tight text-slate-950">
                  Featured Products
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  In-stock picks ready to ship.
                </p>
              </div>
              <Link
                href="/products"
                className="inline-flex items-center gap-1 text-sm font-semibold text-indigo-700 hover:text-indigo-900"
              >
                Explore catalog
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            {featuredProducts.length > 0 ? (
              <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {featuredProducts.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            ) : (
              <div className="mt-6 rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
                No products are currently in stock. Check back soon!
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
