import { useEffect, useState, type ChangeEvent } from 'react';
import { WorkspaceFrame } from '../components/WorkspaceFrame';
import { generateLocalImage, type ImageGenerationProgress } from '../lib/imageGeneration';
import { saveGeneratedImage } from '../lib/data';

const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);


const COLOR_HUES: Record<string, number> = {
  red: 0, orange: 30, yellow: 55, green: 120, cyan: 180, blue: 220, purple: 275, pink: 330,
};
function colorPairFromPrompt(value: string): [string, string] | null {
  const prompt = value.toLowerCase();
  const names = Object.keys(COLOR_HUES);
  for (const from of names) for (const to of names) {
    if (from === to) continue;
    const hasFrom = new RegExp(`\\b${from}\\b`).test(prompt);
    const hasTo = new RegExp(`\\b${to}\\b`).test(prompt);
    if (hasFrom && hasTo && (prompt.includes(' to ') || prompt.includes('into') || prompt.includes('change') || prompt.includes('make') || prompt.includes('colour') || prompt.includes('color') || prompt.includes('kore') || prompt.includes('deu'))) return [from, to];
  }
  return null;
}
function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  let h = 0;
  if (delta) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  if (h < 0) h += 360;
  return [h, max === 0 ? 0 : delta / max, max];
}
function hueDistance(a: number, b: number) { const d = Math.abs(a - b) % 360; return Math.min(d, 360 - d); }
async function replaceImageColor(file: File, from: string, to: string): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width; canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Your browser could not open the image editor.');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = frame.data;
  const sourceHue = COLOR_HUES[from], targetHue = COLOR_HUES[to];
  let changed = 0;
  for (let i = 0; i < data.length; i += 4) {
    const [h, s, v] = rgbToHsv(data[i], data[i + 1], data[i + 2]);
    if (s < 0.2 || v < 0.12 || hueDistance(h, sourceHue) > 34) continue;
    const blend = Math.max(0, Math.min(1, (s - 0.2) / 0.35));
    const newHue = (h + (targetHue - sourceHue) + 360) % 360;
    const c = v * s, x = c * (1 - Math.abs((newHue / 60) % 2 - 1)), m = v - c;
    let rr = 0, gg = 0, bb = 0;
    if (newHue < 60) [rr, gg, bb] = [c, x, 0];
    else if (newHue < 120) [rr, gg, bb] = [x, c, 0];
    else if (newHue < 180) [rr, gg, bb] = [0, c, x];
    else if (newHue < 240) [rr, gg, bb] = [0, x, c];
    else if (newHue < 300) [rr, gg, bb] = [x, 0, c];
    else [rr, gg, bb] = [c, 0, x];
    data[i] = Math.round(data[i] * (1 - blend) + (rr + m) * 255 * blend);
    data[i + 1] = Math.round(data[i + 1] * (1 - blend) + (gg + m) * 255 * blend);
    data[i + 2] = Math.round(data[i + 2] * (1 - blend) + (bb + m) * 255 * blend);
    changed++;
  }
  if (!changed) throw new Error(`No clearly blue ${from} pixels were found. Try a clearer image or a more saturated source colour.`);
  ctx.putImageData(frame, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not export the edited image.')), 'image/png'));
}

export default function ImageStudioPage() {
  const [prompt, setPrompt] = useState('');
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referenceUrl, setReferenceUrl] = useState('');
  const [generatedUrl, setGeneratedUrl] = useState('');
  const [notice, setNotice] = useState('');
  const [progress, setProgress] = useState<ImageGenerationProgress | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [generatedBlob, setGeneratedBlob] = useState<Blob | null>(null);

  useEffect(() => {
    if (!referenceFile) { setReferenceUrl(''); return; }
    const url = URL.createObjectURL(referenceFile);
    setReferenceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [referenceFile]);

  useEffect(() => () => { if (generatedUrl) URL.revokeObjectURL(generatedUrl); }, [generatedUrl]);

  function selectReference(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) { setNotice('Please choose a JPG, PNG, or WebP image.'); return; }
    if (file.size > MAX_REFERENCE_BYTES) { setNotice('Reference images must be 10 MB or smaller.'); return; }
    setNotice('');
    setReferenceFile(file);
  }

  async function generate() {
    if (!prompt.trim() || busy) return;
    setBusy(true);
    setNotice('');
    setProgress({ phase: 'checking', pct: 0, message: 'Checking browser GPU support…' });
    try {
      let blob: Blob;
      if (referenceFile) {
        const pair = colorPairFromPrompt(prompt);
        if (!pair) throw new Error('With an uploaded image, try a simple instruction such as “change blue to red”. Other AI image edits are not connected yet.');
        setProgress({ phase: 'editing', pct: 20, message: `Replacing ${pair[0]} with ${pair[1]} in your image…` });
        blob = await replaceImageColor(referenceFile, pair[0], pair[1]);
        setNotice(`Changed ${pair[0]} to ${pair[1]} locally. Other image areas were preserved. This is colour replacement, not generative AI editing.`);
      } else {
        blob = await generateLocalImage(prompt.trim(), setProgress);
        setNotice('Image generated on this device. No paid API was used.');
      }
      setGeneratedBlob(blob);
      setSaved(false);
      const nextUrl = URL.createObjectURL(blob);
      setGeneratedUrl((previous) => { if (previous) URL.revokeObjectURL(previous); return nextUrl; });
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Image generation failed. Please try again.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  async function saveToLibrary() {
    if (!generatedBlob || saving || saved) return;
    setSaving(true);
    setNotice('');
    try { await saveGeneratedImage(generatedBlob, prompt.trim()); setSaved(true); setNotice('Image saved privately to your Library.'); }
    catch (error) { setNotice(error instanceof Error ? error.message : 'Unable to save image to Library.'); }
    finally { setSaving(false); }
  }

  function download() {
    if (!generatedUrl) return;
    const anchor = document.createElement('a');
    anchor.href = generatedUrl;
    anchor.download = 'luminaries-image.png';
    anchor.click();
  }

  return <WorkspaceFrame title="Image Studio" className="image-studio-workspace">
    <div className="studio-shell">
      <div className="studio-intro">
        <div>
          <span className="studio-eyebrow">PRIVATE, ON-DEVICE GENERATION</span>
          <h1>Bring your ideas to life.</h1>
          <p>Generate a 512 × 512 image locally in a compatible desktop browser.</p>
        </div>
      </div>
      <div className="studio-grid">
        <section className="studio-controls">
          <label className="studio-field-label" htmlFor="studio-prompt">Describe your image</label>
          <textarea id="studio-prompt" className="studio-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000} placeholder="A cinematic editorial photograph of a quiet tea garden at sunrise, soft emerald tones, natural light..." />
          <div className="studio-prompt-meta">{prompt.length}/4000</div>
          <div className="studio-prompt-actions">
            <span className="studio-prompt-hint">Describe your idea, then send it to the image generator.</span>
            <button type="button" className="studio-prompt-send" disabled={!prompt.trim() || busy} onClick={() => void generate()} aria-label="Send prompt and edit or generate image">
              <span>{busy ? "Generating…" : "Send"}</span><span aria-hidden="true">➤</span>
            </button>
          </div>
          <div className="studio-field-group">
            <span className="studio-field-label">Reference image <span className="studio-optional">OPTIONAL</span></span>
            <label className="studio-upload" htmlFor="studio-reference">
              {referenceUrl ? <img src={referenceUrl} alt="Selected reference preview" /> : <span className="studio-upload-empty"><span className="studio-upload-icon">＋</span><strong>Upload an image</strong><small>JPG, PNG or WebP · up to 10 MB</small></span>}
              <input id="studio-reference" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectReference} />
            </label>
            {referenceFile && <div className="studio-file-row"><span>{referenceFile.name}</span><button type="button" onClick={() => setReferenceFile(null)}>Remove</button></div>}
            <p className="studio-helper-copy">Upload an image and use a simple colour instruction such as “change blue to red”. Other AI image edits are not connected yet.</p>
          </div>
          <div className="studio-provider-note">
            <strong>Free local model · first load is large</strong>
            <span>SD-Turbo model files download once and are cached by your browser. Generation uses your device GPU; no API key or monthly API budget is required. A compatible WebGPU browser and capable GPU are required.</span>
          </div>
          {busy && <div className="studio-progress"><div className="studio-progress-track"><span style={{ width: `${progress?.pct ?? 0}%` }} /></div><p>{progress?.message || 'Working on your image…'}</p></div>}
          {notice && <p className="studio-notice" role="status">{notice}</p>}
          {generatedUrl && <div className="studio-result-actions"><button type="button" className="btn-outline-sm studio-download" onClick={download}>Download PNG</button><button type="button" className="btn-solid-sm studio-save" disabled={saving || saved} onClick={() => void saveToLibrary()}>{saved ? 'Saved to Library' : saving ? 'Saving…' : 'Save to Library'}</button></div>}
        </section>
        <section className="studio-preview-panel" aria-label="Image preview">
          <div className="studio-preview-head"><span>CANVAS</span><span>{generatedUrl ? 'GENERATED IMAGE' : 'PREVIEW'}</span></div>
          <div className="studio-preview">
            {generatedUrl ? <img src={generatedUrl} alt="AI-generated image" /> : referenceUrl ? <img src={referenceUrl} alt="Uploaded reference" /> : <div className="studio-preview-empty"><div className="studio-preview-mark">✳</div><h2>Your canvas is waiting.</h2><p>Your generated image will appear here.</p><span>Enter a prompt and generate locally on your device.</span></div>}
          </div>
          <div className="studio-preview-footer"><span>Output · 512 × 512 PNG</span><span>{generatedUrl ? 'Ready to download' : referenceFile ? 'Reference preview only' : 'No image yet'}</span></div>
        </section>
      </div>
      <p className="studio-privacy-note">Prompts and generated images are processed in your browser. Model files are downloaded from public model hosting and cached locally. Generated images remain local unless you choose Save to Library. Saved images are private to your account.</p>
    </div>
  </WorkspaceFrame>;
}
