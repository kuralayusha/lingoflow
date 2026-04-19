/** İstemci tarafında .zip indirme bağlantısı (.env ile yapılandırılır). */
export function getExtensionInstallUrl(): string {
  const raw = process.env.NEXT_PUBLIC_EXTENSION_INSTALL_URL?.trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) return raw;
  return raw.replace(/^\/?public\//, "/");
}
