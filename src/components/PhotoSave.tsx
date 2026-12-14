import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { canvasImageFile, downloadImageFile, type ImageFormat } from '../utils/exportImage';

function isMobilePhotoDevice() {
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    || window.matchMedia('(pointer: coarse) and (hover: none)').matches;
}

function supportsPhotoSharing(file: File) {
  try {
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] }) === true;
  } catch {
    return false;
  }
}

const PhotoSaveContext = createContext<((file: File) => void) | null>(null);

export function useImageExport() {
  const openPhoto = useContext(PhotoSaveContext);
  const mobile = isMobilePhotoDevice();

  function saveFile(file: File) {
    if (mobile && openPhoto && file.type === 'image/png') {
      openPhoto(file);
      return 'photo';
    }
    downloadImageFile(file);
    return 'download';
  }

  async function saveCanvas(canvas: HTMLCanvasElement, basename: string, format: ImageFormat) {
    return saveFile(await canvasImageFile(canvas, basename, format));
  }

  return { saveCanvas, saveFile, pngLabel: mobile ? 'Simpan PNG ke Foto/Galeri' : 'Unduh PNG' };
}

export function PhotoSaveProvider({ children }: { children: ReactNode }) {
  const [photo, setPhoto] = useState<File | null>(null);
  const [sharing, setSharing] = useState<File | null>(null);
  const [shareFailed, setShareFailed] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    if (!photo || !dialog.current || !image.current) return;
    const url = URL.createObjectURL(photo);
    image.current.src = url;
    dialog.current.showModal();
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  async function sharePhoto(file: File) {
    setSharing(file);
    setShareFailed(false);
    try {
      await navigator.share({ files: [file] });
      setPhoto(current => current === file ? null : current);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareFailed(true);
    } finally {
      setSharing(current => current === file ? null : current);
    }
  }

  function openPhoto(file: File) {
    setShareFailed(false);
    setPhoto(file);
    // Slow renders can outlast the original tap. The dialog supplies a fresh gesture.
    if (supportsPhotoSharing(file) && navigator.userActivation?.isActive !== false) {
      void sharePhoto(file);
    }
  }

  return <PhotoSaveContext.Provider value={openPhoto}>
    {children}
    {photo && <dialog ref={dialog} aria-labelledby="photo-save-title" onClose={() => setPhoto(null)}
      className="studio-preview-dialog" style={{ maxWidth: '28rem' }}>
      <div className="studio-preview-dialog-header">
        <h2 id="photo-save-title" className="text-lg font-semibold">Simpan ke Foto/Galeri</h2>
        <form method="dialog"><button className="studio-close-preview px-2" type="submit">Tutup</button></form>
      </div>
      <p className="mb-3 text-sm">Tekan dan tahan gambar, lalu pilih opsi simpan gambar yang tersedia di ponsel Anda.</p>
      <img ref={image} alt="Hasil desain PNG ukuran asli" className="mx-auto max-h-[50dvh] max-w-full rounded-lg object-contain"
        style={{ WebkitTouchCallout: 'default' }} />
      {supportsPhotoSharing(photo) && <div className="mt-4">
        <button type="button" className="studio-primary-action min-h-11 rounded-lg px-4"
          disabled={sharing === photo} onClick={() => void sharePhoto(photo)}>Buka menu simpan</button>
        <p className="mt-2 text-sm text-brand-quiet">Pilih “Simpan Gambar” atau aplikasi foto di menu ponsel Anda jika tersedia.</p>
      </div>}
      {shareFailed && <p role="status" className="mt-2 text-sm">Menu simpan belum bisa dibuka. Tekan dan tahan gambar di atas.</p>}
    </dialog>}
  </PhotoSaveContext.Provider>;
}
