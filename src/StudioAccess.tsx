import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import skyline from './assets/images/access/3.webp';
import monas from './assets/images/access/1.webp';
import selamatDatang from './assets/images/access/2.webp';
import transjakarta from './assets/images/access/4.webp';
import cityMarks from './assets/images/access/5.webp';
import posters from './assets/images/access/6.webp';
import stories from './assets/images/access/7.webp';
import historyBanner from './assets/images/access/8.webp';
import energyBanner from './assets/images/access/9.webp';
import feed from './assets/images/access/10.webp';

import installation from './assets/images/access/11.webp';
import flags from './assets/images/access/12.webp';
import mascots from './assets/images/access/15.webp';
import campaignBus from './assets/images/studio-transjakarta.webp';
import abangNone from './assets/images/studio-abang-none.webp';

const exhibition = [
  { src: installation, title: 'Kampanye di ruang publik', crop: 'photo', position: '28% 50%' },
  { src: skyline, title: 'Jakarta siang dan malam', crop: 'photo' },
  { src: flags, title: 'Panji 5 Abad Jakarta', crop: 'photo' },
  { src: campaignBus, title: 'Kampanye di Transjakarta', crop: 'photo' },
  { src: abangNone, title: 'Abang dan None Jakarta', crop: 'letterbox' },
  { src: cityMarks, title: 'Ikon kota dalam grafis kampanye', crop: 'marks' },
  { src: posters, title: 'Poster 5 Abad Jakarta', crop: 'posters' },
  { src: monas, title: 'Senja di Monas', crop: 'photo' },
  { src: stories, title: 'Budaya, kuliner, dan warga Jakarta', crop: 'stories' },
  { src: historyBanner, title: 'Sejak 1527', crop: 'history' },
  { src: energyBanner, title: 'Energi 2027', crop: 'energy' },
  { src: selamatDatang, title: 'Monumen Selamat Datang', crop: 'photo' },
  { src: feed, title: 'Desain untuk media sosial', crop: 'feed' },
  { src: transjakarta, title: 'Transjakarta', crop: 'photo' },
  { src: mascots, title: 'Contoh desain maskot', crop: 'mascots' },
];

const App = lazy(() => import('./App'));
type Session = { authenticated: boolean; googleConfigured: boolean };

export default function StudioAccess() {
  const [session, setSession] = useState<Session | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [background, setBackground] = useState({ current: 0, previous: null as number | null });
  const [paused, setPaused] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const authenticated = session?.authenticated;
  const featured = exhibition[background.current];

  function browse(direction: number) {
    setPaused(true);
    setBackground(({ current }) => ({
      current: (current + direction + exhibition.length) % exhibition.length,
      previous: current,
    }));
  }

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

  useEffect(() => {
    if (paused || authenticated) return;
    let cancelled = false;
    async function findNextImage() {
      for (let offset = 1; offset < exhibition.length && !cancelled; offset += 1) {
        const index = (background.current + offset) % exhibition.length;
        const image = new Image();
        image.src = exhibition[index].src;
        try {
          await image.decode();
          return index;
        } catch {
          // Keep looking so a missing image cannot stall the gallery.
        }
      }
      return null;
    }

    const nextImage = findNextImage();
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      const nextIndex = await nextImage;
      if (!cancelled && !document.hidden && nextIndex !== null) {
        window.clearInterval(timer);
        setBackground({ current: nextIndex, previous: background.current });
      }
    }, 9000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [authenticated, background.current, paused]);

  if (session?.authenticated) {
    return <Suspense fallback={<p className="access-loading" role="status">Membuka studio…</p>}><App /></Suspense>;
  }

  return (
    <main className="access-page">
      <img className="access-anniversary-mark" src="/assets/logo-5abad-white.svg" alt="5 Abad Jakarta" />
      <div className="access-art" aria-hidden="true">
        {[background.previous, background.current].map((index) => {
          if (index === null) return null;
          const image = exhibition[index];
          return <img
            key={image.src}
            className="access-city"
            data-active={index === background.current}
            src={image.src}
            style={{ objectPosition: image.position }}
            alt=""
          />;
        })}
      </div>
      <div className="access-form">
        <section className="access-card" aria-labelledby="access-title">
          <div className="access-marks">
            <img src="/assets/logo-saya-jakarta-white.svg" alt="Saya … Jakarta" />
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
          <div className="access-credit">
            <img className="access-community-mark" src="/assets/prakarsa-warga.jpg" alt="Prakarsa Warga" width={150} height={150} />
            <p className="access-disclaimer">
              <strong>Aplikasi ini bukan aplikasi resmi Pemerintah Provinsi DKI Jakarta.</strong>{' '}
              Aplikasi ini diprakarsai oleh Prakarsa Warga dan dibuat oleh Erik G Supriatna, warga Jakarta yang saat ini mengabdi di salah satu anak usaha BUMD Jakarta.
            </p>
          </div>
        </section>
      </div>
      <figure className="access-exhibition" aria-label="Galeri 5 Abad Jakarta">
        <div className="access-exhibition-frame" data-layout={featured.crop === 'photo' ? 'photo' : 'artwork'}>
          <img
            key={featured.src}
            className="access-exhibition-image"
            data-crop={featured.crop}
            src={featured.src}
            style={{ objectPosition: featured.position }}
            alt=""
          />
        </div>
        <figcaption className="access-exhibition-footer">
          <div className="access-exhibition-caption" aria-live={paused ? 'polite' : 'off'}>
            <span>{String(background.current + 1).padStart(2, '0')} / {exhibition.length}</span>
            <strong>{featured.title}</strong>
          </div>
          <div className="access-exhibition-controls">
            <button type="button" aria-label="Gambar sebelumnya" onClick={() => browse(-1)}>
              <ChevronLeft aria-hidden="true" size={18} />
            </button>
            <button
              type="button"
              aria-label={paused ? 'Putar galeri otomatis' : 'Jeda galeri otomatis'}
              onClick={() => setPaused(value => !value)}
            >
              {paused ? <Play aria-hidden="true" size={16} /> : <Pause aria-hidden="true" size={16} />}
            </button>
            <button type="button" aria-label="Gambar berikutnya" onClick={() => browse(1)}>
              <ChevronRight aria-hidden="true" size={18} />
            </button>
          </div>
        </figcaption>
      </figure>
    </main>
  );
}
