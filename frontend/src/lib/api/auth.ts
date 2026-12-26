import { apiClient } from "@/lib/api/client";
import { ApiError, parseApiError } from "@/lib/api/error";
import type {
  AuthSessionResponse,
  CurrentUserResponseDTO,
  LoginRequestDTO,
  ProfileUpdateRequestDTO,
  RegisterRequestDTO,
  UserResponseDTO,
} from "@/types/auth";

/**
 * Calls Next.js BFF POST /api/auth/login directly.
 * Intentionally bypasses the global 401 redirect handler so wrong credentials
 * render an inline error on the login form.
 */
export async function login(
  credentials: LoginRequestDTO
): Promise<AuthSessionResponse> {
  let response: Response;
  try {
    response = await fetch("/api/auth/login", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({
        email: credentials.email.trim(),
        password: credentials.password,
      }),
    });
  } catch {
    throw new ApiError({
      status: 0,
      error: "Network Error",
      message: "Unable to connect to the server. Please check your connection.",
    });
  }

  if (!response.ok) {
    throw await parseApiError(response);
  }

  return (await response.json()) as AuthSessionResponse;
}

export async function logout(): Promise<void> {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
    // Even if network fails, client state will still clear locally
  }
}

export async function register(
  payload: RegisterRequestDTO
): Promise<UserResponseDTO> {
  return apiClient.post<UserResponseDTO>("/users/register", {
    email: payload.email.trim(),
    phoneNumber: payload.phoneNumber.trim(),
    password: payload.password,
  });
}

export async function fetchCurrentUser(): Promise<CurrentUserResponseDTO | null> {
  try {
    return await apiClient.get<CurrentUserResponseDTO>("/users/me", {
      skipUnauthorizedHandler: true,
    });
  } catch (err) {
    if (err instanceof ApiError && err.isUnauthorized) {
      return null;
    }
    throw err;
  }
}

export async function updateMyProfile(
  payload: ProfileUpdateRequestDTO
): Promise<CurrentUserResponseDTO> {
  return apiClient.patch<CurrentUserResponseDTO>(
    "/users/update-myProfile",
    payload
  );
}
