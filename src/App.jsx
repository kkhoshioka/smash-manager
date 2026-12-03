import React, { useState, useEffect } from 'react';
import MatchLogger from './components/MatchLogger';
import Stats from './components/Stats';
import RankPage from './components/RankPage';
import Settings from './components/Settings';
import ObsOverlay from './components/ObsOverlay';
import AdminDashboard from './components/AdminDashboard';
import { Swords, BarChart3, Trophy, Settings as SettingsIcon, ShieldAlert, Cloud, CloudOff } from 'lucide-react';
import { useAuth } from './hooks/useAuth';

const WALLPAPER_KEY = 'smashWallpaper';

const TABS = [
  { id: 'log', label: '記録', title: '記録する', icon: Swords },
  { id: 'stats', label: '戦績', title: '戦績・履歴', icon: BarChart3 },
  { id: 'rank', label: 'ランク', title: '段位', icon: Trophy },
  { id: 'settings', label: '設定', title: '設定', icon: SettingsIcon }
];

function App() {
  const [activeTab, setActiveTab] = useState('log');
  const { auth } = useAuth();
  // 壁紙。'none' なら標準の背景（段位の色のオーラ）だけになる。
  const [wallpaper, setWallpaper] = useState(() => localStorage.getItem(WALLPAPER_KEY) || 'none');

  useEffect(() => {
    const root = document.documentElement;
    const hasWallpaper = wallpaper && wallpaper !== 'none';
    root.style.setProperty('--wallpaper', hasWallpaper ? `url(${wallpaper})` : 'none');
    root.toggleAttribute('data-wallpaper', hasWallpaper);
    try {
      localStorage.setItem(WALLPAPER_KEY, wallpaper);
    } catch {
      // 大きすぎる画像は保存できないことがある。その場合はこの起動中だけ反映する
    }
  }, [wallpaper]);

  const isObsMode = window.location.search.includes('obs=true') || window.location.search.includes('obsId=') || window.location.hash.includes('obs=true');

  if (isObsMode) {
    return <ObsOverlay />;
  }

  const tabs = auth?.isAdmin
    ? [...TABS, { id: 'admin', label: '管理', title: '管理者', icon: ShieldAlert }]
    : TABS;
  const current = tabs.find(t => t.id === activeTab) || tabs[0];

  const goTo = (id) => {
    setActiveTab(id);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="app">
      <div className="app__aura" aria-hidden="true" />

      <nav className="nav" aria-label="メインメニュー">
        <div className="nav__brand">
          <span className="brand-mark" aria-hidden="true" />
          <span className="brand-word"><b>SMASH</b>LOGGER</span>
        </div>
        <div className="nav__items">
          {tabs.map(tab => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                className={`nav__item ${activeTab === tab.id ? 'is-active' : ''}`}
                onClick={() => goTo(tab.id)}
                aria-current={activeTab === tab.id ? 'page' : undefined}
              >
                <Icon size={22} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      <div className="app__body">
        <header className="topbar">
          <div className="topbar__brand">
            <span className="brand-mark" aria-hidden="true" />
            <span className="brand-word"><b>SMASH</b>LOGGER</span>
          </div>
          <h1 className="topbar__title">{current.title}</h1>
          <button
            className={`authchip ${auth ? 'is-on' : 'is-off'}`}
            onClick={() => goTo('settings')}
            title={auth ? 'クラウドに保存されています' : 'ログインしていません'}
          >
            {auth ? <Cloud size={15} /> : <CloudOff size={15} />}
            <span>{auth ? auth.nickname : '未ログイン'}</span>
          </button>
        </header>

        {!auth && (
          <button type="button" className="notice notice--warn" onClick={() => goTo('settings')}>
            <CloudOff size={18} />
            <span>
              ログインしていないため、この端末の記録はクラウドに保存されていません。
              タップして設定からログインしてください（この端末の記録はログイン時に自動でクラウドへ送られます）。
            </span>
          </button>
        )}

        <main className="page" key={activeTab}>
          {activeTab === 'log' && <MatchLogger />}
          {activeTab === 'stats' && <Stats />}
          {activeTab === 'rank' && <RankPage />}
          {activeTab === 'settings' && <Settings wallpaper={wallpaper} onWallpaperChange={setWallpaper} />}
          {activeTab === 'admin' && auth?.isAdmin && <AdminDashboard auth={auth} />}
        </main>
      </div>
    </div>
  );
}

export default App;
