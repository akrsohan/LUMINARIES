import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { DemoNotice, WorkspaceFrame } from '../components/WorkspaceFrame';
import { useAuth } from '../contexts/AuthContext';
import { createLibraryItem, deleteLibraryItem, listLibraryItems, deleteSavedGeneratedImage, listSavedGeneratedImages, type LibraryItem, type SavedGeneratedImage } from '../lib/data';
import { errorMessage } from '../lib/supabase';

const filters = ['All', 'Generated Images', 'Saved Documents & Notes', 'Uploaded Files', 'Saved AI Responses', 'Bookmarks & Saved Items'];
export default function LibraryPage() {
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [generatedImages, setGeneratedImages] = useState<SavedGeneratedImage[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All');
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  useEffect(() => {
    let live = true;
    Promise.all([listLibraryItems(), listSavedGeneratedImages()]).then(([rows, images]) => {
      if (live) { setItems(rows.filter((item) => item.category !== 'Generated Images')); setGeneratedImages(images); }
    }).catch((error: unknown) => { if (live) setNotice(errorMessage(error)); });
    return () => { live = false; };
  }, [user?.id]);
  const visible = useMemo(() => items.filter((item) => (filter === 'All' || item.category === filter) && `${item.title} ${item.content}`.toLowerCase().includes(search.toLowerCase())), [items, filter, search]);
  const visibleImages = generatedImages.filter((item) => (filter === 'All' || filter === 'Generated Images') && `${item.title} ${item.prompt}`.toLowerCase().includes(search.toLowerCase()));
  async function create(event: FormEvent) {
    event.preventDefault(); if (!title.trim() || !content.trim() || busy) return;
    setBusy(true); setNotice('');
    try { const item = await createLibraryItem({ title: title.trim(), category: 'Saved Documents & Notes', content: content.trim() }); setItems((current) => [item, ...current]); setTitle(''); setContent(''); setShowForm(false); }
    catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function remove(id: string) {
    try { await deleteLibraryItem(id); setItems((current) => current.filter((entry) => entry.id !== id)); }
    catch (error) { setNotice(errorMessage(error)); }
  }
  async function removeImage(item: SavedGeneratedImage) {
    try { await deleteSavedGeneratedImage(item); setGeneratedImages((current) => current.filter((image) => image.id !== item.id)); }
    catch (error) { setNotice(errorMessage(error)); }
  }
  return <WorkspaceFrame title="Personal Library" actions={<button className="btn-solid-sm" onClick={() => setShowForm((v) => !v)}>+ New Note</button>}>
    <div className="modal-scroll"><DemoNotice>Library items are private to your account and sync across devices.</DemoNotice>{notice && <div className="auth-banner visible error" role="alert">{notice}</div>}<input className="ws-input" style={{ width: '100%' }} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search saved documents, AI responses, uploaded files, or bookmarks..."/>
      <div className="filter-pills">{filters.map((item) => <button className={`filter-pill ${filter === item ? 'active' : ''}`} key={item} onClick={() => setFilter(item)}>{item === 'Saved Documents & Notes' ? 'Documents & Notes' : item === 'Saved AI Responses' ? 'AI Responses' : item === 'Bookmarks & Saved Items' ? 'Bookmarks' : item}</button>)}</div>
      {showForm && <form className="library-new-form" onSubmit={create}><input className="ws-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title" required maxLength={200}/><textarea className="tool-textarea" value={content} onChange={(e) => setContent(e.target.value)} placeholder="Write your note or paste content..." required maxLength={100000}/><div className="action-row"><button type="button" className="btn-outline-sm" onClick={() => setShowForm(false)}>Cancel</button><button className="btn-solid-sm" disabled={busy}>{busy ? 'Saving…' : 'Save to Library'}</button></div></form>}
      {visibleImages.map((item) => <article className="library-item generated-library-item" key={item.id}><img src={item.image_url} alt={item.title} loading="lazy"/><div><span className="tag-pill">Generated Images</span><h3>{item.title}</h3><p>{item.prompt}</p><div className="action-row"><a href={item.image_url} download="luminaries-image.png">Download</a><button className="msg-act-btn" onClick={() => void removeImage(item)}>Delete</button></div></div></article>)}
      {visible.map((item) => <article className="library-item" key={item.id}><div><span className="tag-pill">{item.category}</span><h3>{item.title}</h3><p>{item.content}</p></div><div className="action-row"><button className="msg-act-btn" onClick={() => navigator.clipboard?.writeText(item.content)}>Copy</button><button className="msg-act-btn" onClick={() => void remove(item.id)}>Delete</button></div></article>)}
      {!visible.length && !visibleImages.length && <div className="empty-state"><h3>No saved items yet</h3><p>Notes and saved outputs will appear here in your account.</p></div>}
    </div>
  </WorkspaceFrame>;
}
