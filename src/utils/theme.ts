export function prefersDarkStudio(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const saved = window.localStorage.getItem('saya-jakarta-theme');
    if (saved === 'dark' || saved === 'light') return saved === 'dark';
  } catch {
    // Browser privacy settings can make storage unavailable on the public sign-in page.
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function updateStudioFavicon(dark: boolean) {
  const icon = document.querySelector<HTMLLinkElement>('#studio-favicon');
  if (icon) icon.href = dark ? '/favicon-5abad-white.svg' : '/favicon-5abad-color.svg';
}
