"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Edit3,
  Loader2,
  Lock,
  MapPin,
  PackageCheck,
  ShieldCheck,
} from "lucide-react";
import { useCurrentUser, useUpdateProfile } from "@/hooks/useAuth";
import { useCart } from "@/hooks/useCart";
import {
  usePendingOrder,
  useStartCheckout,
  useVerifyPayment,
} from "@/hooks/useOrders";
import { ApiError } from "@/lib/api/error";
import { ordersApi } from "@/lib/api/orders";
import { formatINR, formatOrderDate } from "@/lib/format";
import { queryKeys } from "@/lib/query/keys";
import {
  loadRazorpayScript,
  mapRazorpayToVerificationDTO,
} from "@/lib/razorpay";
import {
  extractZodFieldErrors,
  profileUpdateSchema,
} from "@/lib/validators/auth";
import { PendingOrderBanner } from "@/components/cart/PendingOrderBanner";
import { ProductImage } from "@/components/storefront/ProductImage";
import type { CurrentUserResponseDTO } from "@/types/auth";
import type { CheckoutResponseDTO, OrderResponseDTO } from "@/types/order";

interface CheckoutViewProps {
  initialUser: CurrentUserResponseDTO;
  autoResume?: boolean;
}

export function CheckoutView({
  initialUser,
  autoResume = false,
}: CheckoutViewProps) {
  const queryClient = useQueryClient();
  const { data: liveUser } = useCurrentUser();
  const user = liveUser ?? initialUser;

  // Declared before usePendingOrder so the query can disable on confirmation or sign-out
  const [confirmedOrder, setConfirmedOrder] =
    useState<OrderResponseDTO | null>(null);

  const { cart, totalItemCount, hasStockIssues, isLoading: cartLoading } =
    useCart();
  const pendingOrderQuery = usePendingOrder(
    liveUser !== null && !confirmedOrder
  );
  const startCheckout = useStartCheckout();
  const verifyPayment = useVerifyPayment();
  const updateProfile = useUpdateProfile();

  // Profile form state
  const [editingProfile, setEditingProfile] = useState(!user.profileComplete);
  const [firstName, setFirstName] = useState(user.firstName ?? "");
  const [lastName, setLastName] = useState(user.lastName ?? "");
  const [shippingAddress, setShippingAddress] = useState(
    user.shippingAddress ?? ""
  );
  const [profileFieldErrors, setProfileFieldErrors] = useState<
    Record<string, string>
  >({});
  const [profileError, setProfileError] = useState<string | null>(null);

  // Payment lifecycle state
  const [paymentStage, setPaymentStage] = useState<
    "idle" | "creating" | "modal_open" | "verifying"
  >("idle");
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [latePaymentNotice, setLatePaymentNotice] = useState<{
    message: string;
    paymentId: string;
  } | null>(null);

  const autoResumedRef = useRef(false);

  useEffect(() => {
    if (!editingProfile) {
      setFirstName(user.firstName ?? "");
      setLastName(user.lastName ?? "");
      setShippingAddress(user.shippingAddress ?? "");
    }
  }, [user, editingProfile]);

  async function openRazorpayModal(checkoutOrder: CheckoutResponseDTO) {
    setCheckoutError(null);
    setLatePaymentNotice(null);

    try {
      await loadRazorpayScript();
    } catch (err) {
      setPaymentStage("idle");
      setCheckoutError(
        err instanceof Error
          ? err.message
          : "Could not load Razorpay Checkout. Check your network connection."
      );
      return;
    }

    if (!window.Razorpay) {
      setPaymentStage("idle");
      setCheckoutError("Razorpay Checkout SDK is unavailable.");
      return;
    }

    setPaymentStage("modal_open");
    const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ");
    let paymentSucceeded = false;

    const rzp = new window.Razorpay({
      key: checkoutOrder.razorpayKeyId,
      amount: checkoutOrder.amountInPaise,
      currency: checkoutOrder.currency,
      name: "MaitraStore",
      description: `Order #${checkoutOrder.orderId}`,
      order_id: checkoutOrder.razorpayOrderId,
      prefill: {
        name: fullName || undefined,
        email: user.email,
        contact: user.phoneNumber,
      },
      theme: {
        color: "#0f172a",
      },
      handler: async (razorpayResponse) => {
        paymentSucceeded = true;
        setPaymentStage("verifying");
        setCheckoutError(null);

        try {
          const verificationPayload =
            mapRazorpayToVerificationDTO(razorpayResponse);
          const verifiedOrder =
            await verifyPayment.mutateAsync(verificationPayload);
          setConfirmedOrder(verifiedOrder);
        } catch (err) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.orders.pending,
          });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.orders.history,
          });

          if (err instanceof ApiError && err.isConflict) {
            try {
              const latestOrder = await ordersApi.getOrderById(
                checkoutOrder.orderId
              );
              if (
                latestOrder.status !== "PENDING" &&
                latestOrder.status !== "CANCELLED" &&
                !latestOrder.refundRequired
              ) {
                queryClient.setQueryData(queryKeys.orders.pending, null);
                queryClient.setQueryData(
                  queryKeys.orders.detail(latestOrder.orderId),
                  latestOrder
                );
                void queryClient.invalidateQueries({
                  queryKey: queryKeys.cart.root,
                });
                setConfirmedOrder(latestOrder);
                return;
              }
              if (
                latestOrder.refundRequired ||
                latestOrder.status === "CANCELLED"
              ) {
                setLatePaymentNotice({
                  message: err.message,
                  paymentId: razorpayResponse.razorpay_payment_id,
                });
                return;
              }
            } catch {
              // Fall through to generic conflict error if order re-fetch fails
            }

            setCheckoutError(err.message);
          } else if (err instanceof ApiError || err instanceof Error) {
            setCheckoutError(err.message);
          } else {
            setCheckoutError(
              "Payment verification failed. Check your Orders page before retrying."
            );
          }
        } finally {
          setPaymentStage("idle");
        }
      },
      modal: {
        confirm_close: true,
        ondismiss: () => {
          if (!paymentSucceeded) {
            setPaymentStage("idle");
            void queryClient.invalidateQueries({
              queryKey: queryKeys.orders.pending,
            });
            setCheckoutError(
              "Payment window was closed before completion. Your order is still reserved—use Resume Payment above or cancel it."
            );
          }
        },
      },
    });

    rzp.on("payment.failed", (failedEvent) => {
      setPaymentStage("idle");
      void queryClient.invalidateQueries({
        queryKey: queryKeys.orders.pending,
      });
      const reason =
        failedEvent.error?.description ||
        "Payment failed at the gateway. Your order is still reserved—you can retry payment before the timer expires.";
      setCheckoutError(reason);
    });

    rzp.open();
  }

  // Support deep-link /checkout?resume=1 from the Cart page
  useEffect(() => {
    if (
      autoResume &&
      !autoResumedRef.current &&
      pendingOrderQuery.data &&
      new Date(pendingOrderQuery.data.expiresAt).getTime() > Date.now()
    ) {
      autoResumedRef.current = true;
      void openRazorpayModal(pendingOrderQuery.data);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoResume, pendingOrderQuery.data]);

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileFieldErrors({});
    setProfileError(null);

    const parsed = profileUpdateSchema.safeParse({
      firstName,
      lastName,
      shippingAddress,
    });

    if (!parsed.success) {
      setProfileFieldErrors(extractZodFieldErrors(parsed.error));
      return;
    }

    try {
      await updateProfile.mutateAsync(parsed.data);
      setEditingProfile(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.fieldErrors) setProfileFieldErrors(err.fieldErrors);
        setProfileError(err.message);
      } else {
        setProfileError("Unable to save shipping details. Please try again.");
      }
    }
  }

  async function handleStartPayment() {
    setCheckoutError(null);
    setLatePaymentNotice(null);
    setPaymentStage("creating");

    try {
      const checkoutOrder = await startCheckout.mutateAsync();
      await openRazorpayModal(checkoutOrder);
    } catch (err) {
      setPaymentStage("idle");
      if (err instanceof ApiError) {
        setCheckoutError(err.message);
        if (err.isConflict) {
          void queryClient.invalidateQueries({
            queryKey: queryKeys.orders.pending,
          });
          void queryClient.invalidateQueries({
            queryKey: queryKeys.cart.root,
          });
        }
      } else {
        setCheckoutError("Could not start checkout. Please try again.");
      }
    }
  }

  // --- Post-Payment Confirmed View ---
  if (confirmedOrder) {
    return (
      <div className="mx-auto max-w-3xl rounded-2xl border border-emerald-200 bg-white p-8 shadow-xs">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <PackageCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-bold tracking-wide text-emerald-700 uppercase">
              Payment Verified
            </p>
            <h2 className="mt-0.5 text-2xl font-bold text-slate-950">
              Order #{confirmedOrder.orderId} Confirmed
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Placed on {formatOrderDate(confirmedOrder.orderDate)}. A
              confirmation email is on its way to{" "}
              <span className="font-semibold text-slate-900">
                {confirmedOrder.customerEmail ?? user.email}
              </span>
              .
            </p>
          </div>
        </div>

        <dl className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-semibold text-slate-600 uppercase">
              Status
            </dt>
            <dd className="mt-1 font-bold text-slate-950">
              {confirmedOrder.status}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-slate-600 uppercase">
              Amount Paid
            </dt>
            <dd className="mt-1 font-bold text-slate-950">
              {formatINR(confirmedOrder.totalAmount)}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-slate-600 uppercase">
              Razorpay Payment ID
            </dt>
            <dd className="mt-1 font-mono text-xs font-semibold text-slate-900">
              {confirmedOrder.razorpayPaymentId ?? "—"}
            </dd>
          </div>
          <div>
            <dt className="text-xs font-semibold text-slate-600 uppercase">
              Shipping Address
            </dt>
            <dd className="mt-1 text-slate-900">
              {confirmedOrder.shippingAddress}
            </dd>
          </div>
        </dl>

        <div className="mt-6">
          <h3 className="text-sm font-bold text-slate-950">Items Ordered</h3>
          <ul className="mt-3 divide-y divide-slate-200 rounded-xl border border-slate-200">
            {confirmedOrder.items.map((item, idx) => (
              <li
                key={`${item.productId ?? idx}`}
                className="flex items-center justify-between gap-4 px-4 py-3 text-sm"
              >
                <div>
                  <p className="font-semibold text-slate-950">
                    {item.productName}
                  </p>
                  <p className="text-xs text-slate-600">
                    {item.quantity} × {formatINR(item.priceAtPurchase)}
                  </p>
                </div>
                <span className="font-semibold text-slate-950">
                  {formatINR(item.subTotal)}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            href="/products"
            className="rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Continue Shopping
          </Link>
          <Link
            href="/orders"
            className="rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-900 hover:bg-slate-50"
          >
            View Order History
          </Link>
        </div>
      </div>
    );
  }

  const isPaymentBusy = paymentStage !== "idle";
  const hasPendingOrder = Boolean(pendingOrderQuery.data);
  const canStartNewCheckout =
    user.profileComplete &&
    !editingProfile &&
    !hasPendingOrder &&
    !hasStockIssues &&
    cart.items.length > 0 &&
    !isPaymentBusy;

  return (
    <div>
      {/* Late Payment Refund Notice (409 LatePaymentException) */}
      {latePaymentNotice && (
        <div
          role="alert"
          className="mb-6 rounded-xl border-2 border-red-300 bg-red-50 p-5 text-red-950"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" />
            <div className="space-y-1.5 text-sm">
              <p className="font-bold">Order Expired Before Payment Confirmation</p>
              <p>{latePaymentNotice.message}</p>
              <p className="font-mono text-xs text-red-900">
                Payment Reference: {latePaymentNotice.paymentId}
              </p>
              <div className="pt-2">
                <Link
                  href="/orders"
                  className="inline-flex rounded-lg bg-red-800 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-900"
                >
                  View Order Status
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pending Order Banner */}
      {pendingOrderQuery.data && (
        <PendingOrderBanner
          pendingOrder={pendingOrderQuery.data}
          onResumePayment={(order) => void openRazorpayModal(order)}
          onRefreshStatus={() => void pendingOrderQuery.refetch()}
          isPaymentBusy={isPaymentBusy}
        />
      )}

      {checkoutError && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-medium text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
          <span>{checkoutError}</span>
        </div>
      )}

      {paymentStage === "verifying" && (
        <div
          role="status"
          className="mb-6 flex items-center gap-3 rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-sm font-semibold text-indigo-950"
        >
          <Loader2 className="h-5 w-5 animate-spin text-indigo-700" />
          Verifying your payment signature with MaitraStore... Please do not
          close this tab.
        </div>
      )}

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left Column: Shipping Gate & Items */}
        <div className="space-y-6 lg:col-span-7">
          {/* Step 1: Shipping Details / Profile Gate */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-4">
              <h2 className="flex items-center gap-2 text-lg font-bold text-slate-950">
                <MapPin className="h-5 w-5 text-indigo-700" aria-hidden="true" />
                Shipping Details
              </h2>
              {user.profileComplete && !editingProfile && (
                <button
                  type="button"
                  onClick={() => setEditingProfile(true)}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 hover:underline"
                >
                  <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </button>
              )}
            </div>

            {!user.profileComplete && (
              <p className="mt-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-950">
                Complete your name and shipping address below to unlock
                checkout.
              </p>
            )}

            {editingProfile ? (
              <form
                onSubmit={handleSaveProfile}
                noValidate
                className="mt-4 space-y-4"
              >
                {profileError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                  >
                    {profileError}
                  </p>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="checkout-first-name"
                      className="block text-sm font-semibold text-slate-900"
                    >
                      First name
                    </label>
                    <input
                      id="checkout-first-name"
                      type="text"
                      required
                      maxLength={100}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
                      placeholder="Aarav"
                    />
                    {profileFieldErrors.firstName && (
                      <p className="mt-1 text-xs font-medium text-red-700">
                        {profileFieldErrors.firstName}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="checkout-last-name"
                      className="block text-sm font-semibold text-slate-900"
                    >
                      Last name
                    </label>
                    <input
                      id="checkout-last-name"
                      type="text"
                      required
                      maxLength={100}
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
                      placeholder="Sharma"
                    />
                    {profileFieldErrors.lastName && (
                      <p className="mt-1 text-xs font-medium text-red-700">
                        {profileFieldErrors.lastName}
                      </p>
                    )}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="checkout-shipping-address"
                    className="block text-sm font-semibold text-slate-900"
                  >
                    Full shipping address
                  </label>
                  <textarea
                    id="checkout-shipping-address"
                    rows={3}
                    required
                    maxLength={400}
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-950 placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/15 focus:outline-none"
                    placeholder="House/Flat No., Street, Landmark, City, State, PIN Code"
                  />
                  <p className="mt-1 text-xs text-slate-600">
                    {shippingAddress.trim().length}/400 characters
                  </p>
                  {profileFieldErrors.shippingAddress && (
                    <p className="mt-1 text-xs font-medium text-red-700">
                      {profileFieldErrors.shippingAddress}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={updateProfile.isPending}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                  >
                    {updateProfile.isPending && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    {updateProfile.isPending
                      ? "Saving..."
                      : "Save Shipping Details"}
                  </button>
                  {user.profileComplete && (
                    <button
                      type="button"
                      onClick={() => setEditingProfile(false)}
                      className="cursor-pointer rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm">
                <div className="flex items-center gap-2 font-bold text-slate-950">
                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                  {user.firstName} {user.lastName}
                </div>
                <p className="mt-1.5 whitespace-pre-line text-slate-700">
                  {user.shippingAddress}
                </p>
                <p className="mt-2 text-xs text-slate-600">
                  Contact: {user.phoneNumber} • {user.email}
                </p>
              </div>
            )}
          </div>

          {/* Step 2: Cart Items Review */}
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-950">
                Order Items ({totalItemCount})
              </h2>
              <Link
                href="/cart"
                className="text-xs font-semibold text-indigo-700 hover:underline"
              >
                Edit cart
              </Link>
            </div>

            {cartLoading ? (
              <div className="flex items-center gap-2 py-8 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading cart items...
              </div>
            ) : cart.items.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-600">
                Your cart is empty.{" "}
                <Link
                  href="/products"
                  className="font-semibold text-slate-950 underline"
                >
                  Browse products
                </Link>
              </div>
            ) : (
              <ul className="mt-4 divide-y divide-slate-200">
                {cart.items.map((item) => {
                  const stockProblem =
                    item.availableStock <= 0 ||
                    item.quantity > item.availableStock;
                  return (
                    <li
                      key={item.productId}
                      className="flex items-center gap-4 py-3.5"
                    >
                      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        <ProductImage
                          src={item.imageUrl}
                          alt={item.productName}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-950">
                          {item.productName}
                        </p>
                        <p className="text-xs text-slate-600">
                          Qty {item.quantity} × {formatINR(item.price)}
                        </p>
                        {stockProblem && (
                          <p className="mt-0.5 text-xs font-semibold text-red-700">
                            Only {item.availableStock} in stock — adjust in cart
                          </p>
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-950">
                        {formatINR(item.subTotal)}
                      </p>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>

        {/* Right Column: Payment Summary */}
        <aside className="lg:col-span-5">
          <div className="sticky top-24 rounded-xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-lg font-bold text-slate-950">
              Payment Summary
            </h2>

            <dl className="mt-4 space-y-2.5 border-t border-slate-100 pt-4 text-sm">
              <div className="flex justify-between text-slate-700">
                <dt>Cart subtotal</dt>
                <dd className="font-semibold text-slate-950">
                  {formatINR(cart.cartTotal)}
                </dd>
              </div>
              <div className="flex justify-between text-slate-700">
                <dt>Shipping</dt>
                <dd className="font-semibold text-emerald-700">Free</dd>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-3 text-base font-bold text-slate-950">
                <dt>Total Payable</dt>
                <dd>{formatINR(cart.cartTotal)}</dd>
              </div>
            </dl>

            {hasPendingOrder && (
              <p className="mt-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
                You already have an active pending order. Use{" "}
                <strong>Resume Payment</strong> or{" "}
                <strong>Cancel Pending Order</strong> in the banner above.
              </p>
            )}

            {hasStockIssues && !hasPendingOrder && (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                Some items exceed available stock.{" "}
                <Link href="/cart" className="font-bold underline">
                  Update your cart
                </Link>{" "}
                before paying.
              </p>
            )}

            <button
              type="button"
              onClick={handleStartPayment}
              disabled={!canStartNewCheckout}
              className="mt-5 flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600"
            >
              {isPaymentBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <CreditCard className="h-4 w-4" aria-hidden="true" />
              )}
              {paymentStage === "creating"
                ? "Reserving stock & creating order..."
                : paymentStage === "modal_open"
                  ? "Complete payment in Razorpay..."
                  : paymentStage === "verifying"
                    ? "Verifying payment..."
                    : `Pay ${formatINR(cart.cartTotal)} with Razorpay`}
            </button>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-xs text-slate-600">
              <p className="flex items-center gap-2">
                <Lock className="h-3.5 w-3.5 text-slate-700" />
                Stock is reserved for 10 minutes once checkout begins.
              </p>
              <p className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-slate-700" />
                Cart clears only after payment verification succeeds.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
