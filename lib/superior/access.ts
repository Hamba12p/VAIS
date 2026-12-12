export function isOwner(userId: string | undefined, ownerId: string | undefined) {
  return Boolean(ownerId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ownerId) && userId === ownerId);
}

export function safeReturnPath(value: string | null | undefined) {
  if (!value || value.includes("\\") || value.includes("%") || /[\r\n]/.test(value)) return "/superior";
  if (value !== "/superior" && !value.startsWith("/superior/")) return "/superior";
  if (/^\/superior\/(login|mfa)(\/|\?|$)/.test(value)) return "/superior";
  return value;
}
