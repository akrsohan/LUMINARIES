import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth, savePreferences } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { DemoNotice, WorkspaceFrame } from '../components/WorkspaceFrame';
import { errorMessage } from '../lib/supabase';

export default function SettingsPage() {
  const { theme, setTheme, error: themeError } = useTheme();
  const { user, preferences } = useAuth();
  const [language, setLanguage] = useState(localStorage.getItem('luminaries-language') || 'en');
  const [toast, setToast] = useState('');
  const navigate = useNavigate();
  useEffect(() => { if (preferences?.locale) setLanguage(preferences.locale); }, [preferences?.locale]);
  function exportData() {
    const payload = { localConversations: safeLocal('luminaries-conversations'), localLibrary: safeLocal('luminaries-library'), localChatIndex: safeLocal('luminaries-chats'), localProfileName: localStorage.getItem('luminaries-profile-name'), localTheme: localStorage.getItem('luminaries-theme'), localLanguage: localStorage.getItem('luminaries-language') };
    const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })); link.download = 'luminaries-legacy-local-data.json'; link.click(); URL.revokeObjectURL(link.href);
  }
  function safeLocal(key: string) { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } }
  function clearLegacyData() { if (!window.confirm('Clear only this browser’s preserved legacy demo conversations and library items? Your Supabase account data will not be affected.')) return; ['luminaries-conversations', 'luminaries-chats', 'luminaries-library'].forEach((key) => localStorage.removeItem(key)); setToast('Legacy browser data cleared'); window.setTimeout(() => setToast(''), 2200); }
  async function changeLanguage(value: string) {
    const previous = language; setLanguage(value); setToast('');
    try { await savePreferences({ locale: value }); localStorage.setItem('luminaries-language', value); }
    catch (error) { setLanguage(previous); setToast(errorMessage(error)); }
  }
  return <WorkspaceFrame title="Account & Workspace Settings"><div className="modal-scroll settings-scroll"><DemoNotice>Your account preferences sync across devices. Existing browser-only demo data stays untouched unless you explicitly clear it.</DemoNotice><div className="right-card"><h3>Active Account</h3><p className="settings-copy">Signed in as {user?.email}</p><div className="action-row"><button className="btn-outline-sm" onClick={() => navigate('/profile')}>Edit Profile</button></div></div>
    <div className="right-card"><h3>Appearance</h3><p className="settings-copy">Choose Light or Dark mode. Saved automatically across visits.</p><div className="theme-cards-row"><button className={`theme-choice ${theme === 'light' ? 'active' : ''}`} onClick={() => setTheme('light')}><strong>Light Mode</strong><span>Soft white &amp; mint surfaces</span></button><button className={`theme-choice ${theme === 'dark' ? 'active' : ''}`} onClick={() => setTheme('dark')}><strong>Dark Mode</strong><span>Deep charcoal &amp; emerald</span></button></div>{themeError && <p className="auth-banner visible error" role="alert">{themeError}</p>}</div>
    <div className="right-card"><label htmlFor="language" style={{ display: 'block', fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Language</label><select id="language" className="ws-input" style={{ width: '100%' }} value={language} onChange={(e) => void changeLanguage(e.target.value)}><option value="en">English (US)</option><option value="bn">Bengali (বাংলা)</option><option value="es">Español</option><option value="fr">Français</option><option value="ar">العربية</option></select><p className="local-note">Language preference is stored with your account; full translation is not implemented in this milestone.</p></div>
    <div className="right-card"><div className="settings-row"><h3>AI Provider Connection</h3><span className="tag-pill">Unavailable</span></div><p className="settings-copy">AI provider configuration is outside this milestone. No provider credentials are requested or stored.</p><button className="btn-outline-sm" disabled title="Available in a later milestone">Provider setup unavailable</button></div>
    <div className="right-card"><h3>Privacy &amp; Data Governance</h3><p className="settings-copy">Your account data is stored securely in your Supabase workspace. Preserved browser-only legacy data can be exported separately; import is not enabled.</p><div className="action-row"><button className="btn-outline-sm" onClick={exportData}>Export Legacy Browser Data (JSON)</button><button className="btn-outline-sm danger-text" onClick={clearLegacyData}>Clear Legacy Browser Data</button></div></div>
    </div>{toast && <div className="toast show" role="status">{toast}</div>}</WorkspaceFrame>;
}
