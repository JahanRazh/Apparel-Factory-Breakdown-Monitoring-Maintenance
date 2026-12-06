import type { NextRequest } from "next/server";

export function getClientIp(request: NextRequest): string | undefined {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined
  );
}

export function cleanString(value: unknown, maxLen = 250): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

export function cleanStringArray(value: unknown, maxItems = 50): string[] {
  if (!Array.isArray(value)) return [];
  const unique = new Set<string>();
  for (const item of value) {
    if (typeof item === "string") {
      const trimmed = item.trim();
      if (trimmed.length > 0) unique.add(trimmed);
    }
    if (unique.size >= maxItems) break;
  }
  return Array.from(unique);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
