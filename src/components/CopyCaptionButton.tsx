import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import { ensureOfficialHashtags } from '../utils/campaignHashtags';

function copyWithSelection(text: string): boolean {
  const previousFocus = document.activeElement;
  const selection = window.getSelection();
  const ranges = selection
    ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index).cloneRange())
    : [];
  const field = document.createElement('textarea');
  field.value = text;
  field.readOnly = true;
  field.style.cssText = 'position:fixed;inset:0 auto auto -9999px';
  document.body.append(field);
  try {
    field.focus({ preventScroll: true });
    field.select();
    return document.execCommand('copy');
  } finally {
    field.remove();
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    if (selection) {
      selection.removeAllRanges();
      for (const range of ranges) selection.addRange(range);
    }
  }
}

export function CopyCaptionButton({ caption }: { caption: string }) {
  const [feedback, setFeedback] = useState<{ caption: string; copied: boolean } | null>(null);
  const result = feedback?.caption === caption ? feedback : null;

  async function copy() {
    const text = ensureOfficialHashtags(caption);
    try {
      if (!navigator.clipboard?.writeText) throw new Error();
      await navigator.clipboard.writeText(text);
      setFeedback({ caption, copied: true });
    } catch {
      let copied = false;
      try {
        copied = copyWithSelection(text);
      } catch {
        // Both clipboard APIs can be unavailable in an embedded browser.
      }
      setFeedback({ caption, copied });
    }
  }

  return (
    <span className="inline-flex min-w-0 max-w-full flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={copy}
        disabled={!caption.trim()}
        className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border border-brand-line bg-brand-surface px-2.5 py-1.5 text-xs font-medium text-brand-ink hover:border-[#139BFA] disabled:opacity-40"
      >
        {result?.copied ? <Check aria-hidden className="size-3.5" /> : <Copy aria-hidden className="size-3.5" />}
        <span className="min-w-0 wrap-anywhere">Salin keterangan dan tagar</span>
      </button>
      <span role="status" className="text-xs text-brand-ink">
        {result && (result.copied ? 'Tersalin.' : 'Gagal menyalin. Periksa izin papan klip.')}
      </span>
    </span>
  );
}
