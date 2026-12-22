import type { AstroCookies } from 'astro';

// To add a color, list it here and give it a [data-theme] block in global.css.
export const THEMES = ['green', 'purple'] as const;
export type Theme = (typeof THEMES)[number];

/** The viewer's color, kept in a cookie so the page arrives in the right one. */
export const getTheme = (cookies: AstroCookies): Theme =>
  THEMES.find((theme) => theme === cookies.get('theme')?.value) ?? 'green';
