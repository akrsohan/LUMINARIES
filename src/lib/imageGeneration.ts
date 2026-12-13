export type ImageGenerationProgress = { phase: string; pct?: number; message?: string };

type WorkerClient = {
  detect(): Promise<{ webgpu?: boolean }>;
  load(model: string, options?: Record<string, unknown>, onProgress?: (event: Record<string, unknown>) => void): Promise<{ ok: boolean; message?: string }>;
  generate(params: { prompt: string; seed?: number }, onProgress?: (event: Record<string, unknown>) => void): { promise: Promise<{ ok: boolean; blob?: Blob; message?: string; reason?: string }> };
};

let clientPromise: Promise<WorkerClient> | null = null;
let modelLoaded = false;

async function getClient() {
  if (!clientPromise) {
    clientPromise = import('web-txt2img').then((module) => module.Txt2ImgWorkerClient.createDefault() as WorkerClient).catch((error) => {
      clientPromise = null;
      throw error;
    });
  }
  return clientPromise;
}

function progressFrom(event: Record<string, unknown>, phase: string): ImageGenerationProgress {
  const pct = typeof event.pct === 'number' ? Math.max(0, Math.min(100, event.pct)) : undefined;
  const message = typeof event.message === 'string' ? event.message : phase === 'loading' ? 'Downloading and preparing the local image model…' : 'Generating image on your device…';
  return { phase, pct, message };
}

export async function generateLocalImage(prompt: string, onProgress: (progress: ImageGenerationProgress) => void) {
  const client = await getClient();
  onProgress({ phase: 'checking', pct: 2, message: 'Checking WebGPU support…' });
  const capabilities = await client.detect();
  if (!capabilities.webgpu) {
    throw new Error('This browser or device does not provide WebGPU. Try an up-to-date Chrome or Edge browser with hardware acceleration enabled and a compatible GPU.');
  }

  if (!modelLoaded) {
    const loaded = await client.load('sd-turbo', { backendPreference: ['webgpu'] }, (event) => onProgress(progressFrom(event, 'loading')));
    if (!loaded.ok) throw new Error(loaded.message || 'The SD-Turbo model could not be loaded on this device.');
    modelLoaded = true;
  }

  onProgress({ phase: 'generating', pct: 0, message: 'Generating a 512 × 512 image…' });
  const { promise } = client.generate({ prompt, seed: Math.floor(Math.random() * 2_147_483_647) }, (event) => onProgress(progressFrom(event, 'generating')));
  const result = await promise;
  if (!result.ok || !result.blob) throw new Error(result.message || result.reason || 'The local model could not generate this image.');
  return result.blob;
}
