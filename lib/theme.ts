/**
 * Thèmes de l'interface, tels que next-themes les comprend.
 * « system » suit le réglage clair / sombre de l'appareil.
 */
export type ThemeChoice = 'light' | 'dark' | 'system';

export const THEME_CHOICES: readonly ThemeChoice[] = ['light', 'dark', 'system'];

/**
 * Ramène une valeur enregistrée dans un profil à un thème valide.
 * « auto » est l'ancienne valeur de l'option « Automatique » des paramètres :
 * next-themes ne la connaît pas, elle correspond à « system ».
 * Renvoie null pour une valeur absente ou inconnue.
 */
export function normalizeTheme(value: unknown): ThemeChoice | null {
  if (value === 'auto') return 'system';
  return typeof value === 'string' && (THEME_CHOICES as readonly string[]).includes(value)
    ? (value as ThemeChoice)
    : null;
}
