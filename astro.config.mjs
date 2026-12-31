import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://aquelarregg.com',
  trailingSlash: 'ignore',
  // Ese evento fue en 2024: el enlace viejo lleva al nuevo.
  redirects: { '/prueba/eventos/vct-americas-2023': '/prueba/eventos/vct-americas-2024/' },
  // La barra de Astro tapaba la de «Ver como».
  devToolbar: { enabled: false },
});
