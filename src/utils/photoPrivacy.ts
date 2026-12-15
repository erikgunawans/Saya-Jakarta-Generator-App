export const PHOTO_NOTICE_VERSION = 'photo-cloud-v1';

export interface PhotoPrivacyConfig {
  cloudEnabled: boolean;
  handPoseAvailable?: boolean;
  refinementAvailable?: boolean;
  mugMockupAvailable?: boolean;
  tumblerMockupAvailable?: boolean;
  controller: string;
  contact: string;
  cutoutProvider: string;
  analysisProvider: string;
}

export function confirmPhotoTransfer(action: string, recipient: string) {
  return window.confirm(
    `${action} akan mengirim salinan foto ke ${recipient} melalui server Saya Jakarta. Penyedia dapat memproses foto di luar Indonesia. Lihat Kebijakan Privasi untuk informasi retensi dan hak Anda.\n\nLanjutkan hanya jika Anda berhak menggunakan foto ini, semua orang yang dapat dikenali adalah orang dewasa, dan mereka menyetujui pengiriman untuk tujuan ini.`,
  );
}
