interface LowerCircleOptionProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function LowerCircleOption({ checked, onChange }: LowerCircleOptionProps) {
  return (
    <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-brand-line px-3 py-2 text-sm text-brand-ink">
      <input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 shrink-0 accent-brand-ink" />
      <span>
        <span className="block font-semibold">Tampilkan bagian bawah di luar lingkaran</span>
        <span className="block text-brand-quiet">Siku dan lengan bisa melewati tepi bawah lingkaran.</span>
      </span>
    </label>
  );
}
