"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQueryClient,
} from "@tanstack/react-query";
import { useCurrentUser } from "@/hooks/useAuth";
import { registerUnauthorizedHandler } from "@/lib/api/client";
import { ApiError } from "@/lib/api/error";
import {
  readGuestCartEntries,
  syncGuestCartToServer,
} from "@/lib/cart/guestCart";
import { queryKeys } from "@/lib/query/keys";
import type { CurrentUserResponseDTO } from "@/types/auth";

interface AppProvidersProps {
  initialUser: CurrentUserResponseDTO | null;
  children: ReactNode;
}

function GuestCartSyncBridge() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) return;
    if (readGuestCartEntries().length === 0) return;

    void syncGuestCartToServer().then(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.cart.root });
    });
  }, [user, queryClient]);

  return null;
}

export function AppProviders({ initialUser, children }: AppProvidersProps) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          refetchOnWindowFocus: false,
          retry: (failureCount, error) => {
            if (
              error instanceof ApiError &&
              error.status >= 400 &&
              error.status < 500
            ) {
              return false;
            }
            return failureCount < 1;
          },
        },
        mutations: {
          retry: false,
        },
      },
    });

    client.setQueryData(queryKeys.auth.me, initialUser);
    return client;
  });

  useEffect(() => {
    registerUnauthorizedHandler(({ isProtectedRoute, loginUrl }) => {
      queryClient.setQueryData(queryKeys.auth.me, null);
      queryClient.removeQueries({ queryKey: queryKeys.cart.root });
      queryClient.removeQueries({ queryKey: queryKeys.orders.root });
      queryClient.removeQueries({
      queryKey: queryKeys.inventory.adminProducts,
    });
      if (isProtectedRoute) {
        window.location.assign(loginUrl);
      }
    });
    return () => {
      registerUnauthorizedHandler(null);
    };
  }, [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <GuestCartSyncBridge />
      {children}
    </QueryClientProvider>
  );
}
