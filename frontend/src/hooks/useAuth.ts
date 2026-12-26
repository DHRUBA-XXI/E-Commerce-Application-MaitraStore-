"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  fetchCurrentUser,
  login,
  logout,
  register,
  updateMyProfile,
} from "@/lib/api/auth";
import { syncGuestCartToServer } from "@/lib/cart/guestCart";
import { queryKeys } from "@/lib/query/keys";
import type {
  AuthSessionResponse,
  CurrentUserResponseDTO,
  LoginRequestDTO,
  ProfileUpdateRequestDTO,
  RegisterRequestDTO,
} from "@/types/auth";

export function useCurrentUser() {
  return useQuery<CurrentUserResponseDTO | null>({
    queryKey: queryKeys.auth.me,
    queryFn: fetchCurrentUser,
    staleTime: 60_000,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();

  return useMutation<AuthSessionResponse, Error, LoginRequestDTO>({
    mutationFn: async (credentials) => {
      const session = await login(credentials);
      await syncGuestCartToServer();
      return session;
    },
    onSuccess: (data) => {
      queryClient.setQueryData(queryKeys.auth.me, data.user);
      queryClient.invalidateQueries({ queryKey: queryKeys.cart.root });
      queryClient.invalidateQueries({ queryKey: queryKeys.orders.pending });
    },
  });
}

export type RegisterOutcome =
  | { status: "logged_in"; session: AuthSessionResponse }
  | { status: "registered_only" };

export function useRegisterAndLogin() {
  const queryClient = useQueryClient();

  return useMutation<RegisterOutcome, Error, RegisterRequestDTO>({
    mutationFn: async (payload) => {
      await register(payload);
      try {
        const session = await login({
          email: payload.email.trim(),
          password: payload.password,
        });
        await syncGuestCartToServer();
        return { status: "logged_in", session };
      } catch {
        return { status: "registered_only" };
      }
    },
    onSuccess: (result) => {
      if (result.status === "logged_in") {
        queryClient.setQueryData(queryKeys.auth.me, result.session.user);
        queryClient.invalidateQueries({ queryKey: queryKeys.cart.root });
      }
    },
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();

  return useMutation<CurrentUserResponseDTO, Error, ProfileUpdateRequestDTO>({
    mutationFn: updateMyProfile,
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(queryKeys.auth.me, updatedUser);
    },
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  const router = useRouter();

  return useMutation({
      mutationFn: async () => {
    queryClient.setQueryData(queryKeys.auth.me, null);
    await queryClient.cancelQueries({ queryKey: queryKeys.cart.root });
    await queryClient.cancelQueries({ queryKey: queryKeys.orders.root });
    await queryClient.cancelQueries({
      queryKey: queryKeys.inventory.adminProducts,
    });
    await logout();
  },
  onSettled: () => {
    queryClient.removeQueries({ queryKey: queryKeys.cart.root });
    queryClient.removeQueries({ queryKey: queryKeys.orders.root });
    queryClient.removeQueries({
      queryKey: queryKeys.inventory.adminProducts,
    });
    router.push("/");
    router.refresh();
  },

  });
}

