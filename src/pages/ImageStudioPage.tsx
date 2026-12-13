import { useEffect, useState, type ChangeEvent } from 'react';
import { WorkspaceFrame } from '../components/WorkspaceFrame';

type AspectRatio = '1:1' | '16:9' | '9:16' | '4:3' | '3:2';

const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
const ACCEPTED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

export default function ImageStudioPage() {
  const [prompt, setPrompt] = useState('');
  const [ratio, setRatio] = useState<AspectRatio>('1:1');
  const [referenceFile, setReferenceFile] = useState<File | null>(null);
  const [referenceUrl, setReferenceUrl] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!referenceFile) { setReferenceUrl(''); return; }
    const url = URL.createObjectURL(referenceFile);
    setReferenceUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [referenceFile]);

  function selectReference(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.has(file.type)) {
      setNotice('Please choose a JPG, PNG, or WebP image.');
      return;
    }
    if (file.size > MAX_REFERENCE_BYTES) {
      setNotice('Reference images must be 10 MB or smaller.');
      return;
    }
    setNotice('');
    setReferenceFile(file);
  }

  return <WorkspaceFrame title="Image Studio">
    <div className="studio-shell">
      <div className="studio-intro">
        <div>
          <span className="studio-eyebrow">CREATIVE WORKSPACE</span>
          <h1>Bring your ideas to life.</h1>
          <p>Create visual concepts with prompts and reference images.</p>
        </div>
      </div>
      <div className="studio-grid">
        <section className="studio-controls">
          <label className="studio-field-label" htmlFor="studio-prompt">Describe your image</label>
          <textarea id="studio-prompt" className="studio-prompt" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000} placeholder="A cinematic editorial photograph of a quiet tea garden at sunrise, soft emerald tones, natural light..." />
          <div className="studio-prompt-meta">{prompt.length}/4000</div>
          <div className="studio-field-group">
            <span className="studio-field-label">Reference image <span className="studio-optional">OPTIONAL</span></span>
            <label className="studio-upload" htmlFor="studio-reference">
              {referenceUrl ? <img src={referenceUrl} alt="Selected reference preview" /> : <span className="studio-upload-empty"><span className="studio-upload-icon">＋</span><strong>Upload an image</strong><small>JPG, PNG or WebP · up to 10 MB</small></span>}
              <input id="studio-reference" type="file" accept="image/jpeg,image/png,image/webp" onChange={selectReference} />
            </label>
            {referenceFile && <div className="studio-file-row"><span>{referenceFile.name}</span><button type="button" onClick={() => setReferenceFile(null)}>Remove</button></div>}
          </div>
          <div className="studio-field-group">
            <span className="studio-field-label">Aspect ratio</span>
            <div className="studio-ratios">{(['1:1', '16:9', '9:16', '4:3', '3:2'] as AspectRatio[]).map((value) => <button type="button" key={value} className={ratio === value ? 'active' : ''} onClick={() => setRatio(value)}>{value}</button>)}</div>
          </div>
          <div className="studio-provider-note"><strong>Image generation is not connected yet.</strong><span>Your prompt and reference image are ready to configure. A real generation provider still needs to be integrated and tested. Video generation is currently disabled.</span></div>
          <button type="button" className="studio-generate" disabled={!prompt.trim()} onClick={() => setNotice('Image generation is not connected yet. Your prompt is ready; no API request was sent.')}>✦ Generate image <span>Provider setup pending</span></button>
          {notice && <p className="studio-notice" role="status">{notice}</p>}
        </section>
        <section className="studio-preview-panel" aria-label="Image preview">
          <div className="studio-preview-head"><span>CANVAS</span><span>PREVIEW</span></div>
          <div className="studio-preview">
            {referenceUrl ? <img src={referenceUrl} alt="Uploaded reference" /> : <div className="studio-preview-empty"><div className="studio-preview-mark">✳</div><h2>Your canvas is waiting.</h2><p>Your generated image will appear here.</p><span>Write a prompt and add a reference image to prepare your creation.</span></div>}
          </div>
          <div className="studio-preview-footer"><span>Aspect ratio · {ratio}</span><span>{referenceFile ? '1 reference image selected' : 'No reference image'}</span></div>
        </section>
      </div>
      <p className="studio-privacy-note">Reference images are previewed locally in this browser in this phase. They are not uploaded to cloud storage or sent to an AI provider.</p>
    </div>
  </WorkspaceFrame>;
}
