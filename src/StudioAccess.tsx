import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowUpRight } from 'lucide-react';
import jakarta from './assets/images/jakarta-studio.webp';
import kotaTua from './assets/images/preset_kota_tua_siang_1797077300111.jpg';
import betawi from './assets/images/preset_ikon_betawi_1797077300520.jpg';

const App = lazy(() => import('./App'));
type Session = { authenticated: boolean; googleConfigured: boolean };

export default function StudioAccess() {
  const [session, setSession] = useState<Session | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const signup = location.pathname === '/daftar';
  const authError = new URLSearchParams(location.search).has('error');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/auth/session', { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('Unable to check session');
        return response.json() as Promise<Session>;
      })
      .then(setSession)
      .catch(() => {
        if (!controller.signal.aborted) setUnavailable(true);
      });
    return () => controller.abort();
  }, []);

  if (session?.authenticated) {
    return <Suspense fallback={<p className="access-loading" role="status">Membuka studio…</p>}><App /></Suspense>;
  }

  return (
    <main className="access-page">
      <div className="access-art" aria-hidden="true">
        <img className="access-city" src={jakarta} alt="" />
        <img className="access-kota" src={kotaTua} alt="" />
        <img className="access-betawi" src={betawi} alt="" />
      </div>
      <section className="access-card" aria-labelledby="access-title">
        <div className="access-marks">
          <img src="/assets/logo-saya-jakarta-white.svg" alt="Saya … Jakarta" />
          <img src="/assets/logo-5abad-white.svg" alt="5 Abad Jakarta" />
        </div>
        <h1 id="access-title">{signup ? 'Daftar ke studio' : 'Masuk ke studio'}</h1>
        <p>Buat visual dari foto dan cerita Anda untuk merayakan 5 Abad Jakarta.</p>
        {session?.googleConfigured ? (
          <a className="access-google" href="/auth/google">
            {signup ? 'Daftar dengan Google' : 'Masuk dengan Google'}
            <ArrowUpRight size={18} aria-hidden="true" />
          </a>
        ) : (
          <button className="access-google" type="button" disabled>
            {signup ? 'Daftar dengan Google' : 'Masuk dengan Google'}
          </button>
        )}
        {(authError || unavailable || session?.googleConfigured === false) && (
          <p className="access-status" role="status">
            {unavailable ? 'Layanan masuk sedang tidak tersedia. Muat ulang untuk mencoba lagi.'
              : session?.googleConfigured === false ? 'Google Sign-In belum dikonfigurasi.'
              : 'Masuk dengan Google belum berhasil. Silakan coba lagi.'}
          </p>
        )}
        <p className="access-switch">
          {signup ? 'Sudah punya akun?' : 'Baru di studio?'}{' '}
          <a href={signup ? '/masuk' : '/daftar'}>{signup ? 'Masuk' : 'Daftar'}</a>
        </p>
      </section>
    </main>
  );
}
