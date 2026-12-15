import { useEffect, useState } from 'react';
import { loadQuickStoryDraft, saveQuickStoryDraft } from '../utils/quickStoryDraft';
import type { PhotoPrivacyConfig } from '../utils/photoPrivacy';

export function PrivacyNotice() {
  const [config, setConfig] = useState<PhotoPrivacyConfig | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void fetch('/privacy/config', { cache: 'no-store', signal: controller.signal })
      .then(response => response.ok ? response.json() : null)
      .then(value => { if (!controller.signal.aborted) setConfig(value); })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  async function clearDraft() {
    if (!window.confirm('Hapus foto dan cerita Buat visual cepat dari browser ini?')) return;
    setBusy(true);
    setMessage('');
    try {
      const record = await loadQuickStoryDraft();
      if (!record.current) {
        setMessage('Tidak ada draf Buat visual cepat di browser ini.');
        return;
      }
      const result = await saveQuickStoryDraft(null, record.revision);
      setMessage(result.status === 'saved'
        ? 'Draf Buat visual cepat telah dihapus dari browser ini.'
        : 'Draf berubah di tab lain. Tutup tab editor lalu coba hapus lagi.');
    } catch {
      setMessage('Draf tidak dapat dihapus. Coba lagi atau hapus data situs melalui pengaturan browser.');
    } finally {
      setBusy(false);
    }
  }

  const mockupProducts = [config?.mugMockupAvailable && 'mug', config?.tumblerMockupAvailable && 'tumbler'].filter(Boolean).join(' dan ');

  return (
    <main lang="id" className="mx-auto my-6 max-w-2xl space-y-6 rounded-xl border border-brand-line bg-brand-surface p-5 text-brand-ink sm:my-12 sm:p-8">
      <a href="/" className="inline-flex min-h-11 items-center underline underline-offset-4">Kembali ke Saya Jakarta</a>
      <div>
        <h1 className="text-3xl font-bold">Kebijakan Privasi</h1>
        <p className="mt-2 text-brand-quiet">Cara Saya Jakarta menangani foto, cerita, dan sesi masuk Anda.</p>
      </div>
      <section aria-labelledby="privacy-local">
        <h2 id="privacy-local" className="text-lg font-bold">Foto di perangkat</h2>
        <p className="mt-2">Memilih atau menjatuhkan foto, memotong latar di perangkat, mengatur posisi, dan mengekspor desain tidak mengirim foto ke layanan AI. Ekspor CSV dan ZIP juga diproses di perangkat. Berkas unduhan berada di bawah kendali Anda.</p>
      </section>
      <section aria-labelledby="privacy-cloud">
        <h2 id="privacy-cloud" className="text-lg font-bold">Fitur AI dan penerima data</h2>
        <p className="mt-2">{mockupProducts && !config?.cloudEnabled && !config?.refinementAvailable && !config?.handPoseAvailable
          ? `Hanya fitur mockup ${mockupProducts} yang dapat mengirim desain berisi foto. Anda akan diminta menyetujui pengiriman setiap kali membuat mockup.`
          : config?.cloudEnabled || config?.refinementAvailable || config?.handPoseAvailable
          ? 'Pengiriman foto ke cloud hanya dilakukan setelah Anda memilih fitur dan mengonfirmasi pengiriman untuk fitur itu.'
          : 'Pengiriman foto ke fitur AI cloud dinonaktifkan sampai pengelola menyelesaikan tinjauan privasi.'}</p>
        {config?.handPoseAvailable && <p className="mt-2">Untuk Salam 5 Jari, Anda dapat menyetujui pengiriman salinan potret yang diperkecil ke Nano Banana 3 dari Google melalui fal.ai. Anda dapat melihat hasilnya sebelum memasangnya pada desain.</p>}
        <p className="mt-2">Jika Anda memilih Perbaiki tepi dan menyetujui pengiriman, fal.ai menerima salinan foto untuk membuat masker transparansi dengan BiRefNet v2. Studio menerapkan masker pada foto asli di perangkat.</p>
        <p className="mt-2">Untuk pencahayaan mockup mug dan tumbler, hanya foto produk kosong yang dikirim ke Nano Banana 2 dari Google melalui fal.ai. Grafis, foto Anda, dan logo diterapkan di perangkat sesuai desain cetak. Edit foto menggunakan fal.ai, pemotongan cloud menggunakan Google Gemini, dan analisis kontras menggunakan {config?.analysisProvider ?? 'penyedia yang dicantumkan pada konfirmasi pengiriman'}. Server aplikasi di Vercel meneruskan salinan yang diperkecil. Layanan dapat memproses data di luar Indonesia. Retensi dapat berbeda menurut penyedia dan pengaturan akun.</p>
        <p className="mt-2">Jika Anda meminta AI membuat foto atau menyarankan kalimat, instruksi atau teks yang relevan dikirim ke penyedia AI yang dikonfigurasi. Hindari memasukkan nama lengkap, alamat, nomor identitas, atau data pribadi lainnya.</p>
        <p className="mt-2">Gunakan hanya foto yang Anda berhak gunakan. Untuk pengiriman foto ke cloud, gunakan foto orang dewasa yang telah menyetujui pengiriman untuk fitur tersebut. Jangan kirim foto anak.</p>
      </section>
      <section aria-labelledby="privacy-retention">
        <h2 id="privacy-retention" className="text-lg font-bold">Sesi dan draf</h2>
        <p className="mt-2">Google memverifikasi identitas saat Anda masuk. Aplikasi menyimpan sesi dalam cookie. Buat visual cepat dapat menyimpan foto dan cerita di browser ini, hingga Anda menghapus draf atau data situs. Menghapus draf tidak menghapus unduhan atau salinan yang sudah dikirim ke pihak lain.</p>
        <button type="button" onClick={() => void clearDraft()} disabled={busy}
          className="mt-3 min-h-11 rounded-lg border border-brand-line px-3 font-medium">
          {busy ? 'Menghapus…' : 'Hapus draf di browser ini'}
        </button>
        <p role="status" className="mt-2 text-sm">{message}</p>
      </section>
      <section aria-labelledby="privacy-rights">
        <h2 id="privacy-rights" className="text-lg font-bold">Pengelola dan hak Anda</h2>
        {config?.controller && config.contact ? (
          <p className="mt-2">Pengendali data: {config.controller}. Untuk akses, koreksi, penghapusan, penarikan persetujuan, atau pelaporan insiden, hubungi <a className="underline" href={`mailto:${config.contact}`}>{config.contact}</a>.</p>
        ) : (
          <p className="mt-2">Identitas dan kontak pengendali data belum dicantumkan. Gunakan foto contoh atau data uji selama tahap ini.</p>
        )}
      </section>
    </main>
  );
}
