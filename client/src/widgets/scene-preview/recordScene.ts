// Records the scene as a video in the browser: each shot's frame is drawn on a 9:16 canvas for its
// duration and the canvas is recorded with MediaRecorder. No server, no new dependency (ADR-030).
// ponytail: records in real time (a 40 s scene takes 40 s) and a background tab may stretch the
// timing; a server-side ffmpeg render is the upgrade if exact or faster files are needed.

export type VideoShot = { n: number; seconds: number; frameUrl: string | null };

const W = 720;
const H = 1280;

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous'; // keeps the canvas readable by the recorder
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });

/** The best container the browser can record, with the file extension to save it as. */
export function videoFormat(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === 'undefined') return null;
  const options = [
    { mime: 'video/webm;codecs=vp9', ext: 'webm' },
    { mime: 'video/webm', ext: 'webm' },
    { mime: 'video/mp4', ext: 'mp4' },
  ];
  return options.find((o) => MediaRecorder.isTypeSupported(o.mime)) ?? null;
}

export async function recordScene(
  shots: VideoShot[],
  onProgress: (seconds: number) => void,
  // Aborted when the preview closes: recording stops and the promise rejects.
  signal?: AbortSignal,
): Promise<Blob> {
  const format = videoFormat();
  if (!format) throw new Error('This browser cannot record video');
  const images = await Promise.all(shots.map((s) => (s.frameUrl ? loadImage(s.frameUrl) : null)));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  const draw = (i: number) => {
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, W, H);
    const img = images[i];
    if (img) {
      // object-fit: cover
      const scale = Math.max(W / img.width, H / img.height);
      const w = img.width * scale;
      const h = img.height * scale;
      ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
    } else {
      ctx.fillStyle = '#9e9e9e';
      ctx.font = '40px Roboto, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Shot ${shots[i].n}`, W / 2, H / 2 - 24);
      ctx.font = '28px Roboto, Arial, sans-serif';
      ctx.fillText('No frame yet', W / 2, H / 2 + 24);
    }
  };

  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: format.mime });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));

  draw(0);
  recorder.start(1000);
  let elapsed = 0;
  for (const [i, shot] of shots.entries()) {
    const started = performance.now();
    // Redraw while the shot holds: a canvas that never changes may give the recorder no frames.
    while (performance.now() - started < shot.seconds * 1000) {
      if (signal?.aborted) {
        recorder.stop();
        throw signal.reason;
      }
      draw(i);
      onProgress(elapsed + (performance.now() - started) / 1000);
      await new Promise((r) => setTimeout(r, 1000 / 30));
    }
    elapsed += shot.seconds;
  }
  recorder.stop();
  await stopped;
  return new Blob(chunks, { type: format.mime.split(';')[0] });
}
