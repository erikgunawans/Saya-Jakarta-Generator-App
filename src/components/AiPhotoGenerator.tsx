import { confirmPhotoTransfer, PHOTO_NOTICE_VERSION } from '../utils/photoPrivacy';
import { ImagePlus, Loader2 } from 'lucide-react';
import { useId, useLayoutEffect, useReducer, useRef, useState, type ReactNode } from 'react';
import {
  PHOTOGRAPHY_PILLARS,
  PHOTO_ASPECT_RATIOS,
  type PhotoAspectRatio,
  type PhotoLogoCorner,
  type PhotoPillarId,
} from '../utils/photography';

interface PhotoSourceDraft {
  source: 'presets' | 'ai' | 'device';
  pillar: PhotoPillarId;
  prompt: string;
}

const initialDraft: PhotoSourceDraft = {
  source: 'presets',
  pillar: PHOTOGRAPHY_PILLARS[0].id,
  prompt: '',
};

export function usePhotoSourceDraft(source: PhotoSourceDraft['source'] = 'presets') {
  const [value, update] = useReducer(
    (draft: PhotoSourceDraft, changes: Partial<PhotoSourceDraft>) => ({ ...draft, ...changes }),
    { ...initialDraft, source },
  );
  return { value, update };
}

interface AiPhotoGeneratorProps {
  draft?: ReturnType<typeof usePhotoSourceDraft>;
  aspectRatio: PhotoAspectRatio;
  logoCorner: PhotoLogoCorner;
  editSource?: HTMLImageElement | null;
  canEditSource?: boolean;
  cloudEditsEnabled?: boolean;
  onPhoto: (file: File, signal: AbortSignal) => void | Promise<void>;
}

export function photoAspectRatio(width: number, height: number): PhotoAspectRatio {
  // Relative error gives portrait and landscape formats symmetric treatment.
  const ratio = Math.log(width / height);
  let closest: PhotoAspectRatio = '1:1';
  let bestDistance = Infinity;
  for (const candidate of PHOTO_ASPECT_RATIOS) {
    const [w, h] = candidate.split(':').map(Number);
    const distance = Math.abs(ratio - Math.log(w / h));
    if (distance < bestDistance) {
      bestDistance = distance;
      closest = candidate;
    }
  }
  return closest;
}

async function generatedPhotoFile(dataUrl: unknown, pillar: PhotoPillarId): Promise<File> {
  const match = typeof dataUrl === 'string' &&
    /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl);
  if (!match) throw new Error('Layanan tidak mengirimkan foto yang dapat dibuka.');

  let binary: string;
  try {
    binary = atob(match[2]);
  } catch {
    throw new Error('Foto tidak dapat dibuka. Coba buat foto lagi.');
  }
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const extension = match[1] === 'jpeg' ? 'jpg' : match[1];
  const file = new File([bytes], `foto-${pillar}.${extension}`, { type: `image/${match[1]}` });
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
  } catch {
    throw new Error('Foto tidak dapat dibuka. Coba buat foto lagi.');
  } finally {
    URL.revokeObjectURL(url);
  }
  return file;
}

function encodeEditSource(image: HTMLImageElement) {
  const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Foto tidak dapat disiapkan untuk diedit.');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.84);
}

export function AiPhotoGenerator({ aspectRatio, logoCorner, onPhoto, draft, editSource, canEditSource, cloudEditsEnabled = false }: AiPhotoGeneratorProps) {
  const id = useId();
  const localDraft = usePhotoSourceDraft();
  const { value: { pillar, prompt }, update } = draft ?? localDraft;
  const [pending, setPending] = useState(false);
  const [mode, setMode] = useState<'create' | 'edit'>('create');
  const [editPrompt, setEditPrompt] = useState('');
  const editing = mode === 'edit' && Boolean(editSource);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  const selectedPillar = PHOTOGRAPHY_PILLARS.find((item) => item.id === pillar)!;

  useLayoutEffect(() => {
    return () => request.current?.abort();
  }, []);

  function resetRequest() {
    request.current?.abort();
    request.current = null;
    setPending(false);
    setNotice('');
    setError('');
  }

  async function generate() {
    if (request.current || (editing && (!cloudEditsEnabled || !editSource || !canEditSource || !editPrompt.trim()))) return;
    if (editing && !confirmPhotoTransfer('Edit foto', 'fal.ai')) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setNotice('');
    setError('');
    try {
      const response = await fetch('/api/generate-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pillar,
          prompt: (editing ? editPrompt : prompt).trim(),
          aspectRatio,
          logoCorner,
          ...(editing && editSource ? { editImage: encodeEditSource(editSource), photoConsent: PHOTO_NOTICE_VERSION } : {}),
        }),
        signal: controller.signal,
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) {
        throw new Error(typeof result?.error === 'string' ? result.error : 'Gagal membuat foto. Coba lagi.');
      }
      const file = await generatedPhotoFile(result?.imageDataUrl, pillar);
      if (controller.signal.aborted) return;
      await onPhoto(file, controller.signal);
      if (!controller.signal.aborted) {
        setNotice(editing ? 'Hasil edit siap digunakan.' : 'Foto siap digunakan.');
        if (editing) setEditPrompt('');
      }
    } catch (cause) {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : 'Gagal membuat foto. Coba lagi.');
      }
    } finally {
      if (request.current === controller && !controller.signal.aborted) {
        request.current = null;
        setPending(false);
      }
    }
  }

  return (
    <div className="space-y-3 text-brand-ink">
      {editSource && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="Mode foto AI">
          {(['create', 'edit'] as const).map(value => (
            <button key={value} type="button" aria-pressed={mode === value} disabled={pending || (value === 'edit' && !cloudEditsEnabled)}
              className="studio-option min-h-11 px-3 text-xs font-semibold"
              onClick={() => { resetRequest(); setMode(value); }}>
              {value === 'create' ? 'Buat foto baru' : 'Edit foto saat ini'}
            </button>
          ))}
        </div>
      )}
      {editSource && !cloudEditsEnabled && <p className="text-xs text-brand-quiet">Edit foto di cloud belum diaktifkan. Anda tetap bisa menyesuaikan foto di perangkat.</p>}
      {!editing && <fieldset>
        <legend className="mb-2 text-xs font-medium">Pilar fotografi</legend>
        <div className="flex flex-wrap gap-1.5">
          {PHOTOGRAPHY_PILLARS.map((item) => (
            <label key={item.id} className="cursor-pointer">
              <input
                type="radio"
                name={`${id}-pillar`}
                value={item.id}
                checked={pillar === item.id}
                onChange={() => {
                  resetRequest();
                  update({ pillar: item.id });
                }}
                className="peer sr-only"
              />
              <span className="block rounded-md border border-brand-line px-2.5 py-1.5 text-xs peer-checked:bg-brand-inverse peer-checked:text-brand-inverse peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#139BFA]">
                {item.label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>}
      {editing && (
        <div className="flex items-center gap-2 rounded-md border border-brand-line p-2">
          <img src={editSource?.src} alt="Foto yang akan diedit" className="size-12 shrink-0 rounded object-cover" />
          <p className="text-xs text-brand-quiet">
            Foto saat ini dikirim ke fal.ai saat Anda menekan Terapkan edit.
            {!canEditSource && ' Konfirmasi hak guna foto terlebih dahulu.'}
          </p>
        </div>
      )}
      <div>
        <label htmlFor={`${id}-prompt`} className="block text-xs font-medium">
          {editing ? 'Perubahan yang diinginkan' : 'Detail foto (opsional)'}
        </label>
        <p className="mt-1 text-xs text-brand-quiet">Jangan masukkan nama lengkap, alamat, atau data pribadi dalam instruksi AI.</p>
        <textarea
          id={`${id}-prompt`}
          value={editing ? editPrompt : prompt}
          disabled={pending}
          onChange={(event) => {
            resetRequest();
            if (editing) setEditPrompt(event.target.value);
            else update({ prompt: event.target.value });
          }}
          maxLength={600}
          rows={2}
          placeholder={editing ? 'Contoh: hangatkan pencahayaan dan pertahankan subjek utama.' : selectedPillar.description}
          className="mt-1.5 block w-full resize-y rounded-md border border-brand-line bg-brand-surface px-3 py-2 text-xs font-normal text-brand-ink"
        />
      </div>
      <button
        type="button"
        onClick={generate}
        disabled={pending || (editing && (!canEditSource || !editPrompt.trim()))}
        className="inline-flex items-center gap-2 rounded-md bg-brand-inverse px-3 py-2 text-xs font-medium text-brand-inverse"
      >
        {pending ? <Loader2 aria-hidden className="size-4 animate-spin" /> : <ImagePlus aria-hidden className="size-4" />}
        {pending ? (editing ? 'Mengedit foto…' : 'Membuat foto…') : (editing ? 'Terapkan edit' : 'Buat foto')}
      </button>
      <div role="status" className={pending || notice ? 'text-xs' : 'sr-only'}>
        {pending ? (editing ? 'Foto sedang diedit.' : 'Foto sedang dibuat.') : notice}
      </div>
      {error && <p role="alert" className="border-l-2 border-[#FC482E] pl-2 text-xs">{error}</p>}
    </div>
  );
}

const photoSources = [
  { id: 'device', label: 'Unggah foto' },
  { id: 'presets', label: 'Galeri prasetel' },
  { id: 'ai', label: 'Generator foto AI' },
] as const;

export function PhotoSourceTabs({ children, deviceUpload, ...generator }: AiPhotoGeneratorProps & { children: ReactNode; deviceUpload?: ReactNode }) {
  const id = useId();
  const localDraft = usePhotoSourceDraft(deviceUpload ? 'device' : 'presets');
  const { value, update } = generator.draft ?? localDraft;
  const sources = deviceUpload ? photoSources : photoSources.filter(tab => tab.id !== 'device');
  const source = value.source === 'device' && !deviceUpload ? 'presets' : value.source;
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  return (
    <div>
      <div role="tablist" aria-label="Sumber foto" className="mb-3 flex flex-wrap gap-1 border-b border-brand-line">
        {sources.map((tab, index) => (
          <button
            key={tab.id}
            id={`${id}-${tab.id}-tab`}
            type="button"
            role="tab"
            aria-selected={source === tab.id}
            aria-controls={`${id}-${tab.id}-panel`}
            tabIndex={source === tab.id ? 0 : -1}
            ref={(button) => { tabs.current[index] = button; }}
            onClick={() => update({ source: tab.id })}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const next = event.key === 'Home' ? 0 : event.key === 'End' ? sources.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + sources.length) % sources.length;
              update({ source: sources[next].id });
              tabs.current[next]?.focus();
            }}
            className="studio-source-tab"
          >
            {tab.label}
          </button>
        ))}
      </div>
      {sources.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${id}-${tab.id}-panel`}
          aria-labelledby={`${id}-${tab.id}-tab`}
          hidden={source !== tab.id}
        >
          {source === tab.id && (tab.id === 'presets'
            ? children
            : tab.id === 'device' ? deviceUpload
            : <AiPhotoGenerator key={`${generator.aspectRatio}-${generator.logoCorner}`} {...generator} />)}
        </div>
      ))}
    </div>
  );
}
