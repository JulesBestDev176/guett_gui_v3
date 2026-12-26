/** Fréquence attendue par les modèles de parole. */
const RATE = 16000;
const MAX_MS = 20000;
/** Silence qui termine la phrase, une fois que la personne a parlé. */
const SILENCE_MS = 1400;
const LEVEL = 0.018;

export interface Recording {
  /** Fin demandée du doigt. */
  finish(): void;
  cancel(): void;
  /** Son en WAV 16 kHz mono, ou `null` si rien n'a été dit. */
  done: Promise<Blob | null>;
}

/** Enregistre une phrase et s'arrête seul au silence. */
export async function record(): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } });
  const audio = new AudioContext();
  const meter = audio.createAnalyser();
  audio.createMediaStreamSource(stream).connect(meter);
  const samples = new Float32Array(meter.fftSize);
  const recorder = new MediaRecorder(stream);
  const parts: Blob[] = [];
  let spoke = false;
  let kept = true;
  let quietSince = performance.now();
  const started = quietSince;

  const stop = () => {
    if (recorder.state !== 'inactive') recorder.stop();
  };
  const watch = setInterval(() => {
    meter.getFloatTimeDomainData(samples);
    const now = performance.now();
    if (Math.sqrt(samples.reduce((a, x) => a + x * x, 0) / samples.length) > LEVEL) {
      spoke = true;
      quietSince = now;
    }
    if (now - started > MAX_MS || (spoke ? now - quietSince > SILENCE_MS : now - started > 6000)) stop();
  }, 80);

  const done = new Promise<Blob | null>((resolve) => {
    recorder.ondataavailable = (e) => parts.push(e.data);
    recorder.onstop = async () => {
      clearInterval(watch);
      stream.getTracks().forEach((t) => t.stop());
      try {
        resolve(kept && spoke ? await toWav(await audio.decodeAudioData(await new Blob(parts).arrayBuffer())) : null);
      } catch {
        resolve(null);
      } finally {
        void audio.close();
      }
    };
  });
  recorder.start();
  return { finish: stop, cancel: () => { kept = false; stop(); }, done };
}

async function toWav(sound: AudioBuffer): Promise<Blob> {
  const offline = new OfflineAudioContext(1, Math.ceil(sound.duration * RATE), RATE);
  const source = offline.createBufferSource();
  source.buffer = sound;
  source.connect(offline.destination);
  source.start();
  return wav((await offline.startRendering()).getChannelData(0));
}

/** En-tête WAV puis échantillons sur 16 bits. */
export function wav(samples: Float32Array): Blob {
  const bytes = new DataView(new ArrayBuffer(44 + samples.length * 2));
  const text = (at: number, s: string) => [...s].forEach((c, i) => bytes.setUint8(at + i, c.charCodeAt(0)));
  text(0, 'RIFF');
  bytes.setUint32(4, 36 + samples.length * 2, true);
  text(8, 'WAVEfmt ');
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true);
  bytes.setUint16(22, 1, true);
  bytes.setUint32(24, RATE, true);
  bytes.setUint32(28, RATE * 2, true);
  bytes.setUint16(32, 2, true);
  bytes.setUint16(34, 16, true);
  text(36, 'data');
  bytes.setUint32(40, samples.length * 2, true);
  samples.forEach((s, i) => bytes.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return new Blob([bytes.buffer], { type: 'audio/wav' });
}

export async function toBase64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let text = '';
  for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(text);
}
