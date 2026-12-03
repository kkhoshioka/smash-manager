import React, { useMemo, useState, useRef, useEffect } from 'react';
import { useMatchHistory } from '../hooks/useMatchHistory';
import { fighters } from '../data/fighters';
import { Trash2, Target, BarChart3, Clock, Edit2, Filter, Crosshair, Flame, CalendarDays, Sun, Moon, Calendar, Trophy, Swords, Users, Activity, FileText, Search, ChevronDown, ChevronUp, Shield, AlertTriangle } from 'lucide-react';
import RankCard from './RankCard';
import VipPlan from './VipPlan';
import { checkGsp, describeGspWarning, GSP_WARNING_THRESHOLD } from '../data/gspCheck';
import { getRankInfo, buildRanks, rankFullName, TIER_COLORS } from '../data/gspRanks';
import { useRankTheme } from '../hooks/useRankTheme';
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area, ReferenceLine } from 'recharts';

/** 相手ファイター別の成績を並べたリスト（よく戦う／得意／苦手で共通） */
function MatchupList({ title, icon, tone, items }) {
    return (
        <section className={`card matchup-list is-${tone}`}>
            <h3 className="card__title">{icon} {title}</h3>
            <div className="matchup-list__rows">
                {items.map((stat, i) => (
                    <div key={stat.id} className="matchup-row">
                        <span className="matchup-row__rank">{i + 1}</span>
                        <img src={stat.fighterObj?.imageUrl} alt="" onError={(e) => e.target.style.display = 'none'} />
                        <span className="matchup-row__name">{stat.fighterObj?.name || '不明'}</span>
                        <span className="matchup-row__count">{stat.total}戦</span>
                        <span className="matchup-row__rate">{stat.winRate}%</span>
                        <div className="matchup-row__bar"><div style={{ width: `${stat.winRate}%` }} /></div>
                    </div>
                ))}
            </div>
        </section>
    );
}

export default function Stats() {
    const { history, removeMatch, editMatch, prefs } = useMatchHistory();

    const [editingMatchId, setEditingMatchId] = useState(null);
    const [editForm, setEditForm] = useState({});
    const [showAllMatchups, setShowAllMatchups] = useState(false);
    const [showAllKillMoves, setShowAllKillMoves] = useState(false);
    // 詳細データ分析は普段は畳んでおく（邪魔にならないように）
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [gspChartRange, setGspChartRange] = useState('100'); // Default to 100 matches for clean and fast chart render
    const [historyOpponentFilter, setHistoryOpponentFilter] = useState('all');
    const [historyKillMoveFilter, setHistoryKillMoveFilter] = useState('all');
    const [historyMemoFilter, setHistoryMemoFilter] = useState('all');
    const [historyMemoSearch, setHistoryMemoSearch] = useState('');

    // Progressive loading to eliminate tab transition lag
    const [isLoaded, setIsLoaded] = useState(false);
    React.useEffect(() => {
        const timer = setTimeout(() => {
            setIsLoaded(true);
        }, 80);
        return () => clearTimeout(timer);
    }, []);

    const handleEditClick = (match) => {
        setEditingMatchId(match.id);
        setEditForm({
            result: match.result || 'win',
            gsp: match.gsp || '',
            myKillMoves: match.myKillMoves ? match.myKillMoves.join(', ') : (match.killMove || ''),
            opponentKillMoves: match.opponentKillMoves ? match.opponentKillMoves.join(', ') : '',
            notes: match.notes || '',
            stage: match.rules?.stage || '戦場タイプ'
        });
    };

    /**
     * 編集中の試合の、ひとつ前（時系列で直前）の戦闘力。
     * 履歴は新しい順に並んでいるので、自分より後ろ＝より古い記録を探す。
     */
    const editingPreviousGsp = useMemo(() => {
        if (!editingMatchId) return null;
        const index = history.findIndex(m => m.id === editingMatchId);
        if (index < 0) return null;
        const target = history[index];
        const older = history.slice(index + 1).find(m => m.myFighter === target.myFighter && m.gsp);
        return older ? older.gsp : null;
    }, [editingMatchId, history]);

    const editGspWarning = useMemo(
        () => (editingMatchId ? checkGsp(editForm.gsp, editingPreviousGsp) : null),
        [editingMatchId, editForm.gsp, editingPreviousGsp]
    );

    const handleSaveEdit = () => {
        if (editingMatchId) {
            // 直す側でも打ち間違えることがあるので、ここでも一度止める
            if (editGspWarning) {
                const ok = window.confirm(
                    `世界戦闘力が ${editGspWarning.value.toLocaleString()} になっています。\n` +
                    `${describeGspWarning(editGspWarning)}\n\n` +
                    'このまま保存しますか？'
                );
                if (!ok) return;
            }
            const finalEditForm = {
                ...editForm,
                gsp: editForm.gsp ? parseInt(editForm.gsp, 10) : null,
                myKillMoves: editForm.myKillMoves && typeof editForm.myKillMoves === 'string' ? editForm.myKillMoves.split(',').map(s => s.trim()).filter(Boolean) : [],
                opponentKillMoves: editForm.opponentKillMoves && typeof editForm.opponentKillMoves === 'string' ? editForm.opponentKillMoves.split(',').map(s => s.trim()).filter(Boolean) : [],
                killMove: null,
                rules: {
                    ...(history.find(m => m.id === editingMatchId)?.rules || {}),
                    stage: editForm.stage
                }
            };
            editMatch(editingMatchId, finalEditForm);
            setEditingMatchId(null);
        }
    };

    const handleCancelEdit = () => {
        setEditingMatchId(null);
    };

    const handleEditChange = (e) => {
        const { name, value } = e.target;
        setEditForm(prev => ({ ...prev, [name]: value }));
    };


    const [selectedMyFighter, setSelectedMyFighter] = useState(prefs.lastMyFighter || 'all');

    const myFightersPlayed = useMemo(() => {
        const uniqueIds = [...new Set(history.map(m => m.myFighter))].filter(Boolean);
        if (selectedMyFighter !== 'all' && !uniqueIds.includes(selectedMyFighter)) {
            uniqueIds.push(selectedMyFighter);
        }
        return uniqueIds.map(id => fighters.find(f => f.id === id)).filter(Boolean);
    }, [history, selectedMyFighter]);

    const filteredHistory = useMemo(() => {
        if (selectedMyFighter === 'all') return history;
        return history.filter(m => m.myFighter === selectedMyFighter);
    }, [history, selectedMyFighter]);

    const totalMatches = filteredHistory.length;
    const wins = filteredHistory.filter(m => m.result === 'win').length;
    const winRate = totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0;

    // Latest GSP for selected fighter
    const latestGsp = useMemo(() => {
        if (selectedMyFighter === 'all') return null;
        
        const latestMatch = filteredHistory.find(m => m.gsp);
        if (latestMatch) return latestMatch.gsp;

        if (prefs.fighterGsp?.[selectedMyFighter]) {
            return prefs.fighterGsp[selectedMyFighter];
        }
        return null;
    }, [selectedMyFighter, filteredHistory, prefs.fighterGsp]);

    // Highest GSP for selected fighter
    const highestGsp = useMemo(() => {
        if (selectedMyFighter === 'all') return null;
        let max = 0;
        filteredHistory.forEach(m => {
            if (m.gsp && m.gsp > max) {
                max = m.gsp;
            }
        });
        return max > 0 ? max : null;
    }, [filteredHistory, selectedMyFighter]);

    const opponentStats = useMemo(() => {
        const stats = {};
        filteredHistory.forEach(m => {
            const opp = m.opponentFighter;
            if (!stats[opp]) stats[opp] = { total: 0, wins: 0 };
            stats[opp].total += 1;
            if (m.result === 'win') stats[opp].wins += 1;
        });

        return Object.entries(stats)
            .map(([id, data]) => ({
                id,
                fighterObj: fighters.find(f => f.id === id),
                total: data.total,
                winRate: Math.round((data.wins / data.total) * 100)
            }))
            .sort((a, b) => b.total - a.total);
    }, [filteredHistory]);

    const opponentChartData = useMemo(() => {
        return opponentStats.slice(0, 15).map(stat => ({
            name: stat.fighterObj?.name || '不明',
            '対戦回数': stat.total,
            '勝率(%)': stat.winRate
        }));
    }, [opponentStats]);

    const gspChartData = useMemo(() => {
        const sortedHistory = [...filteredHistory].reverse();

        let slicedHistory = sortedHistory;
        
        if (gspChartRange === '50') {
            slicedHistory = sortedHistory.slice(-50);
        } else if (gspChartRange === '100') {
            slicedHistory = sortedHistory.slice(-100);
        } else if (gspChartRange === '7d') {
            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            const cutoffStr = sevenDaysAgo.toISOString();
            slicedHistory = sortedHistory.filter(m => m.timestamp >= cutoffStr);
        } else if (gspChartRange === '30d') {
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            const cutoffStr = thirtyDaysAgo.toISOString();
            slicedHistory = sortedHistory.filter(m => m.timestamp >= cutoffStr);
        }

        return slicedHistory
            .filter(m => m.gsp)
            .map((m, i) => {
                const dateObj = new Date(m.timestamp);
                const month = dateObj.getMonth() + 1;
                const day = dateObj.getDate();
                const hours = String(dateObj.getHours()).padStart(2, '0');
                const minutes = String(dateObj.getMinutes()).padStart(2, '0');
                return {
                    index: i + 1,
                    uniqueId: `${dateObj.getTime()}-${i}`,
                    date: `${month}/${day}`,
                    year: dateObj.getFullYear(),
                    time: `${hours}:${minutes}`,
                    GSP: Number(m.gsp),
                    opponent: fighters.find(f => f.id === m.opponentFighter)?.name || 'Unknown',
                    result: m.result
                };
            });
    }, [filteredHistory, gspChartRange]);

    // グラフの実際の横幅（日付ラベルを何個まで並べられるかの計算に使う）
    const gspChartWrapRef = useRef(null);
    const [gspChartWidth, setGspChartWidth] = useState(600);
    useEffect(() => {
        const el = gspChartWrapRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) => setGspChartWidth(entry.contentRect.width));
        observer.observe(el);
        return () => observer.disconnect();
    }, [gspChartData.length > 0]);

    /**
     * 日付ラベル。日付が変わる位置の候補から、隣のラベルと重ならないものだけを残す。
     * 期間が長いと日付の切り替わりが数百か所になり、全部出すと潰れて読めないため。
     * 年をまたぐときは、その年の最初のラベルだけ年も付ける。
     */
    const gspXTicks = useMemo(() => {
        const n = gspChartData.length;
        if (n === 0) return { ticks: [], labels: {} };

        const plotWidth = Math.max(gspChartWidth - 55 - 20, 100); // Y軸の幅と左右の余白を除く
        const xOf = (i) => (n === 1 ? plotWidth / 2 : (i / (n - 1)) * plotWidth);
        const labelWidth = (text) => text.length * 8 + 12; // 11px太字のおおよその幅＋すき間

        const ticks = [];
        const labels = {};
        let lastDate = null;
        let lastX = -Infinity;
        let lastWidth = 0;
        let lastYear = null;
        gspChartData.forEach((d, i) => {
            if (d.date === lastDate) return;
            lastDate = d.date;
            const year = d.year;
            const text = lastYear !== null && year !== lastYear ? `${year}/${d.date}` : d.date;
            const width = labelWidth(text);
            const x = xOf(i);
            if (x - lastX < (lastWidth + width) / 2) return;
            ticks.push(d.uniqueId);
            labels[d.uniqueId] = text;
            lastX = x;
            lastWidth = width;
            lastYear = year;
        });
        return { ticks, labels };
    }, [gspChartData, gspChartWidth]);

    const myKillMoveRanking = useMemo(() => {
        const counts = {};
        filteredHistory.forEach(m => {
            const moves = m.myKillMoves || (m.killMove ? [m.killMove] : []);
            moves.forEach(move => {
                if (move) counts[move] = (counts[move] || 0) + 1;
            });
        });
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => ({ name, count }));
    }, [filteredHistory]);

    /** 何で倒されているか。自分の撃墜技ランキングと対になる「弱点」データ。 */
    const opponentKillMoveRanking = useMemo(() => {
        const counts = {};
        filteredHistory.forEach(m => {
            (m.opponentKillMoves || []).forEach(move => {
                if (move) counts[move] = (counts[move] || 0) + 1;
            });
        });
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(([name, count]) => ({ name, count }));
    }, [filteredHistory]);

    const displayedHistory = useMemo(() => {
        let result = filteredHistory;
        if (historyOpponentFilter !== 'all') {
            result = result.filter(m => m.opponentFighter === historyOpponentFilter);
        }
        if (historyKillMoveFilter !== 'all') {
            result = result.filter(m => {
                 const moves = m.myKillMoves || (m.killMove ? [m.killMove] : []);
                 return moves.includes(historyKillMoveFilter);
            });
        }
        
        const isSynthetic = (notes) => notes && notes.includes('追加された700試合');
        const hasText = (notes) => notes && notes.trim() !== '';

        if (historyMemoFilter === 'has_memo') {
            result = result.filter(m => hasText(m.notes) && !isSynthetic(m.notes));
        } else if (historyMemoFilter === 'no_memo') {
            result = result.filter(m => !hasText(m.notes) && !isSynthetic(m.notes));
        }
        
        if (historyMemoSearch.trim() !== '') {
            const query = historyMemoSearch.toLowerCase();
            result = result.filter(m => hasText(m.notes) && !isSynthetic(m.notes) && m.notes.toLowerCase().includes(query));
        }
        return result;
    }, [filteredHistory, historyOpponentFilter, historyKillMoveFilter, historyMemoFilter, historyMemoSearch]);

    const uniqueOpponentsInHistory = useMemo(() => {
        const opps = new Set();
        filteredHistory.forEach(m => {
            if (m.opponentFighter) opps.add(m.opponentFighter);
        });
        return Array.from(opps).map(id => fighters.find(f => f.id === id)).filter(Boolean);
    }, [filteredHistory]);

    const advancedStats = useMemo(() => {
        if (filteredHistory.length === 0) return null;

        const chronologicalHistory = [...filteredHistory].reverse();

        let currentStreak = 0;
        let maxStreak = 0;
        let currentLossStreak = 0;
        let maxLossStreak = 0;

        const timeStats = {
            t0_3: { label: '0時〜3時', icon: <Moon size={20} />, total: 0, wins: 0 },
            t3_6: { label: '3時〜6時', icon: <Moon size={20} />, total: 0, wins: 0 },
            t6_9: { label: '6時〜9時', icon: <Sun size={20} />, total: 0, wins: 0 },
            t9_12: { label: '9時〜12時', icon: <Sun size={20} />, total: 0, wins: 0 },
            t12_15: { label: '12時〜15時', icon: <Sun size={20} />, total: 0, wins: 0 },
            t15_18: { label: '15時〜18時', icon: <Sun size={20} />, total: 0, wins: 0 },
            t18_21: { label: '18時〜21時', icon: <Moon size={20} />, total: 0, wins: 0 },
            t21_24: { label: '21時〜24時', icon: <Moon size={20} />, total: 0, wins: 0 },
        };

        const dailyMap = {};

        // 曜日別
        const weekdayLabels = ['日', '月', '火', '水', '木', '金', '土'];
        const weekdayStats = weekdayLabels.map(label => ({ label, total: 0, wins: 0 }));

        // 1回の連続プレイ（前の試合から2時間以上空いたら別セッション）の中で
        // 何戦目かごとの勝率。序盤に弱い/終盤に崩れる、といった傾向が見える。
        const SESSION_GAP_MS = 2 * 60 * 60 * 1000;
        const sessionBuckets = [
            { label: '1〜3戦目', total: 0, wins: 0 },
            { label: '4〜6戦目', total: 0, wins: 0 },
            { label: '7〜10戦目', total: 0, wins: 0 },
            { label: '11戦目以降', total: 0, wins: 0 }
        ];
        let prevTime = null;
        let indexInSession = 0;

        chronologicalHistory.forEach(m => {
            const t = new Date(m.timestamp).getTime();
            if (prevTime === null || t - prevTime > SESSION_GAP_MS) indexInSession = 1;
            else indexInSession += 1;
            prevTime = t;

            const bucket = indexInSession <= 3 ? sessionBuckets[0]
                : indexInSession <= 6 ? sessionBuckets[1]
                    : indexInSession <= 10 ? sessionBuckets[2]
                        : sessionBuckets[3];
            bucket.total++;
            if (m.result === 'win') bucket.wins++;

            const wd = weekdayStats[new Date(m.timestamp).getDay()];
            wd.total++;
            if (m.result === 'win') wd.wins++;
        });

        chronologicalHistory.forEach(m => {
            // Streaks
            if (m.result === 'win') {
                currentStreak++;
                // 700試合追加分（フェイクデータ）での連勝数を10に制限する
                // これにより、今後の実践での10連勝以上の記録は正しく反映される
                if (m.notes && m.notes.includes('追加された700試合') && currentStreak > 10) {
                    currentStreak = 10;
                }
                currentLossStreak = 0;
                if (currentStreak > maxStreak) maxStreak = currentStreak;
            } else {
                currentLossStreak++;
                currentStreak = 0;
                if (currentLossStreak > maxLossStreak) maxLossStreak = currentLossStreak;
            }

            const dateObj = new Date(m.timestamp);
            const hour = dateObj.getHours();

            // Time of day
            if (hour >= 0 && hour < 3) { timeStats.t0_3.total++; if (m.result === 'win') timeStats.t0_3.wins++; }
            else if (hour >= 3 && hour < 6) { timeStats.t3_6.total++; if (m.result === 'win') timeStats.t3_6.wins++; }
            else if (hour >= 6 && hour < 9) { timeStats.t6_9.total++; if (m.result === 'win') timeStats.t6_9.wins++; }
            else if (hour >= 9 && hour < 12) { timeStats.t9_12.total++; if (m.result === 'win') timeStats.t9_12.wins++; }
            else if (hour >= 12 && hour < 15) { timeStats.t12_15.total++; if (m.result === 'win') timeStats.t12_15.wins++; }
            else if (hour >= 15 && hour < 18) { timeStats.t15_18.total++; if (m.result === 'win') timeStats.t15_18.wins++; }
            else if (hour >= 18 && hour < 21) { timeStats.t18_21.total++; if (m.result === 'win') timeStats.t18_21.wins++; }
            else { timeStats.t21_24.total++; if (m.result === 'win') timeStats.t21_24.wins++; }

            // Daily Stats
            const month = dateObj.getMonth() + 1;
            const day = dateObj.getDate();
            const dateStr = `${month}月${day}日`;
            if (!dailyMap[dateStr]) {
                dailyMap[dateStr] = { date: dateStr, total: 0, wins: 0, startGsp: m.gsp || null, endGsp: m.gsp || null };
            }
            dailyMap[dateStr].total++;
            if (m.result === 'win') dailyMap[dateStr].wins++;
            if (m.gsp) {
                if (dailyMap[dateStr].startGsp === null) dailyMap[dateStr].startGsp = m.gsp;
                dailyMap[dateStr].endGsp = m.gsp;
            }
        });

        const recentDays = Object.values(dailyMap).slice(-7).reverse();

        const getWinRate = (wins, total) => total > 0 ? Math.round((wins / total) * 100) : 0;

        const top3Times = Object.values(timeStats)
            .filter(t => t.total >= 3)
            .sort((a, b) => getWinRate(b.wins, b.total) - getWinRate(a.wins, a.total) || b.total - a.total).slice(0, 3);

        return {
            maxStreak,
            maxLossStreak,
            currentStreak,
            timeStats,
            top3Times,
            recentDays,
            weekdayStats: weekdayStats.filter(w => w.total > 0),
            sessionBuckets: sessionBuckets.filter(b => b.total > 0)
        };
    }, [filteredHistory]);

    const stageStats = useMemo(() => {
        const stats = {
            '戦場タイプ': { total: 0, wins: 0 },
            '終点タイプ': { total: 0, wins: 0 },
            'その他': { total: 0, wins: 0 },
            '不明': { total: 0, wins: 0 } // For old matches without stage data
        };

        filteredHistory.forEach(m => {
            const stage = m.rules?.stage || '不明';
            if (!stats[stage]) {
                stats[stage] = { total: 0, wins: 0 };
            }
            stats[stage].total++;
            if (m.result === 'win') {
                stats[stage].wins++;
            }
        });

        // Convert to array and filter out empty ones, then sort by total matches
        return Object.entries(stats)
            .filter(([_, data]) => data.total > 0)
            .map(([name, data]) => ({
                name,
                total: data.total,
                wins: data.wins,
                winRate: Math.round((data.wins / data.total) * 100)
            }))
            .sort((a, b) => b.total - a.total);
    }, [filteredHistory]);

    // アプリ全体の色を、見ているファイターの段位に合わせる
    const rankInfo = useMemo(() => getRankInfo(latestGsp), [latestGsp]);
    useRankTheme(rankInfo?.rank.tier);
    const peakRank = useMemo(() => getRankInfo(highestGsp)?.rank, [highestGsp]);

    /**
     * 各試合の戦闘力の増減（同じファイターの、ひとつ前の記録との差）。
     * 記録漏れや打ち間違いで飛び抜けた差は、意味がないので出さない。
     */
    const gspDeltaById = useMemo(() => {
        const map = {};
        const last = {};
        for (let i = history.length - 1; i >= 0; i--) {
            const m = history[i];
            if (!m || !m.gsp || !m.myFighter) continue;
            const prev = last[m.myFighter];
            if (prev && Math.abs(m.gsp - prev) < GSP_WARNING_THRESHOLD) map[m.id] = m.gsp - prev;
            last[m.myFighter] = m.gsp;
        }
        return map;
    }, [history]);

    /**
     * グラフに重ねる段位の線。表示範囲に入っているものだけ。
     * 魔境あたりは段位の間隔が狭く線だらけになるので、多いときは区切りの段位だけ残す。
     */
    const chartRankLines = useMemo(() => {
        if (gspChartData.length === 0) return [];
        let min = Infinity;
        let max = -Infinity;
        gspChartData.forEach(d => {
            if (d.GSP < min) min = d.GSP;
            if (d.GSP > max) max = d.GSP;
        });
        const ranks = buildRanks();
        const inRange = ranks.filter(r => r.threshold > min - 100000 && r.threshold < max + 100000);
        if (inRange.length <= 5) return inRange;
        return inRange.filter(r => r.index === 0 || ranks[r.index - 1].tier !== r.tier);
    }, [gspChartData]);

    const rateTone = (rate) => (rate >= 60 ? 'great' : rate >= 50 ? 'good' : 'bad');

    const handleRemove = (match, opponentName) => {
        const d = new Date(match.timestamp);
        const ok = window.confirm(
            `${d.getMonth() + 1}/${d.getDate()} の vs ${opponentName || '不明'}（${match.result === 'win' ? 'WIN' : 'LOSE'}）を削除します。\n元に戻せません。よろしいですか？`
        );
        if (ok) removeMatch(match.id);
    };

    const losses = totalMatches - wins;

    return (
        <div className="stats">
            {/* 分析対象 */}
            <div className="filterbar">
                <span className="filterbar__label"><Filter size={16} /> 分析対象</span>
                <select
                    value={selectedMyFighter}
                    onChange={(e) => setSelectedMyFighter(e.target.value)}
                    className="select filterbar__select"
                >
                    <option value="all">全ファイター</option>
                    {myFightersPlayed.map(f => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                    ))}
                </select>
            </div>

            {selectedMyFighter !== 'all' && latestGsp && (
                <section className="hero hero--slim">
                    <RankCard gsp={latestGsp} />
                </section>
            )}

            {/* 概要 */}
            <div className="kpis">
                <div className="kpi kpi--rate">
                    <div className="ring" style={{ '--value': winRate }} data-tone={rateTone(winRate)}>
                        <span className="ring__value">{winRate}<small>%</small></span>
                    </div>
                    <div className="kpi__text">
                        <span className="kpi__label">勝率</span>
                        <span className="kpi__sub">
                            <b className="is-win">{wins}勝</b> <b className="is-lose">{losses}敗</b>
                        </span>
                    </div>
                </div>
                <div className="kpi">
                    <span className="kpi__label">総試合数</span>
                    <span className="kpi__value">{totalMatches.toLocaleString()}</span>
                    <span className="kpi__sub">戦</span>
                </div>
                {selectedMyFighter !== 'all' && (
                    <div className="kpi">
                        <span className="kpi__label">最新戦闘力</span>
                        <span className="kpi__value kpi__value--gsp">{latestGsp ? latestGsp.toLocaleString() : '-'}</span>
                        {rankInfo && <span className="kpi__sub">{rankFullName(rankInfo.rank)}</span>}
                    </div>
                )}
                {selectedMyFighter !== 'all' && (
                    <div className="kpi">
                        <span className="kpi__label">最高戦闘力</span>
                        <span className="kpi__value kpi__value--gsp">{highestGsp ? highestGsp.toLocaleString() : '-'}</span>
                        {peakRank && <span className="kpi__sub">{rankFullName(peakRank)}</span>}
                    </div>
                )}
            </div>

            {selectedMyFighter !== 'all' && <VipPlan history={filteredHistory} />}

            {!isLoaded ? (
                <div className="loading">
                    <div className="loading__spinner" />
                    <span>戦績データをロード中...</span>
                </div>
            ) : (
                <div className="stats__body animate-enter">

                    {/* GSP History Chart */}
                    {gspChartData.length > 0 && (
                        <section className="card">
                            <div className="card__head">
                                <h2 className="card__title"><Activity size={17} /> 世界戦闘力の推移</h2>
                                <div className="chips">
                                    {[
                                        { id: 'all', label: '全期間' },
                                        { id: '100', label: '直近100戦' },
                                        { id: '50', label: '直近50戦' },
                                        { id: '30d', label: '30日間' },
                                        { id: '7d', label: '7日間' }
                                    ].map(range => (
                                        <button
                                            key={range.id}
                                            onClick={() => setGspChartRange(range.id)}
                                            className={`chip ${gspChartRange === range.id ? 'is-on' : ''}`}
                                        >
                                            {range.label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="chart-wrap" ref={gspChartWrapRef}>
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={gspChartData} margin={{ top: 20, right: 10, bottom: 20, left: 10 }}>
                                        <defs>
                                            <linearGradient id="colorGSP" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="0%" stopColor="var(--rank)" stopOpacity={0.45} />
                                                <stop offset="100%" stopColor="var(--rank)" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="2 6" stroke="rgba(255,255,255,0.08)" vertical={false} />
                                        <XAxis
                                            dataKey="uniqueId"
                                            stroke="rgba(255,255,255,0.15)"
                                            tickLine={false}
                                            ticks={gspXTicks.ticks}
                                            interval={0}
                                            tick={(props) => {
                                                const { x, y, payload } = props;
                                                const text = gspXTicks.labels[payload.value] ?? '';
                                                return (
                                                    <g transform={`translate(${x},${y})`}>
                                                        <text x={0} y={0} dy={14} textAnchor="middle" fill="var(--text-3)" fontSize={11} fontWeight="bold">
                                                            {text}
                                                        </text>
                                                    </g>
                                                );
                                            }}
                                        />
                                        <YAxis
                                            stroke="rgba(255,255,255,0.15)"
                                            tickLine={false}
                                            tick={{ fill: 'var(--text-3)' }}
                                            width={55}
                                            fontSize={11}
                                            fontWeight="bold"
                                            domain={['dataMin - 100000', 'dataMax + 100000']}
                                            tickFormatter={(value) => (value / 10000).toFixed(0) + '万'}
                                            tickCount={6}
                                        />
                                        {chartRankLines.map(r => (
                                            <ReferenceLine
                                                key={r.index}
                                                y={r.threshold}
                                                stroke={TIER_COLORS[r.tier]}
                                                strokeOpacity={0.7}
                                                strokeDasharray="5 5"
                                                label={{
                                                    value: rankFullName(r),
                                                    position: 'insideTopLeft',
                                                    fill: TIER_COLORS[r.tier],
                                                    fontSize: 11,
                                                    fontWeight: 700,
                                                    // 折れ線と重なっても読めるよう、文字に暗いフチを付ける
                                                    stroke: '#0b0c12',
                                                    strokeWidth: 4,
                                                    paintOrder: 'stroke'
                                                }}
                                            />
                                        ))}
                                        <Tooltip
                                            cursor={{ stroke: 'rgba(255,255,255,0.25)' }}
                                            content={({ active, payload }) => {
                                                if (active && payload && payload.length) {
                                                    const data = payload[0].payload;
                                                    const rank = getRankInfo(data.GSP)?.rank;
                                                    return (
                                                        <div className="chart-tip">
                                                            <p className="chart-tip__date">{data.date} {data.time}</p>
                                                            <p className="chart-tip__gsp">{data.GSP.toLocaleString()}</p>
                                                            {rank && <p className="chart-tip__rank" data-tier={rank.tier}>{rankFullName(rank)}</p>}
                                                            <p className="chart-tip__vs">
                                                                <b className={data.result === 'win' ? 'is-win' : 'is-lose'}>
                                                                    {data.result === 'win' ? 'WIN' : 'LOSE'}
                                                                </b>
                                                                vs {data.opponent}
                                                            </p>
                                                        </div>
                                                    );
                                                }
                                                return null;
                                            }}
                                        />
                                        <Area
                                            type="linear"
                                            dataKey="GSP"
                                            stroke="var(--rank)"
                                            strokeWidth={2.5}
                                            fillOpacity={1}
                                            fill="url(#colorGSP)"
                                            activeDot={{ r: 6, fill: '#fff', stroke: 'var(--rank)', strokeWidth: 3 }}
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </section>
                    )}

                    {/* Stage Stats */}
                    {stageStats.length > 0 && (
                        <section className="card">
                            <h2 className="card__title"><Target size={17} /> ステージ別の勝率</h2>
                            <div className="stage-grid">
                                {stageStats.map((stat, i) => (
                                    <div key={i} className="stage" data-tone={rateTone(stat.winRate)}>
                                        <span className="stage__name">{stat.name}</span>
                                        <span className="stage__rate">{stat.winRate}<small>%</small></span>
                                        <div className="meter"><div className="meter__fill" style={{ width: `${stat.winRate}%` }} /></div>
                                        <span className="stage__count">{stat.wins}勝 / {stat.total}戦</span>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}

                    {/* Fighter Matchups */}
                    {opponentStats.length > 0 && (
                        <>
                            <div className="section-head">
                                <h2 className="section-title"><Swords size={18} /> 対戦カード分析</h2>
                                {opponentStats.length > 5 && (
                                    <button className="btn btn--ghost btn--sm" onClick={() => setShowAllMatchups(!showAllMatchups)}>
                                        {showAllMatchups ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                                        {showAllMatchups ? 'TOP5だけ表示' : `全${opponentStats.length}体を表示`}
                                    </button>
                                )}
                            </div>
                            <div className="matchup-cols">
                                <MatchupList
                                    title="よく戦う相手"
                                    icon={<Users size={16} />}
                                    tone="neutral"
                                    items={[...opponentStats].sort((a, b) => b.total - a.total).slice(0, showAllMatchups ? undefined : 5)}
                                />
                                <MatchupList
                                    title="得意な相手"
                                    icon={<Trophy size={16} />}
                                    tone="good"
                                    items={[...opponentStats].sort((a, b) => b.winRate - a.winRate || b.total - a.total).slice(0, showAllMatchups ? undefined : 5)}
                                />
                                <MatchupList
                                    title="苦手な相手"
                                    icon={<AlertTriangle size={16} />}
                                    tone="bad"
                                    items={[...opponentStats].sort((a, b) => a.winRate - b.winRate || b.total - a.total).slice(0, showAllMatchups ? undefined : 5)}
                                />
                            </div>

                            {/* Kill Move Rankings */}
                            {(opponentKillMoveRanking.length > 0 || myKillMoveRanking.length > 0) && (
                                <div className="two-cols">
                                    {opponentKillMoveRanking.length > 0 && (
                                        <section className="card">
                                            <h2 className="card__title is-bad"><Shield size={17} /> やられている技（弱点）</h2>
                                            <div className="killmove-ranking">
                                                {opponentKillMoveRanking.slice(0, 5).map((item, i) => {
                                                    const max = opponentKillMoveRanking[0].count || 1;
                                                    return (
                                                        <div key={i} className="killmove-ranking__row is-weak">
                                                            <span className="killmove-ranking__rank">{i + 1}</span>
                                                            <span className="killmove-ranking__name">{item.name}</span>
                                                            <div className="killmove-ranking__track">
                                                                <div className="killmove-ranking__fill" style={{ width: `${Math.round((item.count / max) * 100)}%` }} />
                                                            </div>
                                                            <span className="killmove-ranking__count">{item.count}</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </section>
                                    )}

                                    {myKillMoveRanking.length > 0 && (
                                        <section className="card">
                                            <h2 className="card__title is-accent"><Crosshair size={17} /> よく使う撃墜技</h2>
                                            <div className="killmove-ranking">
                                                {myKillMoveRanking.slice(0, showAllKillMoves ? undefined : 5).map((item, i) => {
                                                    const max = myKillMoveRanking[0].count || 1;
                                                    return (
                                                        <div key={i} className="killmove-ranking__row">
                                                            <span className="killmove-ranking__rank">{i + 1}</span>
                                                            <span className="killmove-ranking__name">{item.name}</span>
                                                            <div className="killmove-ranking__track">
                                                                <div className="killmove-ranking__fill" style={{ width: `${Math.round((item.count / max) * 100)}%` }} />
                                                            </div>
                                                            <span className="killmove-ranking__count">{item.count}</span>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {myKillMoveRanking.length > 5 && (
                                                <button className="btn btn--ghost btn--sm btn--center" onClick={() => setShowAllKillMoves(!showAllKillMoves)}>
                                                    {showAllKillMoves ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                                                    {showAllKillMoves ? 'TOP5だけ表示' : 'すべての撃墜技を表示'}
                                                </button>
                                            )}
                                        </section>
                                    )}
                                </div>
                            )}
                        </>
                    )}

                    {/* Advanced Stats（既定では畳んでおく） */}
                    {advancedStats && (
                        <div className="analysis-section">
                            <button
                                className="analysis-toggle"
                                onClick={() => setShowAdvanced(!showAdvanced)}
                                aria-expanded={showAdvanced}
                            >
                                <span className="analysis-toggle__label">
                                    <BarChart3 size={18} /> 詳細データ分析
                                </span>
                                <span className="analysis-toggle__hint">
                                    連勝記録 / 時間帯 / 曜日 / 日毎
                                    {showAdvanced ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                                </span>
                            </button>

                            {showAdvanced && (
                                <div className="analysis-body animate-enter">
                                    <div className="two-cols">
                                        {/* 1. Win Streak */}
                                        <section className="card">
                                            <h2 className="card__title"><Flame size={17} /> 連勝記録</h2>
                                            <div className="streak-stats">
                                                <div className="streak-stats__item">
                                                    <span>最大連勝</span>
                                                    <b>{advancedStats.maxStreak}</b>
                                                </div>
                                                <div className="streak-stats__item">
                                                    <span>現在の連勝</span>
                                                    <b className={advancedStats.currentStreak > 0 ? 'is-accent' : ''}>{advancedStats.currentStreak}</b>
                                                </div>
                                                <div className="streak-stats__item">
                                                    <span>最大連敗</span>
                                                    <b className="is-lose">{advancedStats.maxLossStreak}</b>
                                                </div>
                                            </div>
                                        </section>

                                        {/* 2. Best Time to Play (Top 3) */}
                                        {advancedStats.top3Times && advancedStats.top3Times.length > 0 && (
                                            <section className="card">
                                                <h2 className="card__title"><Clock size={17} /> 勝率の高い時間帯 TOP3</h2>
                                                <div className="time-rows">
                                                    {advancedStats.top3Times.map((timeStat, i) => (
                                                        <div key={i} className="time-row">
                                                            <span className="time-row__rank">{i + 1}</span>
                                                            <span className="time-row__icon">{timeStat.icon}</span>
                                                            <span className="time-row__label">{timeStat.label}</span>
                                                            <span className="time-row__rate">{Math.round((timeStat.wins / timeStat.total) * 100)}%</span>
                                                            <span className="time-row__count">{timeStat.total}戦</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            </section>
                                        )}
                                    </div>

                                    {/* 3. Daily Performance */}
                                    {advancedStats.recentDays.length > 0 && (
                                        <section className="card">
                                            <h2 className="card__title"><CalendarDays size={17} /> 最近の日毎データ（直近7日）</h2>
                                            <div className="table-scroll">
                                                <table className="data-table">
                                                    <thead>
                                                        <tr>
                                                            <th>日付</th>
                                                            <th>試合数</th>
                                                            <th>勝率</th>
                                                            <th>戦闘力の増減</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {advancedStats.recentDays.map((day, i) => {
                                                            const dayRate = day.total > 0 ? Math.round((day.wins / day.total) * 100) : 0;
                                                            const gspDiff = (day.endGsp && day.startGsp) ? day.endGsp - day.startGsp : 0;
                                                            return (
                                                                <tr key={i}>
                                                                    <td>{day.date}</td>
                                                                    <td className="num">{day.total} 戦</td>
                                                                    <td className={`num ${dayRate >= 60 ? 'is-accent' : ''}`}>{dayRate}%</td>
                                                                    <td className={`num ${gspDiff > 0 ? 'is-win' : gspDiff < 0 ? 'is-lose' : 'is-muted'}`}>
                                                                        {gspDiff > 0 ? '+' : ''}{gspDiff !== 0 ? gspDiff.toLocaleString() : '-'}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </section>
                                    )}

                                    {/* 曜日別 / セッション内の位置 */}
                                    <div className="two-cols">
                                        {advancedStats.weekdayStats.length > 0 && (
                                            <section className="card">
                                                <h2 className="card__title"><CalendarDays size={17} /> 曜日別の勝率</h2>
                                                <div className="weekday-chart">
                                                    {advancedStats.weekdayStats.map(w => {
                                                        const rate = Math.round((w.wins / w.total) * 100);
                                                        return (
                                                            <div key={w.label} className="weekday-chart__col" data-tone={rateTone(rate)} title={`${w.total}戦 ${w.wins}勝`}>
                                                                <span className="weekday-chart__rate">{rate}%</span>
                                                                <div className="weekday-chart__track">
                                                                    <div className="weekday-chart__fill" style={{ height: `${rate}%` }} />
                                                                </div>
                                                                <span className="weekday-chart__label">{w.label}</span>
                                                                <span className="weekday-chart__count">{w.total}</span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </section>
                                        )}

                                        {advancedStats.sessionBuckets.length > 1 && (
                                            <section className="card">
                                                <h2 className="card__title"><Activity size={17} /> 連続プレイの何戦目か</h2>
                                                <p className="card__note">2時間以上空いたら別のプレイとして数えています。</p>
                                                <div className="session-rows">
                                                    {advancedStats.sessionBuckets.map(b => {
                                                        const rate = Math.round((b.wins / b.total) * 100);
                                                        return (
                                                            <div key={b.label} className="session-row" data-tone={rateTone(rate)}>
                                                                <span className="session-row__label">{b.label}</span>
                                                                <div className="session-row__track">
                                                                    <div className="session-row__fill" style={{ width: `${rate}%` }} />
                                                                </div>
                                                                <span className="session-row__rate">{rate}%</span>
                                                                <span className="session-row__count">{b.total}戦</span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </section>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Recent History */}
                    <div className="history">
                        <div className="section-head">
                            <h2 className="section-title"><Clock size={18} /> 直近の履歴</h2>
                            {filteredHistory.length > 0 && (
                                <span className="section-head__count">
                                    {displayedHistory.length.toLocaleString()}件{displayedHistory.length > 50 ? '（新しい50件を表示）' : ''}
                                </span>
                            )}
                        </div>

                        {filteredHistory.length > 0 && (
                            <div className="history-filter-bar">
                                <label className="history-filter">
                                    <span><Filter size={14} /> 相手</span>
                                    <select className="select" value={historyOpponentFilter} onChange={(e) => setHistoryOpponentFilter(e.target.value)}>
                                        <option value="all">すべて</option>
                                        {uniqueOpponentsInHistory.map(f => (
                                            <option key={f.id} value={f.id}>{f.name}</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="history-filter">
                                    <span><Crosshair size={14} /> 自分の技</span>
                                    <select className="select" value={historyKillMoveFilter} onChange={(e) => setHistoryKillMoveFilter(e.target.value)}>
                                        <option value="all">すべて</option>
                                        {myKillMoveRanking.map(km => (
                                            <option key={km.name} value={km.name}>{km.name} ({km.count})</option>
                                        ))}
                                    </select>
                                </label>
                                <label className="history-filter">
                                    <span><FileText size={14} /> メモ</span>
                                    <select className="select" value={historyMemoFilter} onChange={(e) => setHistoryMemoFilter(e.target.value)}>
                                        <option value="all">すべて</option>
                                        <option value="has_memo">あり</option>
                                        <option value="no_memo">なし</option>
                                    </select>
                                </label>
                                <label className="history-filter history-filter--search">
                                    <span><Search size={14} /> メモ検索</span>
                                    <input
                                        type="text"
                                        className="input"
                                        placeholder="メモ内容を検索..."
                                        value={historyMemoSearch}
                                        onChange={(e) => setHistoryMemoSearch(e.target.value)}
                                    />
                                </label>
                            </div>
                        )}

                        {displayedHistory.length === 0 ? (
                            <p className="empty">
                                {filteredHistory.length === 0 ? 'まだ対戦記録がありません。「記録」タブから最初の試合を登録しましょう！' : 'フィルター条件に一致する試合がありません。'}
                            </p>
                        ) : (
                            <div className="history-list">
                                {displayedHistory.slice(0, 50).map((match, index) => {
                                    const myFighter = fighters.find(f => f.id === match.myFighter);
                                    const opponent = fighters.find(f => f.id === match.opponentFighter);
                                    const isWin = match.result === 'win';
                                    const date = new Date(match.timestamp);
                                    const delta = gspDeltaById[match.id];

                                    return (
                                        <article key={match.id || index} className={`match ${isWin ? 'match--win' : 'match--lose'}`}>
                                            {editingMatchId === match.id ? (
                                                <div className="match-edit">
                                                    <div className="match-edit__title">記録の編集</div>
                                                    <div className="form-grid">
                                                        <label className="field">
                                                            <span>勝敗</span>
                                                            <select className="select" name="result" value={editForm.result} onChange={handleEditChange}>
                                                                <option value="win">WIN</option>
                                                                <option value="lose">LOSE</option>
                                                            </select>
                                                        </label>
                                                        <label className="field">
                                                            <span>世界戦闘力</span>
                                                            <input
                                                                type="number"
                                                                inputMode="numeric"
                                                                name="gsp"
                                                                value={editForm.gsp}
                                                                onChange={handleEditChange}
                                                                className={`input ${editGspWarning ? 'has-warning' : ''}`}
                                                            />
                                                        </label>
                                                        <label className="field">
                                                            <span>ステージ</span>
                                                            <select className="select" name="stage" value={editForm.stage} onChange={handleEditChange}>
                                                                <option value="戦場タイプ">戦場タイプ</option>
                                                                <option value="終点タイプ">終点タイプ</option>
                                                                <option value="その他">その他</option>
                                                            </select>
                                                        </label>
                                                    </div>
                                                    {editGspWarning && (
                                                        <div className="gsp-warning">
                                                            <AlertTriangle size={18} className="gsp-warning__icon" />
                                                            <div className="gsp-warning__body">
                                                                <span>{describeGspWarning(editGspWarning)}</span>
                                                                {editGspWarning.suggestion && (
                                                                    <button
                                                                        type="button"
                                                                        className="gsp-warning__fix"
                                                                        onClick={() => setEditForm(prev => ({ ...prev, gsp: String(editGspWarning.suggestion) }))}
                                                                    >
                                                                        {editGspWarning.suggestion.toLocaleString()} に直す
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}

                                                    <label className="field">
                                                        <span>自分の撃墜技（カンマ区切り）</span>
                                                        <input className="input" type="text" name="myKillMoves" value={editForm.myKillMoves} onChange={handleEditChange} />
                                                    </label>
                                                    <label className="field">
                                                        <span>相手の撃墜技（カンマ区切り）</span>
                                                        <input className="input" type="text" name="opponentKillMoves" value={editForm.opponentKillMoves} onChange={handleEditChange} />
                                                    </label>
                                                    <label className="field">
                                                        <span>メモ</span>
                                                        <textarea className="input" name="notes" value={editForm.notes} onChange={handleEditChange} rows="2" />
                                                    </label>
                                                    <div className="match-edit__actions">
                                                        <button onClick={handleSaveEdit} className="btn btn--primary">保存</button>
                                                        <button onClick={handleCancelEdit} className="btn btn--ghost">キャンセル</button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <>
                                                    <div className="match__top">
                                                        <span className="match__result">{isWin ? 'WIN' : 'LOSE'}</span>
                                                        <div className="match__vs">
                                                            <img src={myFighter?.imageUrl} alt={myFighter?.name} onError={(e) => e.target.style.display = 'none'} />
                                                            <span className="match__x">vs</span>
                                                            <img src={opponent?.imageUrl} alt={opponent?.name} onError={(e) => e.target.style.display = 'none'} />
                                                            <span className="match__opp">{opponent?.name}</span>
                                                        </div>

                                                        {match.gsp && (
                                                            <div className="match__gsp">
                                                                <b>{match.gsp.toLocaleString()}</b>
                                                                {delta ? (
                                                                    <span className={delta > 0 ? 'is-win' : 'is-lose'}>
                                                                        {delta > 0 ? '+' : '−'}{Math.abs(delta).toLocaleString()}
                                                                    </span>
                                                                ) : null}
                                                            </div>
                                                        )}

                                                        <div className="match__actions">
                                                            <button onClick={() => handleEditClick(match)} title="編集" aria-label="編集">
                                                                <Edit2 size={17} />
                                                            </button>
                                                            <button className="is-danger" onClick={() => handleRemove(match, opponent?.name)} title="削除" aria-label="削除">
                                                                <Trash2 size={17} />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    <div className="match__meta">
                                                        <span>{date.getFullYear()}/{date.getMonth() + 1}/{date.getDate()} {String(date.getHours()).padStart(2, '0')}:{String(date.getMinutes()).padStart(2, '0')}</span>
                                                        {match.rules && (
                                                            <span>{['タイム制', '体力制'].includes(match.rules.stock) ? match.rules.stock : `${match.rules.stock} ストック`} / {match.rules.time}:00 {match.rules.stage && `/ ${match.rules.stage}`}</span>
                                                        )}
                                                        {(match.myKillMoves?.length > 0 || match.killMove) && (
                                                            <span className="match__kos">
                                                                <em>自KO</em>
                                                                {(match.myKillMoves || [match.killMove]).filter(Boolean).map((m, i) => (
                                                                    <span key={`my-${i}`} className="ko-chip is-mine">{m}</span>
                                                                ))}
                                                            </span>
                                                        )}
                                                        {match.opponentKillMoves?.length > 0 && (
                                                            <span className="match__kos">
                                                                <em>被KO</em>
                                                                {match.opponentKillMoves.map((m, i) => (
                                                                    <span key={`opp-${i}`} className="ko-chip is-opponent">{m}</span>
                                                                ))}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {match.notes && (
                                                        <div className="history-note">{match.notes}</div>
                                                    )}
                                                </>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
