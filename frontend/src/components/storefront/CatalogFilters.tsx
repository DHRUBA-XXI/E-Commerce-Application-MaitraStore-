"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, RotateCcw, Search, SlidersHorizontal } from "lucide-react";
import {
  buildCatalogHref,
  type NormalizedCatalogSearch,
} from "@/lib/inventory/searchParams";
import type {
  CategoryResponseDTO,
  ProductSortField,
  SortDirection,
} from "@/types/inventory";

interface CatalogFiltersProps {
  categories: CategoryResponseDTO[];
  current: NormalizedCatalogSearch;
}

interface SortOption {
  value: string;
  label: string;
  sortBy: ProductSortField;
  sortDir: SortDirection;
}

const SORT_OPTIONS: SortOption[] = [
  { value: "id:asc", label: "Featured", sortBy: "id", sortDir: "asc" },
  { value: "price:asc", label: "Price: Low to High", sortBy: "price", sortDir: "asc" },
  { value: "price:desc", label: "Price: High to Low", sortBy: "price", sortDir: "desc" },
  { value: "name:asc", label: "Name: A to Z", sortBy: "name", sortDir: "asc" },
  { value: "name:desc", label: "Name: Z to A", sortBy: "name", sortDir: "desc" },
  {
    value: "stockQuantity:desc",
    label: "Stock: High to Low",
    sortBy: "stockQuantity",
    sortDir: "desc",
  },
];

export function CatalogFilters({ categories, current }: CatalogFiltersProps) {
  const router = useRouter();

  const [keyword, setKeyword] = useState(current.keyword);
  const [categoryId, setCategoryId] = useState(
    current.categoryId ? String(current.categoryId) : ""
  );
  const [minPrice, setMinPrice] = useState(
    current.minPrice !== undefined ? String(current.minPrice) : ""
  );
  const [maxPrice, setMaxPrice] = useState(
    current.maxPrice !== undefined ? String(current.maxPrice) : ""
  );
  const [inStock, setInStock] = useState(current.inStock);
  const [sortValue, setSortValue] = useState(`${current.sortBy}:${current.sortDir}`);
  const [validationError, setValidationError] = useState<string | null>(
    current.priceRangeError ?? null
  );

  // Keep form inputs synced on browser Back/Forward or external category links
  useEffect(() => {
    setKeyword(current.keyword);
    setCategoryId(current.categoryId ? String(current.categoryId) : "");
    setMinPrice(current.minPrice !== undefined ? String(current.minPrice) : "");
    setMaxPrice(current.maxPrice !== undefined ? String(current.maxPrice) : "");
    setInStock(current.inStock);
    setSortValue(`${current.sortBy}:${current.sortDir}`);
    setValidationError(current.priceRangeError ?? null);
  }, [current]);

  const hasActiveFilters = Boolean(
    current.keyword ||
      current.categoryId ||
      current.minPrice !== undefined ||
      current.maxPrice !== undefined ||
      current.inStock ||
      current.sortBy !== "id" ||
      current.sortDir !== "asc"
  );

  function parseOptionalPrice(raw: string): number | undefined | "invalid" {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) return "invalid";
    return Math.round(parsed * 100) / 100;
  }

    function applyFilters(overrides?: {
    sortValue?: string;
    inStock?: boolean;
    categoryId?: string;
  }): boolean {
    setValidationError(null);

    const parsedMin = parseOptionalPrice(minPrice);
    const parsedMax = parseOptionalPrice(maxPrice);

    if (parsedMin === "invalid" || parsedMax === "invalid") {
      setValidationError("Prices must be 0 or greater.");
      return false;
    }

    if (
      parsedMin !== undefined &&
      parsedMax !== undefined &&
      parsedMin > parsedMax
    ) {
      setValidationError("Minimum price cannot exceed maximum price.");
      return false;
    }

    const activeSort = overrides?.sortValue ?? sortValue;
    const [sortBy, sortDir] = activeSort.split(":") as [
      ProductSortField,
      SortDirection,
    ];
    const nextCategory = overrides?.categoryId ?? categoryId;
    const nextInStock = overrides?.inStock ?? inStock;

    const href = buildCatalogHref({
      keyword: keyword.trim() || undefined,
      categoryId: nextCategory ? Number(nextCategory) : undefined,
      minPrice: parsedMin,
      maxPrice: parsedMax,
      inStock: nextInStock,
      sortBy,
      sortDir,
      pageNo: 0,
      pageSize: current.pageSize,
    });

    router.push(href);
    return true;
  }


  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    applyFilters();
  }

  function handleReset() {
    setValidationError(null);
    router.push("/products");
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs"
      aria-label="Filter and sort products"
    >
      <div className="mb-4 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-bold tracking-wide text-slate-900 uppercase">
          <SlidersHorizontal className="h-4 w-4 text-slate-700" aria-hidden="true" />
          Filter &amp; Sort
        </h2>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-slate-700 hover:text-slate-950 hover:underline"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset all
          </button>
        )}
      </div>

      {validationError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{validationError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
        {/* Keyword Search */}
        <div className="lg:col-span-4">
          <label
            htmlFor="filter-keyword"
            className="block text-xs font-semibold text-slate-800"
          >
            Search products
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500"
              aria-hidden="true"
            />
            <input
              id="filter-keyword"
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder="Name or description..."
              className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
            />
          </div>
        </div>

        {/* Category Dropdown */}
        <div className="lg:col-span-3">
          <label
            htmlFor="filter-category"
            className="block text-xs font-semibold text-slate-800"
          >
            Category
          </label>
          <select
            id="filter-category"
            value={categoryId}
            onChange={(e) => {
              const nextVal = e.target.value; if (applyFilters({ categoryId: nextVal })) setCategoryId(nextVal);
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        {/* Price Range */}
        <div className="lg:col-span-3">
          <span className="block text-xs font-semibold text-slate-800">
            Price range (₹)
          </span>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="filter-min-price" className="sr-only">
                Minimum price in rupees
              </label>
              <input
                id="filter-min-price"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={minPrice}
                onChange={(e) => {
                  setMinPrice(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Min ₹"
                className="block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="filter-max-price" className="sr-only">
                Maximum price in rupees
              </label>
              <input
                id="filter-max-price"
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                placeholder="Max ₹"
                className="block w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Sort Dropdown */}
        <div className="lg:col-span-2">
          <label
            htmlFor="filter-sort"
            className="block text-xs font-semibold text-slate-800"
          >
            Sort by
          </label>
          <select
            id="filter-sort"
            value={sortValue}
            onChange={(e) => {
              const nextSort = e.target.value; if (applyFilters({ sortValue: nextSort })) setSortValue(nextSort);
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bottom Row: In-Stock Toggle + Apply Button */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <label
          htmlFor="filter-in-stock"
          className="inline-flex cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-900 select-none"
        >
          <input
            id="filter-in-stock"
            type="checkbox"
            checked={inStock}
            onChange={(e) => {
              const checked = e.target.checked; if (applyFilters({ inStock: checked })) setInStock(checked);
            }}
            className="h-4 w-4 rounded border-slate-400 text-slate-900 accent-slate-900 focus:ring-slate-900"
          />
          In-stock items only
        </label>

        <button
          type="submit"
          className="cursor-pointer rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
        >
          Apply filters
        </button>
      </div>
    </form>
  );
}
