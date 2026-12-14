import { useState, type ChangeEvent } from 'react';
import { ImagePlus, Search, Trash2 } from 'lucide-react';
import logoFiles from './institutionLogos.json';

const variants = { color: 'Warna', white: 'Putih', black: 'Hitam' } as const;
const logoUrl = (file: string) => '/assets/institution-logos/' + file;
const normalize = (value: string) =>
  value.toLocaleLowerCase('id').normalize('NFKD').replace(/[^a-z0-9]/g, '');

const aliases: Record<string, string> = {
  JUP: 'Jakarta Utilitas Propertindo',
  JIP: 'Jakarta Infrastruktur Propertindo',
  JIEP: 'Jakarta Industrial Estate Pulogadung',
  Jakpro: 'Jakarta Propertindo',
  Pertamina_Gas_Negara: 'PGN',
};

const catalog = Object.entries(logoFiles).map(([key, files]) => ({
  name: key.replaceAll('_', ' '),
  files,
  search: normalize(key + ' ' + (aliases[key] ?? '')),
})).sort((a, b) => a.name.localeCompare(b.name, 'id'));

type Props = {
  selectedUrl: string | null;
  busy: boolean;
  error: string | null;
  onSelect: (url: string) => void;
  onUpload: (event: ChangeEvent<HTMLInputElement>) => void;
  onRemove: () => void;
};

export function InstitutionLogoPicker({ selectedUrl, busy, error, onSelect, onUpload, onRemove }: Props) {
  const [query, setQuery] = useState('');
  const [variant, setVariant] = useState<keyof typeof variants>('color');
  const results = catalog.filter(logo => logo.search.includes(normalize(query)));
  const selected = catalog.find(({ files }) => Object.values(files).some(file => logoUrl(file) === selectedUrl));

  return (
    <div className="studio-institution-block mt-5 space-y-3 rounded-xl border border-brand-line p-3" aria-busy={busy}>
      <div className="flex flex-wrap items-center gap-3">
        <div className="studio-logo-lockup" aria-hidden="true">
          <img src="/assets/cobrand-jakarta-crest.svg" alt="" className="h-7 w-7 object-contain" />
          <span className="studio-logo-slot" data-light-logo={selectedUrl?.endsWith('_light.svg') || undefined}>
            {selectedUrl
              ? <img src={selectedUrl} alt="" className="h-full w-full object-contain" />
              : <ImagePlus size={16} />}
          </span>
        </div>
        <div className="min-w-0 flex-1 basis-32">
          <p className="text-sm font-bold text-brand-ink">Logo instansi <span className="text-xs font-normal text-brand-quiet">· Opsional</span></p>
          <p className="mt-0.5 text-xs text-brand-quiet">Tampil di samping lambang Jaya Raya.</p>
        </div>
      </div>

      {selectedUrl && (
        <div className="flex items-center gap-2 rounded-lg border border-brand-line bg-brand-surface p-2">
          <span className="min-w-0 flex-1 text-xs text-brand-ink">{selected?.name ?? 'Logo unggahan'}</span>
          <button type="button" onClick={onRemove} aria-label="Hapus logo instansi" className="grid size-11 shrink-0 place-items-center rounded-lg text-brand-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--action)]">
            <Trash2 aria-hidden="true" size={16} />
          </button>
        </div>
      )}

      <details className="rounded-lg border border-brand-line bg-brand-surface p-2">
        <summary className="studio-logo-search">
          <Search size={16} aria-hidden="true" /> Cari logo instansi
        </summary>
        <div className="space-y-2 p-1">
          <label className="block text-xs text-brand-ink">
            Cari instansi
            <input type="search" value={query} onChange={event => setQuery(event.target.value)}
              placeholder="Contoh: MRT Jakarta atau JUP"
              className="mt-1 block min-h-11 w-full rounded-lg border border-brand-line bg-brand-surface px-2 text-sm" />
          </label>
          <label className="block text-xs text-brand-ink">
            Versi logo
            <select value={variant} onChange={event => setVariant(event.target.value as keyof typeof variants)}
              className="mt-1 block min-h-11 w-full rounded-lg border border-brand-line bg-brand-surface px-2 text-sm">
              {Object.entries(variants).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <p className="text-xs text-brand-quiet" role="status">
            {results.length ? `${results.length} instansi` : 'Instansi tidak ditemukan. Anda bisa mengunggah logo di bawah.'}
          </p>
          <ul className="max-h-64 space-y-1 overflow-y-auto p-1">
            {results.map(({ name, files }) => {
              const url = logoUrl(files[variant]);
              return (
                <li key={name}>
                  <button type="button" disabled={busy} aria-pressed={selectedUrl === url} onClick={() => onSelect(url)}
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-brand-line px-2 py-1 text-left text-xs text-brand-ink hover:border-[var(--action)] aria-pressed:border-[var(--action)] aria-pressed:font-bold disabled:opacity-60">
                    <img src={url} alt="" loading="lazy" className={`h-8 w-16 shrink-0 rounded p-1 object-contain ${variant === 'white' ? 'bg-slate-800' : 'bg-white'}`} />
                    {name}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </details>

      <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-brand-line bg-brand-surface px-3 text-xs font-medium text-brand-ink focus-within:ring-2">
        <ImagePlus aria-hidden="true" size={16} />
        Unggah logo sendiri
        <input type="file" accept="image/png,image/svg+xml,image/jpeg,image/webp" onChange={onUpload} disabled={busy} className="sr-only" />
      </label>
      {error && <p role="alert" className="text-xs text-brand-ink">{error}</p>}
    </div>
  );
}
