/** Gemini TTS returns raw PCM (s16le). Wrap as WAV for browser `<audio>`. */

export function pcmToWavBuffer(
  pcm: Buffer,
  options?: { channels?: number; sampleRate?: number; sampleWidth?: number },
): Buffer {
  const channels = options?.channels ?? 1;
  const sampleRate = options?.sampleRate ?? 24_000;
  const sampleWidth = options?.sampleWidth ?? 2;
  const blockAlign = channels * sampleWidth;
  const byteRate = sampleRate * blockAlign;
  const dataSize = pcm.length;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(channels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(sampleWidth * 8, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  pcm.copy(buffer, 44);

  return buffer;
}

/** Parse `audio/L16;codec=pcm;rate=24000` (or similar) → sample rate. */
export function sampleRateFromAudioMime(mime: string | undefined): number {
  if (!mime) return 24_000;
  const m = /rate\s*=\s*(\d+)/i.exec(mime);
  if (!m) return 24_000;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 ? n : 24_000;
}
