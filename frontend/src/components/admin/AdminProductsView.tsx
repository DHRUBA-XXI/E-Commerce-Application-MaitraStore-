"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  X,
} from "lucide-react";
import {
  useAdminProductsSearch,
  useArchiveProduct,
  useCategories,
  useCreateProduct,
  useRestoreProduct,
  useUpdateProduct,
} from "@/hooks/useAdminInventory";
import { useCurrentUser } from "@/hooks/useAuth";
import { ApiError } from "@/lib/api/error";
import { formatINR } from "@/lib/format";
import { extractZodFieldErrors } from "@/lib/validators/auth";
import { productFormSchema } from "@/lib/validators/inventory";
import { ProductImage } from "@/components/storefront/ProductImage";
import type { ProductResponseDTO } from "@/types/inventory";

interface ProductFormState {
  name: string;
  description: string;
  price: string;
  stockQuantity: string;
  categoryId: string;
  imageUrl: string;
}

const EMPTY_FORM: ProductFormState = {
  name: "",
  description: "",
  price: "",
  stockQuantity: "0",
  categoryId: "",
  imageUrl: "",
};

export function AdminProductsView() {
  const { data: liveUser } = useCurrentUser();
  const editorRef = useRef<HTMLFormElement>(null);
  const isEnabled = liveUser !== null;

  // Filters & Pagination
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [includeInactive, setIncludeInactive] = useState(true);
  const [pageNo, setPageNo] = useState(0);

  const categoriesQuery = useCategories(isEnabled);
  const productsQuery = useAdminProductsSearch(
    {
      keyword: keyword || undefined,
      categoryId: categoryFilter ? Number(categoryFilter) : undefined,
      includeInactive,
      pageNo,
      pageSize: 10,
      sortBy: "id",
      sortDir: "asc",
    },
    isEnabled
  );

  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const archiveProduct = useArchiveProduct();
  const restoreProduct = useRestoreProduct();

  // Editor state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [scrollTrigger, setScrollTrigger] = useState(0);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const categories = categoriesQuery.data ?? [];
  const paged = productsQuery.data;
  const isSaving = createProduct.isPending || updateProduct.isPending;

  // Scroll reliably after React mounts or updates the editor form
  useEffect(() => {
    if (!editorOpen || scrollTrigger === 0) return;
    editorRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [editorOpen, scrollTrigger]);

  function openCreate() {
    setEditingId(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categories[0] ? String(categories[0].id) : "",
    });
    setFieldErrors({});
    setFormError(null);
    setBanner(null);
    setEditorOpen(true);
    setScrollTrigger((n) => n + 1);
  }

  function openEdit(product: ProductResponseDTO) {
    setEditingId(product.id);
    setForm({
      name: product.name,
      description: product.description,
      price: String(product.price),
      stockQuantity: String(product.stockQuantity),
      categoryId: product.categoryId ? String(product.categoryId) : "",
      imageUrl: product.imageUrl ?? "",
    });
    setFieldErrors({});
    setFormError(null);
    setBanner(null);
    setEditorOpen(true);
    setScrollTrigger((n) => n + 1);
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditingId(null);
    setFieldErrors({});
    setFormError(null);
  }

  async function handleSaveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);
    setBanner(null);

    const parsed = productFormSchema.safeParse(form);
    if (!parsed.success) {
      const errors = extractZodFieldErrors(parsed.error);
      setFieldErrors(errors);
      const firstIssue = Object.values(errors)[0];
      setFormError(
        firstIssue
          ? `Please fix the highlighted fields: ${firstIssue}`
          : "Please fix the highlighted fields before saving."
      );
      setScrollTrigger((n) => n + 1);
      return;
    }

    try {
      if (editingId !== null) {
        await updateProduct.mutateAsync({ id: editingId, payload: parsed.data });
        setBanner({
          type: "success",
          text: `Updated product "${parsed.data.name}".`,
        });
      } else {
        await createProduct.mutateAsync(parsed.data);
        setBanner({
          type: "success",
          text: `Created product "${parsed.data.name}".`,
        });
      }
      closeEditor();
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setFieldErrors(err.fieldErrors);
        setFormError(err.message);
      } else {
        setFormError("Unable to save product. Please try again.");
      }
      setScrollTrigger((n) => n + 1);
    }
  }

  async function handleToggleActive(product: ProductResponseDTO) {
    setBanner(null);
    setTogglingId(product.id);
    try {
      if (product.active) {
        await archiveProduct.mutateAsync(product.id);
        setBanner({
          type: "success",
          text: `Archived "${product.name}". It is now hidden from the public storefront.`,
        });
      } else {
        await restoreProduct.mutateAsync(product.id);
        setBanner({
          type: "success",
          text: `Restored "${product.name}". It is now visible on the storefront.`,
        });
      }
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err instanceof ApiError || err instanceof Error
            ? err.message
            : "Could not update product status.",
      });
    } finally {
      setTogglingId(null);
    }
  }

  function handleSearchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setKeyword(keywordInput.trim());
    setPageNo(0);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950">
            Products &amp; Inventory
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage catalog listings, stock levels, and archived products.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={categories.length === 0}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Product
        </button>
      </div>

      {!categoriesQuery.isLoading &&
        !categoriesQuery.isError &&
        categories.length === 0 && (
          <div
            role="status"
            className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"
          >
            Create at least one category before adding products.{" "}
            <Link
              href="/admin/categories"
              className="font-semibold underline underline-offset-4 hover:text-amber-800"
            >
              Go to Categories →
            </Link>
          </div>
        )}

      {banner && (
        <div
          role={banner.type === "error" ? "alert" : "status"}
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm font-medium ${
            banner.type === "error"
              ? "border-red-300 bg-red-50 text-red-800"
              : "border-emerald-300 bg-emerald-50 text-emerald-950"
          }`}
        >
          {banner.type === "error" ? (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* Create / Edit Form Panel */}
      {editorOpen && (
        <form
          ref={editorRef}
          onSubmit={handleSaveProduct}
          noValidate
          className="scroll-mt-24 rounded-xl border-2 border-indigo-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-950">
              {editingId !== null
                ? `Edit Product #${editingId}`
                : "Create New Product"}
            </h2>
            <button
              type="button"
              onClick={closeEditor}
              aria-label="Close product editor"
              className="cursor-pointer rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-950"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-800"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{formError}</span>
            </div>
          )}

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="prod-name"
                className="block text-sm font-semibold text-slate-900"
              >
                Product name
              </label>
              <input
                id="prod-name"
                type="text"
                required
                maxLength={150}
                value={form.name}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="e.g. Insulated Stainless Steel Bottle (1L)"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.name}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="prod-category"
                className="block text-sm font-semibold text-slate-900"
              >
                Category
              </label>
              <select
                id="prod-category"
                required
                value={form.categoryId}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, categoryId: e.target.value }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              >
                <option value="">Select category...</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
              {fieldErrors.categoryId && (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.categoryId}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="prod-price"
                className="block text-sm font-semibold text-slate-900"
              >
                Price (₹ INR)
              </label>
              <input
                id="prod-price"
                type="number"
                step="0.01"
                min="0.01"
                required
                value={form.price}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, price: e.target.value }))
                }
                placeholder="499.00"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              />
              {fieldErrors.price && (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.price}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="prod-stock"
                className="block text-sm font-semibold text-slate-900"
              >
                Stock quantity
              </label>
              <input
                id="prod-stock"
                type="number"
                step="1"
                min="0"
                required
                value={form.stockQuantity}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    stockQuantity: e.target.value,
                  }))
                }
                placeholder="25"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              />
              {fieldErrors.stockQuantity && (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.stockQuantity}
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="prod-image"
                className="block text-sm font-semibold text-slate-900"
              >
                Image URL{" "}
                <span className="font-normal text-slate-600">(optional)</span>
              </label>
              <input
                id="prod-image"
                type="text"
                maxLength={500}
                value={form.imageUrl}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, imageUrl: e.target.value }))
                }
                placeholder="https://example.com/product.jpg or /images/product.jpg"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              />
              {fieldErrors.imageUrl && (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.imageUrl}
                </p>
              )}
            </div>

            <div className="md:col-span-2">
              <label
                htmlFor="prod-description"
                className="block text-sm font-semibold text-slate-900"
              >
                Description
              </label>
              <textarea
                id="prod-description"
                rows={3}
                required
                maxLength={2000}
                value={form.description}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, description: e.target.value }))
                }
                placeholder="Detailed product features, materials, dimensions..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
              />
              <p className="mt-1 text-xs text-slate-600">
                {form.description.trim().length}/2000 characters
              </p>
              {fieldErrors.description && (
                <p className="mt-1 text-xs font-medium text-red-700">
                  {fieldErrors.description}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-5 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {isSaving && <Loader2 className="h-4 w-4 animate-spin" />}
              {isSaving
                ? "Saving..."
                : editingId !== null
                  ? "Update Product"
                  : "Create Product"}
            </button>
            <button
              type="button"
              onClick={closeEditor}
              className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Filter Bar */}
      <form
        onSubmit={handleSearchSubmit}
        className="flex flex-wrap items-end gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="min-w-[220px] flex-1">
          <label
            htmlFor="admin-prod-search"
            className="block text-xs font-semibold text-slate-800"
          >
            Search catalog
          </label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="admin-prod-search"
              type="search"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Search by name or description..."
              className="block w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
          </div>
        </div>

        <div className="w-52">
          <label
            htmlFor="admin-prod-cat"
            className="block text-xs font-semibold text-slate-800"
          >
            Category
          </label>
          <select
            id="admin-prod-cat"
            value={categoryFilter}
            onChange={(e) => {
              setCategoryFilter(e.target.value);
              setPageNo(0);
            }}
            className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-slate-900 focus:outline-none"
          >
            <option value="">All categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <label
          htmlFor="admin-include-inactive"
          className="inline-flex h-10 cursor-pointer items-center gap-2 text-sm font-medium text-slate-900 select-none"
        >
          <input
            id="admin-include-inactive"
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => {
              setIncludeInactive(e.target.checked);
              setPageNo(0);
            }}
            className="h-4 w-4 rounded border-slate-400 accent-slate-900"
          />
          Show archived
        </label>

        <button
          type="submit"
          className="h-10 cursor-pointer rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Search
        </button>
      </form>

      {/* Products Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        {productsQuery.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin" />
            Loading admin inventory...
          </div>
        ) : !paged || paged.content.length === 0 ? (
          <div className="px-6 py-16 text-center text-sm text-slate-600">
            No products match your current filter.
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold tracking-wide text-slate-700 uppercase">
                  <tr>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Category</th>
                    <th className="px-4 py-3">Price</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {paged.content.map((product) => {
                    const isBusy = togglingId === product.id;
                    const isEditing = editingId === product.id;

                    return (
                      <tr
                        key={product.id}
                        className={
                          isEditing
                            ? "bg-indigo-50/50"
                            : product.active
                              ? "bg-white"
                              : "bg-slate-50/80"
                        }
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-3">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                              <ProductImage
                                src={product.imageUrl}
                                alt={product.name}
                              />
                            </div>
                            <div className="min-w-0 max-w-xs">
                              <p className="truncate font-bold text-slate-950">
                                {product.name}
                              </p>
                              <p className="font-mono text-xs text-slate-500">
                                ID #{product.id}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">
                          {product.categoryName ?? "—"}
                        </td>
                        <td className="px-4 py-3.5 font-semibold text-slate-950">
                          {formatINR(product.price)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`font-semibold ${
                              product.stockQuantity === 0
                                ? "text-red-700"
                                : product.stockQuantity <= 5
                                  ? "text-amber-800"
                                  : "text-slate-950"
                            }`}
                          >
                            {product.stockQuantity}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          {product.active ? (
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                              Active
                            </span>
                          ) : (
                            <span className="inline-flex rounded-full border border-slate-300 bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-800">
                              Archived
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(product)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleActive(product)}
                              disabled={isBusy}
                              className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold disabled:opacity-50 ${
                                product.active
                                  ? "border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100"
                                  : "border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                              }`}
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : product.active ? (
                                <Archive className="h-3.5 w-3.5" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                              {product.active ? "Archive" : "Restore"}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {paged.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm">
                <p className="text-slate-700">
                  Page{" "}
                  <span className="font-semibold text-slate-950">
                    {paged.pageNumber + 1}
                  </span>{" "}
                  of{" "}
                  <span className="font-semibold text-slate-950">
                    {paged.totalPages}
                  </span>{" "}
                  ({paged.totalElements} items)
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={paged.pageNumber <= 0}
                    onClick={() => setPageNo((p) => Math.max(0, p - 1))}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                    Prev
                  </button>
                  <button
                    type="button"
                    disabled={paged.last}
                    onClick={() => setPageNo((p) => p + 1)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Next
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
