// 16-bit PCM WAV, so the soundtrack can play through a plain <audio> element.
// An <audio> element (unlike Web Audio) still plays on iPhones with the
// silent switch on, and once a tap has started it, it can be restarted from
// code later. That is what lets the page music follow the story cards.

function header(v: DataView, channels: number, sampleRate: number, dataBytes: number) {
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, channels, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * channels * 2, true);
  v.setUint16(32, channels * 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, dataBytes, true);
}

export function wavBlob(buf: AudioBuffer): Blob {
  const ch = buf.numberOfChannels;
  const n = buf.length;
  const out = new ArrayBuffer(44 + n * ch * 2);
  const v = new DataView(out);
  header(v, ch, buf.sampleRate, n * ch * 2);
  const data = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      v.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([out], { type: "audio/wav" });
}

/** A tenth of a second of silence: played inside a tap to unlock the element. */
export function silentWav(): Blob {
  const sampleRate = 8000;
  const n = 800;
  const out = new ArrayBuffer(44 + n * 2);
  header(new DataView(out), 1, sampleRate, n * 2);
  return new Blob([out], { type: "audio/wav" });
}
