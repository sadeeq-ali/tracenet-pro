// Report useful connection diagnostics without printing URIs, usernames, or passwords.
export function describeDatabaseError(error: unknown): string {
  const codes = new Set<string>();
  const visited = new Set<object>();
  function collect(value: unknown) {
    if (!value || typeof value !== 'object' || visited.has(value)) return;
    visited.add(value);
    const entry = value as { code?: unknown; cause?: unknown; error?: unknown; reason?: { servers?: Map<unknown, unknown> } };
    if (typeof entry.code === 'string' && /^[A-Z0-9_]+$/.test(entry.code)) codes.add(entry.code);
    if (typeof entry.code === 'number') codes.add(String(entry.code));
    collect(entry.cause);
    collect(entry.error);
    if (entry.reason?.servers instanceof Map) {
      for (const server of entry.reason.servers.values()) collect(server);
    }
  }
  collect(error);
  const details = codes.size ? ` Error code(s): ${[...codes].join(', ')}.` : '';
  if ([...codes].some(code => /SSL|TLS|CERT/.test(code))) {
    return `MongoDB TLS connection failed.${details} Check the database network/IP allowlist and any VPN, firewall, or TLS-inspecting proxy. Keep certificate verification enabled.`;
  }
  if (codes.has('18')) return 'MongoDB authentication failed (code 18). Check the database username, password, and authSource.';
  if (codes.has('11000')) return 'MongoDB index creation failed because duplicate values exist (code 11000). No records were deleted.';
  return `MongoDB connection or index initialization failed.${details} Check MONGODB_URI, database availability, network access, and database permissions.`;
}
