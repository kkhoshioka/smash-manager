import React, { useState, useEffect } from 'react';
import { Users, Swords, Trophy, Activity, RefreshCw } from 'lucide-react';
import { fighters } from '../data/fighters';

export default function AdminDashboard({ auth }) {
    const [stats, setStats] = useState(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState(null);

    const fetchAdminStats = async () => {
        if (!auth || !auth.token) return;
        setIsLoading(true);
        setError(null);
        try {
            const res = await fetch('/api/admin', {
                headers: {
                    'Authorization': `Bearer ${auth.token}`
                }
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Failed to fetch admin stats');
            
            setStats(data.stats);
        } catch (err) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchAdminStats();
    }, [auth]);

    if (isLoading) {
        return (
            <div className="loading">
                <div className="loading__spinner" />
                <span>グローバルデータを集計中...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div className="empty">
                <p>エラーが発生しました：{error}</p>
                <button onClick={fetchAdminStats} className="btn btn--primary">再試行</button>
            </div>
        );
    }

    return (
        <div className="settings">
            <section className="card">
                <h2 className="card__title"><Trophy size={17} /> 管理者ダッシュボード</h2>
                <p className="card__note">アプリ全体（全ユーザー合算）の戦績データ・統計情報を表示しています。</p>
                <div className="kpis">
                    <div className="kpi">
                        <span className="kpi__label"><Users size={14} /> 総ユーザー数</span>
                        <span className="kpi__value">{stats?.totalUsers || 0}</span>
                        <span className="kpi__sub">人</span>
                    </div>
                    <div className="kpi">
                        <span className="kpi__label"><Swords size={14} /> 総記録試合数</span>
                        <span className="kpi__value">{stats?.totalMatches?.toLocaleString() || 0}</span>
                        <span className="kpi__sub">試合</span>
                    </div>
                </div>
            </section>

            <section className="card matchup-list is-neutral">
                <h2 className="card__title"><Activity size={17} /> グローバル使用率ランキング (TOP10)</h2>
                {stats?.popularFighters?.length > 0 ? (
                    <div className="matchup-list__rows">
                        {stats.popularFighters.map((item, index) => {
                            const fObj = fighters.find(f => f.id === item.fighter) || fighters.find(f => f.name === item.fighter);
                            const displayName = fObj ? fObj.name : item.fighter;
                            const displayImg = fObj ? fObj.imageUrl : `/fighters/${item.fighter}.png`;
                            return (
                                <div key={item.fighter} className="matchup-row">
                                    <span className="matchup-row__rank">{index + 1}</span>
                                    <img src={displayImg} alt="" onError={(e) => { e.target.style.display = 'none'; }} />
                                    <span className="matchup-row__name">{displayName}</span>
                                    <span className="matchup-row__rate">{item.count.toLocaleString()} 回</span>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <p className="empty">データがありません</p>
                )}
            </section>

            <button onClick={fetchAdminStats} className="btn btn--ghost btn--center">
                <RefreshCw size={16} /> 最新データに更新
            </button>
        </div>
    );
}
