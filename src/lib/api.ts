export const API_BASE = '/api/game';

/** En-têtes JSON, avec le token admin s'il est fourni. */
export function jsonHeaders(adminToken?: string | null): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (adminToken) headers.Authorization = `Bearer ${adminToken}`;
  return headers;
}
