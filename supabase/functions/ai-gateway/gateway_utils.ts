export function readBearerToken(header: string | null): string | null {
  if (!header) return null;
  const parts = header.trim().split(/\s+/);
  if (parts.length !== 2 || !/^bearer$/i.test(parts[0]) || !parts[1]) return null;
  return parts[1];
}
