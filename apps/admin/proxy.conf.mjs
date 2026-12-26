// Le tableau de bord n'est pas mis en ligne : ce relais local l'unit à l'API déployée, sans réglage CORS.
// Adresse de l'API : GUETTGUI_API_URL dans apps/admin/.env.local (modèle : apps/admin/.env.example).
const target = (process.env.GUETTGUI_API_URL || 'http://localhost:3000').replace(/\/+$/, '').replace(/\/api(\/v1)?$/, '');

export default {
  '/api': { target, changeOrigin: true, secure: true },
};
