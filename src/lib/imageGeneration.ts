export type ImageGenerationProgress = { phase: string; pct?: number; message?: string };

type WorkerClient = {
  detect(): Promise<{ webgpu?: boolean; shaderF16?: boolean; wasm?: boolean }>;
  load(model: string, options?: Record<string, unknown>, onProgress?: (event: Record<string, unknown>) => void): Promise<{ ok: boolean; message?: string }>;
  unload?(): Promise<unknown>;
  generate(params: { prompt: string; seed?: number }, onProgress?: (event: Record<string, unknown>) => void, options?: { busyPolicy?: 'queue' | 'reject'; replaceQueued?: boolean; debounceMs?: number }): { promise: Promise<{ ok: boolean; blob?: Blob; message?: string; reason?: string }> };
};

let clientPromise: Promise<WorkerClient> | null = null;
let modelLoaded = false;

async function getClient() {
  if (!clientPromise) {
    clientPromise = import('web-txt2img')
      .then((module) => module.Txt2ImgWorkerClient.createDefault() as WorkerClient)
      .catch((error) => {
        clientPromise = null;
        modelLoaded = false;
        throw new Error(`Could not start the image-generation worker: ${error instanceof Error ? error.message : String(error)}`);
      });
  }
  return clientPromise;
}

function resetWorker() {
  const current = clientPromise;
  clientPromise = null;
  modelLoaded = false;
  if (current) {
    void current.then((client) => client.unload?.()).catch(() => undefined);
  }
}

function progressFrom(event: Record<string, unknown>, phase: string): ImageGenerationProgress {
  const pct = typeof event.pct === 'number' ? Math.max(0, Math.min(100, event.pct)) : undefined;
  const message = typeof event.message === 'string'
    ? event.message
    : phase === 'loading'
      ? 'Downloading and preparing the local image model…'
      : 'Generating image on your device…';
  return { phase, pct, message };
}

export async function generateLocalImage(prompt: string, onProgress: (progress: ImageGenerationProgress) => void) {
  let stage = 'starting the image worker';
  try {
    const client = await getClient();
    stage = 'checking WebGPU support';
    onProgress({ phase: 'checking', pct: 2, message: 'Checking WebGPU and GPU availability…' });
    const capabilities = await client.detect();
    if (!capabilities.webgpu) {
      throw new Error('WebGPU is unavailable in this browser. Use the latest Chrome or Edge, enable hardware acceleration, update your graphics driver, and check that your GPU supports WebGPU.');
    }

    if (!modelLoaded) {
      stage = 'downloading and loading SD-Turbo';
      const loaded = await client.load('sd-turbo', { backendPreference: ['webgpu'] }, (event) => onProgress(progressFrom(event, 'loading')));
      if (!loaded?.ok) {
        throw new Error(loaded?.message || 'The SD-Turbo model could not load. Check your internet connection, available GPU memory, and browser console for blocked model downloads.');
      }
      modelLoaded = true;
    }

    stage = 'generating the image';
    onProgress({ phase: 'generating', pct: 0, message: 'Generating a 512 × 512 image on your device…' });
    const { promise } = client.generate(
      { prompt, seed: Math.floor(Math.random() * 2_147_483_647) },
      (event) => onProgress(progressFrom(event, 'generating')),
      { busyPolicy: 'reject' },
    );
    const result = await promise;
    if (!result?.ok || !result.blob) {
      throw new Error(result?.message || `Image generation failed (${result?.reason || 'unknown worker error'}).`);
    }
    return result.blob;
  } catch (error) {
    resetWorker();
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Unable to generate image while ${stage}: ${detail}`);
  }
}
