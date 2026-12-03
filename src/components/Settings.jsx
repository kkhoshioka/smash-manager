import React, { useRef, useState } from 'react';
import { useMatchHistory } from '../hooks/useMatchHistory';
import { useAuth } from '../hooks/useAuth';
import { Image, Upload, Download, Cloud, Monitor, Database, LogIn, UserPlus, LogOut, Copy, Eye, EyeOff, Check, Ban, Crown, ExternalLink } from 'lucide-react';
import { vipBorder, formatCheckedAt } from '../data/vipBorder';

const WALLPAPERS = [
    { id: 'bg-symbol', url: '/bg_stage.png', name: '特大シンボル (レッド)' },
    { id: 'bg-symbol-blue', url: '/bg_symbol_blue.png', name: 'サイバーブルー' },
    { id: 'bg-symbol-gold', url: '/bg_symbol_gold.png', name: 'ゴールドエンブレム' },
    { id: 'bg-symbol-glitch', url: '/bg_symbol_glitch.png', name: 'グリッチハック' },
    { id: 'bg-symbol-stealth', url: '/bg_symbol_stealth.png', name: 'ダークステルス' },
    { id: 'bg-symbol-fire', url: '/bg_symbol_fire.png', name: 'バーニング' },
    { id: 'bg-neon', url: '/bg_neon.png', name: 'ネオン・シティ' },
    { id: 'bg-calm', url: '/bg_calm.png', name: '天空の島' },
    { id: 'bg-fiery', url: '/bg_fiery.png', name: '灼熱の闘技場' },
    { id: 'bg-carbon', url: '/bg_carbon.png', name: 'カーボン・ミニマル' },
    { id: 'bg-light-2', url: '/bg_light_2.png', name: '天空の闘技場 1' },
    { id: 'bg-light-5', url: '/bg_light_5.png', name: '天空の闘技場 2 (シアン)' },
    { id: 'bg-light-6', url: '/bg_light_6.png', name: '天空の闘技場 3 (神秘)' },
    { id: 'bg-light-7', url: '/bg_light_7.png', name: '天空の闘技場 4 (スタジアム)' }
];

export default function Settings({ wallpaper, onWallpaperChange }) {
    const { history, prefs, importData, isSyncing, syncError } = useMatchHistory();
    const { auth, login, signup, logout, isLoading, error: authError } = useAuth();

    const [nickname, setNickname] = useState('');
    const [password, setPassword] = useState('');
    const [isLoginMode, setIsLoginMode] = useState(true);
    const [showObsUrl, setShowObsUrl] = useState(false);

    const fileInputRef = useRef(null);
    const bgUploadRef = useRef(null);

    const handleExport = () => {
        const data = { history, prefs };
        const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `smash_logger_backup_${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const handleImportClick = () => {
        if (fileInputRef.current) fileInputRef.current.click();
    };

    const handleFileChange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const success = importData(event.target.result);
            if (success) {
                alert('データの読み込み（復元）が完了しました！');
            } else {
                alert('エラー：データの読み込みに失敗しました。正しいバックアップファイル形式か確認してください。');
            }
        };
        reader.readAsText(file);
    };

    const handleBgUploadClick = () => {
        if (bgUploadRef.current) bgUploadRef.current.click();
    };

    const handleBgFileChange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            onWallpaperChange(event.target.result);
        };
        reader.readAsDataURL(file);
    };

    const handleAuthSubmit = async (e) => {
        e.preventDefault();
        if (isLoginMode) {
            const success = await login(nickname, password);
            if (success) alert('ログインしました！');
        } else {
            const success = await signup(nickname, password);
            if (success) alert('アカウントを作成しログインしました！');
        }
    };

    const obsUrl = auth?.userId ? `${window.location.origin}/?obs=true&obsId=${auth.userId}` : '';

    const copyObsUrl = () => {
        if (!obsUrl) return;
        navigator.clipboard.writeText(obsUrl)
            .then(() => alert('OBS用URLをコピーしました！'))
            .catch(() => alert('コピーに失敗しました。'));
    };

    const isCustomWallpaper = wallpaper !== 'none' && !WALLPAPERS.some(bg => bg.url === wallpaper);

    return (
        <div className="settings">

            {/* Account & Cloud Sync */}
            <section className="card">
                <h2 className="card__title"><Cloud size={17} /> アカウント・クラウド同期</h2>

                {auth ? (
                    <div className="account">
                        <div className="account__avatar">{(auth.nickname || '?').slice(0, 1).toUpperCase()}</div>
                        <div className="account__text">
                            <span className="eyebrow">ログイン中のID</span>
                            <span className="account__name">{auth.nickname}</span>
                            {isSyncing
                                ? <span className="account__status is-syncing"><Cloud size={13} /> データ同期中...</span>
                                : syncError
                                    ? <span className="account__status is-error">{syncError}</span>
                                    : <span className="account__status"><Check size={13} /> {history.length.toLocaleString()}件の記録をクラウドに保存しています</span>}
                        </div>
                        <button onClick={() => { if (window.confirm('ログアウトしますか？')) logout(); }} className="btn btn--ghost btn--sm">
                            <LogOut size={15} /> ログアウト
                        </button>
                    </div>
                ) : (
                    <>
                        <p className="card__note">
                            アカウントを作成（ログイン）すると、PCとスマホ間で戦績データが自動的に同期されます。
                            OBSでの配信レイアウトも利用可能になります。
                        </p>

                        <div className="tabs" role="tablist">
                            <button role="tab" aria-selected={isLoginMode} className={`tabs__btn ${isLoginMode ? 'is-on' : ''}`} onClick={() => setIsLoginMode(true)}>
                                ログイン
                            </button>
                            <button role="tab" aria-selected={!isLoginMode} className={`tabs__btn ${!isLoginMode ? 'is-on' : ''}`} onClick={() => setIsLoginMode(false)}>
                                新規作成
                            </button>
                        </div>

                        <form onSubmit={handleAuthSubmit} className="form">
                            {authError && <div className="notice notice--error">{authError}</div>}
                            <label className="field">
                                <span>ID（ニックネーム）</span>
                                <input
                                    className="input"
                                    type="text"
                                    placeholder="例: smash_player_1"
                                    value={nickname}
                                    onChange={(e) => setNickname(e.target.value)}
                                    autoComplete="username"
                                    required
                                />
                            </label>
                            <label className="field">
                                <span>パスワード（4文字以上）</span>
                                <input
                                    className="input"
                                    type="password"
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete={isLoginMode ? 'current-password' : 'new-password'}
                                    required
                                    minLength={4}
                                />
                            </label>
                            <button type="submit" disabled={isLoading} className="btn btn--primary btn--lg">
                                {isLoginMode ? <LogIn size={18} /> : <UserPlus size={18} />}
                                {isLoading ? '処理中...' : (isLoginMode ? 'ログイン' : 'アカウントを作成してログイン')}
                            </button>
                        </form>
                    </>
                )}
            </section>

            {/* OBS */}
            {auth && (
                <section className="card">
                    <h2 className="card__title"><Monitor size={17} /> OBS配信用オーバーレイ</h2>
                    <p className="card__note">
                        OBSのブラウザソースに以下のURLを設定すると、戦績がリアルタイムで表示されます。
                    </p>
                    <div className="obs-url">
                        <input className="input" type={showObsUrl ? 'text' : 'password'} readOnly value={obsUrl} />
                        <button onClick={() => setShowObsUrl(!showObsUrl)} className="btn btn--ghost" aria-label={showObsUrl ? 'URLを隠す' : 'URLを表示'}>
                            {showObsUrl ? <EyeOff size={18} /> : <Eye size={18} />}
                        </button>
                        <button onClick={copyObsUrl} className="btn btn--primary">
                            <Copy size={17} /> コピー
                        </button>
                    </div>
                    <p className="card__note is-warn">
                        ※このURLを知っていれば誰でもあなたの戦績を見ることができます。第三者には教えないでください。
                    </p>
                </section>
            )}

            {/* Wallpaper */}
            <section className="card">
                <h2 className="card__title"><Image size={17} /> 壁紙</h2>
                <p className="card__note">
                    標準では、今の段位の色に合わせた背景になります。好きな画像を奥に敷くこともできます。
                </p>
                <div className="wallpapers">
                    <button
                        className={`wallpaper wallpaper--none ${wallpaper === 'none' ? 'is-active' : ''}`}
                        onClick={() => onWallpaperChange('none')}
                    >
                        <span className="wallpaper__thumb"><Ban size={20} /></span>
                        <span className="wallpaper__name">なし（標準）</span>
                    </button>
                    {WALLPAPERS.map(bg => (
                        <button
                            key={bg.id}
                            className={`wallpaper ${wallpaper === bg.url ? 'is-active' : ''}`}
                            onClick={() => onWallpaperChange(bg.url)}
                        >
                            <img className="wallpaper__thumb" src={bg.url} alt="" loading="lazy" />
                            <span className="wallpaper__name">{bg.name}</span>
                        </button>
                    ))}
                    {isCustomWallpaper && (
                        <button className="wallpaper is-active" onClick={handleBgUploadClick}>
                            <img className="wallpaper__thumb" src={wallpaper} alt="" />
                            <span className="wallpaper__name">カスタム画像</span>
                        </button>
                    )}
                </div>

                <input type="file" accept="image/*" ref={bgUploadRef} hidden onChange={handleBgFileChange} />
                <button className="btn btn--ghost" onClick={handleBgUploadClick}>
                    <Upload size={17} /> 自分の画像を使う
                </button>
            </section>

            {/* Local Backup */}
            <section className="card">
                <h2 className="card__title"><Database size={17} /> バックアップ</h2>
                <p className="card__note">
                    現在のすべての対戦記録（{history.length.toLocaleString()}件）をJSONファイルとして保存、または復元します。
                </p>
                <div className="btn-row">
                    <button onClick={handleExport} className="btn btn--primary">
                        <Download size={17} /> ファイルに保存（エクスポート）
                    </button>
                    <input type="file" accept=".json" onChange={handleFileChange} ref={fileInputRef} hidden />
                    <button onClick={handleImportClick} className="btn btn--ghost">
                        <Upload size={17} /> ファイルから復元（インポート）
                    </button>
                </div>
            </section>

            {/* データの出どころ */}
            <section className="card">
                <h2 className="card__title"><Crown size={17} /> VIPボーダーと段位について</h2>
                <dl className="facts">
                    <div>
                        <dt>VIPボーダー（推定）</dt>
                        <dd>{vipBorder.border.toLocaleString()}</dd>
                    </div>
                    <div>
                        <dt>確認日</dt>
                        <dd>{formatCheckedAt()}</dd>
                    </div>
                </dl>
                <p className="card__note">
                    {vipBorder.note}
                    「神」「魔境」などの段位も同じサイトの独自定義で、ボーダーの更新に合わせて自動で動きます。
                    出典：
                    <a href={vipBorder.sourceUrl} target="_blank" rel="noreferrer">
                        {vipBorder.sourceName} <ExternalLink size={12} />
                    </a>
                </p>
            </section>
        </div>
    );
}
