import { PrivacyNotice } from './components/PrivacyNotice';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ArrowUpRight, ChevronLeft, ChevronRight, Monitor, Pause, Play, Smartphone, X } from 'lucide-react';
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

const demos = {
  mobile: {
    title: 'Demo HP',
    description: 'Buat poster dari foto, pilih warna, lalu unduh.',
    src: '/demo/saya-jakarta-demo-hp.mp4?v=alamat-studio',
    poster: '/demo/poster.jpg?v=monas-desktop',
    captions: '/demo/takarir-id.vtt?v=monas-desktop',
    icon: Smartphone,
  },
  desktop: {
    title: 'Demo desktop',
    description: 'Pilih atau unggah logo instansi, lalu lihat desain pada mug.',
    src: '/demo/saya-jakarta-demo-desktop.mp4?v=sampul-qr',
    poster: '/demo/poster-desktop.jpg?v=sampul-qr',
    captions: '/demo/takarir-desktop-id.vtt?v=sampul-qr',
    icon: Monitor,
  },
} as const;

type DemoId = keyof typeof demos;
const demoIds: DemoId[] = ['mobile', 'desktop'];

const motionPreference = '(prefers-reduced-motion: reduce)';

function savesData() {
  const browser = navigator as Navigator & { connection?: { saveData?: boolean } };
  return browser.connection?.saveData === true;
}

export default function StudioAccess() {
  const [session, setSession] = useState<Session | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [background, setBackground] = useState({ current: 0, previous: null as number | null });
  const [paused, setPaused] = useState(() => window.matchMedia(motionPreference).matches || savesData());
  const demoDialog = useRef<HTMLDialogElement>(null);
  const [demoOpen, setDemoOpen] = useState(false);
  const player = useRef<HTMLVideoElement>(null);
  const [demoId, setDemoId] = useState<DemoId | null>(null);
  const lastChoice = useRef<DemoId>('mobile');
  const demo = demoId ? demos[demoId] : null;

  useEffect(() => {
    if (demoOpen) {
      const target = demoId ? '.access-demo-back' : `[data-choice="${lastChoice.current}"]`;
      demoDialog.current?.querySelector<HTMLButtonElement>(target)?.focus();
    }
  }, [demoId, demoOpen]);

  function stopDemo() {
    player.current?.pause();
    setDemoId(null);
  }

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
  const privacyPage = location.pathname === '/privasi';
  const authError = new URLSearchParams(location.search).has('error');

  useEffect(() => {
    if (privacyPage || authenticated) return;
    const originalTitle = document.title;
    document.title = (signup ? 'Daftar ke studio' : 'Masuk ke studio') + ' · Saya Jakarta';
    return () => { document.title = originalTitle; };
  }, [authenticated, privacyPage, signup]);

  useEffect(() => {
    const preference = window.matchMedia(motionPreference);
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setPaused(true);
    };
    preference.addEventListener('change', onChange);
    return () => preference.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (privacyPage) return;
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    fetch('/auth/session', { signal: controller.signal, cache: 'no-store' })
      .then(response => {
        if (!response.ok) throw new Error('Unable to check session');
        return response.json() as Promise<Session>;
      })
      .then(result => { if (active) setSession(result); })
      .catch(() => { if (active) setUnavailable(true); })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [attempt, privacyPage]);

  useEffect(() => {
    if (paused || demoOpen || authenticated || privacyPage) return;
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

    let nextImage: Promise<number | null> | undefined;
    const preload = window.setTimeout(() => {
      if (!document.hidden && !savesData()) nextImage = findNextImage();
    }, 7500);
    const timer = window.setInterval(async () => {
      if (document.hidden) return;
      const nextIndex = await (nextImage ??= findNextImage());
      if (!cancelled && !document.hidden && nextIndex !== null) {
        window.clearInterval(timer);
        setBackground({ current: nextIndex, previous: background.current });
      }
    }, 9000);
    return () => {
      cancelled = true;
      window.clearTimeout(preload);
      window.clearInterval(timer);
    };
  }, [authenticated, background.current, demoOpen, paused, privacyPage]);

  if (privacyPage) return <PrivacyNotice />;

  if (session?.authenticated) {
    return <Suspense fallback={<p className="access-loading" role="status">Membuka studio…</p>}><App /></Suspense>;
  }

  let statusMessage = '';
  if (unavailable) statusMessage = 'Layanan masuk belum dapat dihubungi. Silakan coba lagi.';
  else if (!session) statusMessage = 'Menyiapkan akses Google…';
  else if (!session.googleConfigured) statusMessage = 'Masuk dengan Google belum tersedia.';
  else if (authError) statusMessage = 'Masuk dengan Google belum berhasil. Silakan coba lagi.';

  return (
    <main className="access-page">
      <header className="access-masthead">
        <img className="access-wordmark" src="/assets/logo-saya-jakarta-white.svg" alt="Saya … Jakarta" />
        <img className="access-anniversary-mark" src="/assets/logo-5abad-white.svg" alt="5 Abad Jakarta" />
      </header>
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
          <h1 id="access-title">{signup ? 'Daftar ke' : 'Masuk ke'} <em>studio</em></h1>
          <p>Buat visual dari foto dan cerita Anda untuk merayakan 5 Abad Jakarta.</p>
          <button
            className="access-google"
            type="button"
            aria-disabled={!unavailable && !session?.googleConfigured}
            aria-describedby="access-status"
            onClick={() => {
              if (unavailable) {
                setUnavailable(false);
                setAttempt(value => value + 1);
              } else if (session?.googleConfigured) {
                window.location.assign('/auth/google');
              }
            }}
          >
            <span>{unavailable ? 'Coba lagi' : signup ? 'Daftar dengan Google' : 'Masuk dengan Google'}</span>
            <ArrowUpRight size={18} aria-hidden="true" />
          </button>
          <p className="access-status" id="access-status" role="status">{statusMessage}</p>
          <button
            type="button"
            className="access-demo-trigger"
            aria-haspopup="dialog"
            onClick={() => {
              demoDialog.current?.showModal();
              setDemoOpen(true);
            }}
          >
            <Play size={18} aria-hidden="true" />
            Lihat cara menggunakan
          </button>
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
          <a className="access-privacy" href="/privasi">Kebijakan Privasi</a>
        </section>
      </div>
      <dialog
        ref={demoDialog}
        className="access-demo-dialog"
        aria-labelledby="access-demo-title"
        data-view={demoId ?? 'chooser'}
        onClose={() => {
          stopDemo();
          setDemoOpen(false);
        }}
      >
        <div className="access-demo-header">
          {demo && (
            <button type="button" className="access-demo-back" onClick={stopDemo}>
              <ChevronLeft size={18} aria-hidden="true" /> Pilih demo lain
            </button>
          )}
          <h2 id="access-demo-title">{demo?.title ?? 'Cara menggunakan Saya Jakarta'}</h2>
          <button type="button" aria-label="Tutup video" onClick={() => demoDialog.current?.close()}>
            <X size={22} aria-hidden="true" />
          </button>
        </div>
        {demoOpen && (demo ? (
          <video
            ref={player}
            key={demoId}
            aria-label={`${demo.title} — ${demo.description}`}
            src={demo.src}
            poster={demo.poster}
            controls
            playsInline
            autoPlay
          >
            <track kind="captions" srcLang="id" label="Bahasa Indonesia" src={demo.captions} />
            <a href={demo.src}>Buka video panduan</a>
          </video>
        ) : (
          <div className="access-demo-choices">
            {demoIds.map(id => {
              const { title, description, icon: Icon } = demos[id];
              return (
                <button type="button" key={id} data-choice={id} onClick={() => {
                  lastChoice.current = id;
                  setDemoId(id);
                }}>
                  <Icon size={25} aria-hidden="true" />
                  <span><strong>{title}</strong><small>{description}</small></span>
                  <Play size={18} aria-hidden="true" />
                </button>
              );
            })}
          </div>
        ))}
      </dialog>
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
