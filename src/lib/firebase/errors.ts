export type AuthErrorTranslationKey =
  | "auth.errors.invalidCredentials"
  | "auth.errors.userDisabled"
  | "auth.errors.tooManyRequests"
  | "auth.errors.networkError"
  | "auth.errors.invalidEmail"
  | "auth.errors.firebaseNotConfigured"
  | "auth.errors.accountNotProvisioned"
  | "auth.errors.sessionFailed"
  | "auth.errors.generic";

export function mapFirebaseAuthError(error: unknown): AuthErrorTranslationKey {
  if (!error || typeof error !== "object") {
    return "auth.errors.generic";
  }

  const code = "code" in error ? String((error as { code?: unknown }).code) : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "auth.errors.invalidCredentials";
    case "auth/user-disabled":
      return "auth.errors.userDisabled";
    case "auth/too-many-requests":
      return "auth.errors.tooManyRequests";
    case "auth/network-request-failed":
      return "auth.errors.networkError";
    case "auth/invalid-email":
      return "auth.errors.invalidEmail";
    default:
      return "auth.errors.generic";
  }
}
