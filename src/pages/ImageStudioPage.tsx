import { useEffect, useState, type ChangeEvent } from 'react';
import { WorkspaceFrame } from '../components/WorkspaceFrame';
import { generateLocalImage, type ImageGenerationProgress } from '../lib/imageGeneration';
import { saveGeneratedImage } from '../lib/data';

const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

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
      const blob = await generateLocalImage(prompt.trim(), setProgress);
      setGeneratedBlob(blob);
      setSaved(false);
      const nextUrl = URL.createObjectURL(blob);
      setGeneratedUrl((previous) => { if (previous) URL.revokeObjectURL(previous); return nextUrl; });
      setNotice('Image generated on this device. No paid API was used.');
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
            <button type="button" className="studio-prompt-send" disabled={!prompt.trim() || busy} onClick={() => void generate()} aria-label="Send prompt and generate image">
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
            <p className="studio-helper-copy">Reference upload is preview-only for now; SD-Turbo currently generates from text prompts and does not perform image-to-image editing.</p>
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
