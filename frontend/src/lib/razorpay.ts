import type { PaymentVerificationDTO } from "@/types/order";

export interface RazorpaySuccessPayload {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

export interface RazorpayFailedPayload {
  error: {
    code?: string;
    description?: string;
    source?: string;
    step?: string;
    reason?: string;
  };
}

export interface RazorpayCheckoutOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  theme?: {
    color?: string;
  };
  handler: (response: RazorpaySuccessPayload) => void;
  modal?: {
    ondismiss?: () => void;
    confirm_close?: boolean;
  };
}

export interface RazorpayInstance {
  open: () => void;
  on: (
    event: "payment.failed",
    callback: (response: RazorpayFailedPayload) => void
  ) => void;
}

type RazorpayConstructor = new (
  options: RazorpayCheckoutOptions
) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

const RAZORPAY_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let scriptPromise: Promise<void> | null = null;

export function loadRazorpayScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.reject(new Error("Razorpay Checkout requires a browser."));
  }

  if (window.Razorpay) {
    return Promise.resolve();
  }

  if (!scriptPromise) {
    scriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${RAZORPAY_SCRIPT_SRC}"]`
      );
      if (existing) {
        existing.addEventListener(
          "load",
          () => {
            if (window.Razorpay) {
              resolve();
            } else {
              existing.remove();
              scriptPromise = null;
              reject(new Error("Razorpay Checkout SDK failed to initialize."));
            }
          },
          { once: true }
        );
        existing.addEventListener(
          "error",
          () => {
            existing.remove();
            scriptPromise = null;
            reject(new Error("Failed to load Razorpay Checkout SDK."));
          },
          { once: true }
        );
        return;
      }

      const script = document.createElement("script");
      script.src = RAZORPAY_SCRIPT_SRC;
      script.async = true;
      script.onload = () => {
        if (window.Razorpay) {
          resolve();
        } else {
          script.remove();
          scriptPromise = null;
          reject(new Error("Razorpay Checkout SDK failed to initialize."));
        }
      };
      script.onerror = () => {
        script.remove();
        scriptPromise = null;
        reject(new Error("Failed to load Razorpay Checkout SDK."));
      };
      document.body.appendChild(script);
    });
  }

  return scriptPromise;
}

export function mapRazorpayToVerificationDTO(
  payload: RazorpaySuccessPayload
): PaymentVerificationDTO {
  return {
    razorpayOrderId: payload.razorpay_order_id,
    razorpayPaymentId: payload.razorpay_payment_id,
    razorpaySignature: payload.razorpay_signature,
  };
}
