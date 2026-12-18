// Records the scene as a video in the browser: each shot's frame is drawn on a 9:16 canvas for its
// duration and the canvas is recorded with MediaRecorder. No server, no new dependency (ADR-030).
// ponytail: records in real time (a 40 s scene takes 40 s) and a background tab may stretch the
// timing; a server-side ffmpeg render is the upgrade if exact or faster files are needed.

export type VideoShot = { n: number; seconds: number; frameUrl: string | null };

const WIDTH = 720;
const HEIGHT = 1280;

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

  return options.find((option) => MediaRecorder.isTypeSupported(option.mime)) ?? null;
}

export async function recordScene(
  shots: VideoShot[],
  onProgress: (seconds: number) => void,
  // Aborted when the preview closes: recording stops and the promise rejects.
  signal?: AbortSignal,
): Promise<Blob> {
  const format = videoFormat();

  if (!format) throw new Error('This browser cannot record video');

  const images = await Promise.all(
    shots.map((shot) => (shot.frameUrl ? loadImage(shot.frameUrl) : null)),
  );

  const canvas = document.createElement('canvas');

  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d')!;

  const draw = (shotIndex: number) => {
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const img = images[shotIndex];

    if (!img) {
      ctx.fillStyle = '#9e9e9e';
      ctx.font = '40px Roboto, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`Shot ${shots[shotIndex].n}`, WIDTH / 2, HEIGHT / 2 - 24);
      ctx.font = '28px Roboto, Arial, sans-serif';
      ctx.fillText('No frame yet', WIDTH / 2, HEIGHT / 2 + 24);

      return;
    }

    // object-fit: cover
    const scale = Math.max(WIDTH / img.width, HEIGHT / img.height);
    const drawWidth = img.width * scale;
    const drawHeight = img.height * scale;

    ctx.drawImage(img, (WIDTH - drawWidth) / 2, (HEIGHT - drawHeight) / 2, drawWidth, drawHeight);
  };

  const recorder = new MediaRecorder(canvas.captureStream(30), { mimeType: format.mime });
  const chunks: Blob[] = [];

  recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
  const stopped = new Promise<void>((resolve) => (recorder.onstop = () => resolve()));

  draw(0);
  recorder.start(1000);
  let elapsed = 0;

  for (const [index, shot] of shots.entries()) {
    const started = performance.now();

    // Redraw while the shot holds: a canvas that never changes may give the recorder no frames.
    while (performance.now() - started < shot.seconds * 1000) {
      if (signal?.aborted) {
        recorder.stop();
        throw signal.reason;
      }

      draw(index);
      onProgress(elapsed + (performance.now() - started) / 1000);
      await new Promise((resolve) => setTimeout(resolve, 1000 / 30));
    }

    elapsed += shot.seconds;
  }

  recorder.stop();
  await stopped;

  return new Blob(chunks, { type: format.mime.split(';')[0] });
}
