import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { DemoNotice, WorkspaceFrame } from '../components/WorkspaceFrame';
import { useAuth } from '../contexts/AuthContext';
import { clearAvatar, getAvatarUrl, uploadAvatar } from '../lib/data';
import { errorMessage, requireSupabase } from '../lib/supabase';

export default function ProfilePage() {
  const { user, profile, refreshAccount } = useAuth();
  const [name, setName] = useState(profile?.display_name || user?.user_metadata?.display_name || '');
  const [avatarPath, setAvatarPath] = useState<string | null>(profile?.avatar_path || null);
  const [avatar, setAvatar] = useState('');
  const [saved, setSaved] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { setName(profile?.display_name || user?.user_metadata?.display_name || ''); setAvatarPath(profile?.avatar_path || null); }, [profile, user]);
  useEffect(() => { let live = true; getAvatarUrl(avatarPath).then((url) => { if (live) setAvatar(url); }).catch((error: unknown) => { if (live && avatarPath) setNotice(errorMessage(error)); }); return () => { live = false; }; }, [avatarPath]);
  async function image(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return;
    setNotice(''); setBusy(true);
    try { const path = await uploadAvatar(file); setAvatarPath(path); await refreshAccount(); }
    catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); event.target.value = ''; }
  }
  async function removeAvatar() {
    setBusy(true); setNotice('');
    try { await clearAvatar(avatarPath); setAvatarPath(null); setAvatar(''); await refreshAccount(); }
    catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }
  async function submit(event: FormEvent) {
    event.preventDefault(); const cleanName = name.trim();
    if (!cleanName || cleanName.length > 100) { setNotice('Enter a display name up to 100 characters.'); return; }
    setBusy(true); setNotice('');
    try {
      const { error } = await requireSupabase().from('profiles').update({ display_name: cleanName }).eq('id', user!.id);
      if (error) throw error;
      await refreshAccount(); setSaved(true); window.setTimeout(() => setSaved(false), 2200);
    } catch (error) { setNotice(errorMessage(error)); }
    finally { setBusy(false); }
  }
  return <WorkspaceFrame title="Edit Profile"><form className="modal-scroll profile-form" onSubmit={submit}><DemoNotice>Your profile is saved to your account and syncs across devices.</DemoNotice>{notice && <div className="auth-banner visible error" role="alert">{notice}</div>}<div className="avatar-preview-row"><div className="avatar-lg">{avatar ? <img src={avatar} alt="Profile"/> : name.slice(0, 1).toUpperCase()}</div><div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}><label htmlFor="avatar" className="btn-outline-sm">Upload Profile Picture</label><input id="avatar" type="file" accept="image/jpeg,image/png,image/webp,image/gif" className="hidden" onChange={image}/><button className="view-all-link" type="button" style={{ textAlign: 'left', fontSize: 12 }} onClick={() => void removeAvatar()} disabled={busy}>Use Initials Instead</button></div></div><label className="form-label">Display Name<input className="ws-input" style={{ width: '100%' }} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required/></label><label className="form-label">Account Plan Label<select className="ws-input" style={{ width: '100%' }} value="Free" disabled><option>Free</option></select></label><p className="local-note">Plan label is informational and does not change account access.</p><div className="action-row"><button className="btn-solid-sm" disabled={busy}>{busy ? 'Saving…' : 'Save Profile'}</button>{saved && <span className="local-note">Saved to your account</span>}</div></form></WorkspaceFrame>;
}
