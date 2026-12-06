import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { BrandMark, Icon } from './Icons';
import { useTheme } from '../contexts/ThemeContext';
import { useAuth } from '../contexts/AuthContext';
import { listConversations, type Conversation } from '../lib/data';
import { errorMessage, requireSupabase } from '../lib/supabase';

const navGroups = [
  [
    { label: 'Explore', to: '/explore', icon: 'explore' as const },
    { label: 'Writing', to: '/writing', icon: 'write' as const },
    { label: 'Research', to: '/research', icon: 'search' as const },
    { label: 'Coding', to: '/tools/code-debugger', icon: 'code' as const },
    { label: 'Study', to: '/tools/quiz-flashcards', icon: 'study' as const },
    { label: 'Image Generation', to: '/image-studio', icon: 'image' as const },
  ],
  [
    { label: 'Tools', to: '/tools', icon: 'tools' as const },
    { label: 'Library', to: '/library', icon: 'library' as const },
    { label: 'Analytics & Data', to: '/analytics', icon: 'analytics' as const },
    { label: 'Settings', to: '/settings', icon: 'settings' as const },
  ],
];

export function AppShell() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [search, setSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggle } = useTheme();
  const { user, profile } = useAuth();
  const [chats, setChats] = useState<Conversation[]>([]);
  const [notice, setNotice] = useState('');
  const displayName = profile?.display_name || user?.user_metadata?.display_name || user?.email?.split('@')[0] || 'User';
  useEffect(() => { let live = true; listConversations().then((rows) => { if (live) setChats(rows); }).catch((error: unknown) => { if (live) setNotice(errorMessage(error)); }); return () => { live = false; }; }, [user?.id, location.pathname]);

  const isActive = (to: string) => location.pathname === to || (to === '/tools' && location.pathname.startsWith('/tools/'));
  const go = (path: string) => { navigate(path); setDrawerOpen(false); };

  return <>
    <header className="mobile-header">
      <button className="panel-toggle-btn" type="button" aria-label="Open menu" onClick={() => setDrawerOpen(true)}><Icon name="menu" /></button>
      <div className="sidebar-brand-left"><BrandMark size={26}/><span className="brand-serif">LUMINARIES</span></div>
      <button className="util-icon-btn" type="button" aria-label="Toggle theme" onClick={toggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={17}/></button>
    </header>
    <div className={`drawer-backdrop ${drawerOpen ? 'open' : ''}`} onClick={() => setDrawerOpen(false)} />
    <div className={`dashboard-shell ${collapsed ? 'hide-left' : ''}`}>
      <aside className={`left-sidebar ${drawerOpen ? 'mobile-open' : ''}`}>
        <div className="sidebar-brand">
          <div className="sidebar-brand-left"><BrandMark/><span className="brand-serif">LUMINARIES</span></div>
          <button className="panel-toggle-btn" type="button" title="Collapse sidebar" aria-label="Collapse sidebar" onClick={() => setCollapsed(true)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/><polyline points="15 9 12 12 15 15"/></svg></button>
        </div>
        <button className="btn-new-chat-side" type="button" onClick={() => go('/chat')}><span>＋</span> New Chat</button>
        <div className="side-search-wrap"><Icon name="search" size={14}/><input className="side-search-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search chats..." /></div>
        <div className="sidebar-scroll-area">
          <div className="sidebar-section-lbl">Workspace</div>
          {navGroups.map((group, index) => <div key={index}>
            {index > 0 && <div className="sidebar-divider"/>}
            <ul className="nav-list">{group.map((item) => <li key={item.to}><NavLink to={item.to} className={`nav-item ${isActive(item.to) ? 'active' : ''}`} onClick={() => setDrawerOpen(false)}><Icon name={item.icon} size={17}/><span>{item.label}</span></NavLink></li>)}</ul>
          </div>)}
          <div className="sidebar-divider"/><div className="sidebar-section-lbl">Recent Conversations</div>
          {chats.filter((chat) => chat.title.toLowerCase().includes(search.toLowerCase())).map((chat) => <button className="side-conv-item" key={chat.id} onClick={() => go(`/chat/${chat.id}`)}><span>◌</span><span className="side-conv-title">{chat.title}</span></button>)}
        </div>
        <div className="account-dock">
          {menuOpen && <div className="account-popover"><div className="acct-pop-header"><strong>{displayName}</strong><div className="acct-email">{user?.email}</div></div><button className="acct-menu-btn" onClick={() => go('/profile')}>Edit Profile</button><button className="acct-menu-btn" onClick={() => go('/settings')}>Account Settings</button><button className="acct-menu-btn" onClick={toggle}>Appearance: {theme}</button><button className="acct-menu-btn" onClick={async () => { const { error } = await requireSupabase().auth.signOut(); if (error) setNotice(error.message); else navigate('/login', { replace: true }); }}>Log out</button></div>}
          <button className="account-trigger" onClick={() => setMenuOpen((value) => !value)}><span className="acct-avatar">{displayName.slice(0, 1).toUpperCase()}</span><span className="acct-info"><span className="acct-name-row"><span className="acct-name">{displayName}</span><span className="plan-pill">Account</span></span><span className="acct-email">{user?.email}</span></span><span>⌃</span></button>
        </div>
      </aside>
      <main className="center-main">
        {collapsed && <div className="center-toggle-bar"><button className="restore-panel-btn" onClick={() => setCollapsed(false)}><Icon name="menu" size={15}/> Show Sidebar</button></div>}
        <div className="main-top-bar"><div/>
          <div className="main-top-actions">
            <button className="top-theme-pill" onClick={toggle}><Icon name={theme === 'dark' ? 'sun' : 'moon'} size={15}/><span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span></button>
            <button className="profile-pill-btn" onClick={() => setMenuOpen((value) => !value)}><span className="profile-avatar">{displayName.slice(0, 1).toUpperCase()}</span><span>{displayName}</span><span>⌄</span></button>
            {menuOpen && <div className="profile-menu"><button className="acct-menu-btn" onClick={() => go('/profile')}>Edit Profile</button><button className="acct-menu-btn" onClick={() => go('/settings')}>Account Settings</button><button className="acct-menu-btn" onClick={async () => { const { error } = await requireSupabase().auth.signOut(); if (error) setNotice(error.message); else navigate('/login', { replace: true }); }}>Log out</button></div>}
          </div>
        </div>
        {notice && <div className="auth-banner visible error" role="alert">{notice}</div>}<Outlet/>
      </main>
    </div>
  </>;
}
