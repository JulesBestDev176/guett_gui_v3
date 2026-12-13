/** Production : l'app parle à la vraie API (même origine, derrière Caddy). */
export const environment = {
  production: true,
  apiBase: '/api/v1',
  mockApi: false,
};
