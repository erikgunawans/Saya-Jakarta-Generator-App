const themeKey = 'saya-jakarta-theme';

export function prefersDarkStudio(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(themeKey) === 'dark';
  } catch {
    return false;
  }
}

export function saveStudioTheme(dark: boolean) {
  try {
    window.localStorage.setItem(themeKey, dark ? 'dark' : 'light');
  } catch {
    // The selected theme still applies for this visit when storage is unavailable.
  }
}

export function applyStudioTheme(dark: boolean) {
  document.documentElement.classList.toggle('dark', dark);
  const icon = document.querySelector<HTMLLinkElement>('#studio-favicon');
  if (icon) icon.href = dark ? '/favicon-5abad-white.svg' : '/favicon-5abad-color.svg';
}
