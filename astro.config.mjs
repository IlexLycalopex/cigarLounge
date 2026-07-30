// @ts-check
import { defineConfig } from 'astro/config';

// https://astro.build/config
export default defineConfig({
  site: process.env.SITE_URL ?? 'https://ilexlycalopex.github.io',
  base: process.env.BASE_PATH ?? '/cigarLounge', // ← must match the GitHub repo name
  output: 'static',
});
