import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { useMatchHistory } from '../hooks/useMatchHistory';
import { fighters } from '../data/fighters';
import { Crown, Skull, Search, Crosshair, Flame, AlertTriangle, Repeat, X, Check, ChevronsUp } from 'lucide-react';
import RankCard from './RankCard';
import RankEmblem from './RankEmblem';
import FighterHoverCard from './FighterHoverCard';
import KillMoveChips from './KillMoveChips';
import { countsToList, rankMoves } from '../data/killMoves';
import { getLatestGsp } from '../data/vipBorder';
import { checkGsp, checkResultMismatch, describeGspWarning } from '../data/gspCheck';
import { getRankInfo, rankFullName } from '../data/gspRanks';
import { useRankTheme } from '../hooks/useRankTheme';

/** マウスで操作する端末かどうか。スマホで検索欄に自動フォーカスすると毎回キーボードが出て邪魔になる */
const HAS_FINE_POINTER = typeof window !== 'undefined' && window.matchMedia?.('(pointer: fine)').matches;

/** PC では検索欄にカーソルを入れておく。ただし、そのせいで画面が勝手にスクロールしないようにする */
const focusWithoutScroll = (el) => {
    if (el && HAS_FINE_POINTER) el.focus({ preventScroll: true });
};

/** ルールの選択肢を横並びのボタンで選ぶ */
function Segmented({ label, value, options, onChange }) {
    return (
        <div className="seg">
            <span className="seg__label">{label}</span>
            <div className="seg__options" role="group" aria-label={label}>
                {options.map(o => (
                    <button
                        type="button"
                        key={o.value}
                        className={`seg__btn ${value === o.value ? 'is-on' : ''}`}
                        aria-pressed={value === o.value}
                        onClick={() => onChange(o.value)}
                    >
                        {o.label}
                    </button>
                ))}
            </div>
        </div>
    );
}


/**
 * ファイター選択グリッド。
 *
 * MatchLogger の中で定義するとレンダーごとに別のコンポーネント型になり、
 * ホバーで state が変わるたびにグリッド全体（86体ぶんの img）が
 * 作り直されてしまうため、モジュールスコープに置いている。
 */
function FighterGrid({
    fighters: gridFighters,
    frequentOpponents,
    fighterSearch,
    onSelect,
    selectedId,
    showRecent = false,
    mode = 'opponent',
    onIconEnter,
    onIconLeave,
    hoveredFighter,
    matchupByOpponent,
    statsByMyFighter,
    myFighterName
}) {
    const handleImgError = (e, f) => {
        e.target.style.display = 'none';
        e.target.parentElement.textContent = f.name.substring(0, 2);
    };

    /** 相手として選ぶときは、対面の勝率を小さな色バーで添える（3戦以上ある相手だけ） */
    const tile = (f, hot) => {
        const record = mode === 'opponent' ? matchupByOpponent[f.id] : null;
        const tone = record && record.total >= 3 ? (record.winRate >= 50 ? 'is-good' : 'is-bad') : '';
        return (
            <button
                key={hot ? `freq-${f.id}` : f.id}
                className={`fighter-tile ${selectedId === f.id ? 'is-selected' : ''} ${hot ? 'is-hot' : ''} ${tone}`}
                onClick={() => onSelect(f)}
                onMouseEnter={(e) => onIconEnter(e, f, mode)}
                onFocus={(e) => onIconEnter(e, f, mode)}
                onBlur={onIconLeave}
                aria-label={f.name}
            >
                <img src={f.imageUrl} alt={f.name} loading="lazy" onError={(e) => handleImgError(e, f)} />
                {hot && <span className="fighter-tile__hot"><Flame size={10} /></span>}
            </button>
        );
    };

    const showHot = showRecent && !fighterSearch && frequentOpponents.length > 0;

    return (
        <div className="fighter-grid" onMouseLeave={onIconLeave}>
            {showHot && frequentOpponents.map(f => tile(f, true))}
            {showHot && <div className="fighter-grid__divider"><span>すべてのファイター</span></div>}

            {gridFighters.map(f => tile(f, false))}

            {gridFighters.length === 0 && (
                <div className="fighter-grid__empty">「{fighterSearch}」に当てはまるファイターはいません</div>
            )}

            {hoveredFighter && (
                <FighterHoverCard
                    info={hoveredFighter}
                    matchup={matchupByOpponent[hoveredFighter.fighter.id]}
                    overall={statsByMyFighter[hoveredFighter.fighter.id]}
                    myFighterName={myFighterName}
                />
            )}
        </div>
    );
}

export default function MatchLogger() {
    const { addMatch, prefs, setPrefs, history } = useMatchHistory();
    const [selectedOpponent, setSelectedOpponent] = useState(null);

    // 記録した直後に出す結果の表示（{ result, delta, rankUp }）
    const [toast, setToast] = useState(null);
    const [gsp, setGsp] = useState('');
    const [notes, setNotes] = useState('');
    const [rules, setRules] = useState(prefs.rules || { stock: 3, time: 7, stage: '戦場タイプ' });
    const [fighterSearch, setFighterSearch] = useState('');

    // { 技名: 本数 }。チップを押した回数で数える
    const [myKillCounts, setMyKillCounts] = useState({});
    const [opponentKillCounts, setOpponentKillCounts] = useState({});

    const [isSelectingMine, setIsSelectingMine] = useState(!prefs.lastMyFighter);
    const myFighterObj = fighters.find(f => f.id === prefs.lastMyFighter);

    useEffect(() => {
        setGsp('');
    }, [prefs.lastMyFighter]);

    // アイコンにカーソルを乗せたときの成績ポップアップ
    const [hoveredFighter, setHoveredFighter] = useState(null);

    const [isEditingMyKillMoves, setIsEditingMyKillMoves] = useState(false);
    const [newCustomKillMove, setNewCustomKillMove] = useState('');

    const handleAddCustomKillMove = () => {
        if (!newCustomKillMove.trim() || !prefs.lastMyFighter) return;
        const currentCustom = prefs.customKillMoves?.[prefs.lastMyFighter] || [];
        if (!currentCustom.includes(newCustomKillMove.trim())) {
            setPrefs(p => ({
                ...p,
                customKillMoves: {
                    ...(p.customKillMoves || {}),
                    [prefs.lastMyFighter]: [...currentCustom, newCustomKillMove.trim()]
                }
            }));
        }
        setNewCustomKillMove('');
    };

    const handleRemoveCustomKillMove = (move) => {
        if (!prefs.lastMyFighter) return;
        const currentCustom = prefs.customKillMoves?.[prefs.lastMyFighter] || [];
        setPrefs(p => ({
            ...p,
            customKillMoves: {
                ...(p.customKillMoves || {}),
                [prefs.lastMyFighter]: currentCustom.filter(m => m !== move)
            }
        }));
    };

    const myCombinedKillMoves = useMemo(() => {
        if (!myFighterObj) return [];
        const defaults = myFighterObj.killMoves || [];
        const customs = prefs.customKillMoves?.[prefs.lastMyFighter] || [];
        return [...new Set([...defaults, ...customs])];
    }, [myFighterObj, prefs.customKillMoves, prefs.lastMyFighter]);

    const opponentCombinedKillMoves = useMemo(() => {
        if (!selectedOpponent) return [];
        const defaults = selectedOpponent.killMoves || [];
        const customs = prefs.customKillMoves?.[selectedOpponent.id] || [];
        return [...new Set([...defaults, ...customs])];
    }, [selectedOpponent, prefs.customKillMoves]);

    /** 自分のファイターで、実際に決めている技の回数 */
    const myMoveFreq = useMemo(() => {
        const f = {};
        history.forEach(m => {
            if (m.myFighter !== prefs.lastMyFighter) return;
            (m.myKillMoves || []).forEach(v => { if (v) f[v] = (f[v] || 0) + 1; });
        });
        return f;
    }, [history, prefs.lastMyFighter]);

    /**
     * この相手にやられている技の回数。
     * 全相手ぶんで代用すると、別キャラの技（クルール戦にDKの技など）が
     * 候補に混ざってしまうので、必ずこの相手の記録だけを使う。
     */
    const opponentMoveFreq = useMemo(() => {
        if (!selectedOpponent) return {};
        const freq = {};
        history.forEach(m => {
            if (m.opponentFighter !== selectedOpponent.id) return;
            (m.opponentKillMoves || []).forEach(v => { if (v) freq[v] = (freq[v] || 0) + 1; });
        });
        return freq;
    }, [history, selectedOpponent]);

    const latestGspPlaceholder = useMemo(() => {
        if (!prefs.lastMyFighter) return "例: 14,000,000";

        // Check if there is an actively saved GSP in preferences
        if (prefs.fighterGsp?.[prefs.lastMyFighter]) {
            return prefs.fighterGsp[prefs.lastMyFighter].toLocaleString();
        }

        // Fallback: newest match with a GSP for this fighter (history is newest-first)
        const recentMatch = history.find(m => m.myFighter === prefs.lastMyFighter && m.gsp);
        if (recentMatch) {
            return recentMatch.gsp.toLocaleString();
        }

        return "例: 14,000,000";
    }, [prefs.lastMyFighter, prefs.fighterGsp, history]);

    /**
     * 前回（直近の記録）の戦闘力。
     * prefs.fighterGsp は入力途中で書き換わるので、比較には履歴の値を使う。
     */
    const previousGsp = useMemo(() => {
        if (!prefs.lastMyFighter) return null;
        const recent = history.find(m => m.myFighter === prefs.lastMyFighter && m.gsp);
        return recent ? recent.gsp : null;
    }, [history, prefs.lastMyFighter]);

    /** 入力された戦闘力が前回から離れすぎていないか */
    const gspWarning = useMemo(() => checkGsp(gsp, previousGsp), [gsp, previousGsp]);

    // 入力中はその値を、未入力なら保存済みの最新戦闘力をゲージに使う
    const gaugeGsp = useMemo(() => {
        const typed = gsp ? parseInt(gsp, 10) : null;
        if (typed) return typed;
        return getLatestGsp(prefs.lastMyFighter, prefs, history);
    }, [gsp, prefs, history]);

    // アプリ全体の色を、今の段位に合わせる
    const rankInfo = useMemo(() => getRankInfo(gaugeGsp), [gaugeGsp]);
    useRankTheme(rankInfo?.rank.tier);

    useEffect(() => {
        if (!toast) return undefined;
        const timer = setTimeout(() => setToast(null), toast.rankUp ? 5000 : 2600);
        return () => clearTimeout(timer);
    }, [toast]);

    /** 入力中の戦闘力と前回の差（入力途中の短い値では出さない） */
    const typedGsp = gsp ? parseInt(gsp, 10) : null;
    const gspDelta = typedGsp >= 1000000 && previousGsp ? typedGsp - previousGsp : null;

    const frequentOpponents = useMemo(() => {
        const counts = {};
        history.forEach(m => {
            counts[m.opponentFighter] = (counts[m.opponentFighter] || 0) + 1;
        });
        return Object.entries(counts)
            .sort((a, b) => b[1] - a[1])
            .map(entry => fighters.find(f => f.id === entry[0]))
            .filter(f => f)
            .slice(0, 8);
    }, [history]);

    const filteredFighters = useMemo(() => {
        if (!fighterSearch) return fighters;
        return fighters.filter(f =>
            f.name.includes(fighterSearch) ||
            f.enName.toLowerCase().includes(fighterSearch.toLowerCase())
        );
    }, [fighterSearch]);

    const streakInfo = useMemo(() => {
        if (!prefs.lastMyFighter) return { count: 0, type: null };
        const myFighterHistory = history.filter(m => m.myFighter === prefs.lastMyFighter);
        if (myFighterHistory.length === 0) return { count: 0, type: null };

        const type = myFighterHistory[0].result; // 'win' or 'lose'
        let count = 0;
        for (const m of myFighterHistory) {
            if (m.result === type) {
                count++;
                if (m.notes && m.notes.includes('追加された700試合') && count > 10) {
                    count = 10;
                }
            } else {
                break;
            }
        }
        return { count, type };
    }, [history, prefs.lastMyFighter]);

    /**
     * 使用ファイター視点での、相手ファイター別の対戦成績。
     * ホバー表示のたびに history を走査しないよう、一度だけまとめて作る。
     * history は新しい順なので、recent も新しい順で入る。
     */
    const matchupByOpponent = useMemo(() => {
        const map = {};
        if (!prefs.lastMyFighter) return map;

        history.forEach(m => {
            if (m.myFighter !== prefs.lastMyFighter || !m.opponentFighter) return;
            const entry = map[m.opponentFighter] || (map[m.opponentFighter] = { total: 0, wins: 0, losses: 0, recent: [] });
            entry.total += 1;
            if (m.result === 'win') entry.wins += 1;
            else entry.losses += 1;
            if (entry.recent.length < 5) entry.recent.push(m);
        });

        Object.values(map).forEach(e => {
            e.winRate = e.total > 0 ? Math.round((e.wins / e.total) * 100) : 0;
            // 左が古く右が新しくなるよう並べ替える
            e.recent.reverse();
        });
        return map;
    }, [history, prefs.lastMyFighter]);

    /** 自分のファイター別の通算成績（使用ファイター選択時のホバー用） */
    const statsByMyFighter = useMemo(() => {
        const map = {};
        history.forEach(m => {
            if (!m.myFighter) return;
            const entry = map[m.myFighter] || (map[m.myFighter] = { total: 0, wins: 0, losses: 0, gsp: null });
            entry.total += 1;
            if (m.result === 'win') entry.wins += 1;
            else entry.losses += 1;
            if (entry.gsp === null && m.gsp) entry.gsp = m.gsp;
        });
        Object.entries(map).forEach(([id, e]) => {
            e.winRate = e.total > 0 ? Math.round((e.wins / e.total) * 100) : 0;
            if (!e.gsp && prefs.fighterGsp?.[id]) e.gsp = prefs.fighterGsp[id];
        });
        return map;
    }, [history, prefs.fighterGsp]);

    const matchupStats = useMemo(() => {
        if (!prefs.lastMyFighter || !selectedOpponent) return null;
        const matches = history.filter(m => m.myFighter === prefs.lastMyFighter && m.opponentFighter === selectedOpponent.id);
        const wins = matches.filter(m => m.result === 'win').length;
        const total = matches.length;
        const losses = total - wins;
        const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
        // history は新しい順。slice(-5) だと「最も古い5件」になってしまうので
        // 先頭から5件取り、左が古く右が新しくなるよう反転する。
        const recent = matches.slice(0, 5).reverse();

        return { total, wins, losses, winRate, recent };
    }, [history, prefs.lastMyFighter, selectedOpponent]);

    const saveMatch = (result) => {
        if (!prefs.lastMyFighter) {
            alert('自分のファイターを選択してください');
            setIsSelectingMine(true);
            return;
        }
        if (!selectedOpponent) {
            alert('相手ファイターを選択してください');
            return;
        }

        // 桁の打ち間違いはここで止める（詳細設定を閉じていると警告が見えないため）
        if (gspWarning) {
            const ok = window.confirm(
                `世界戦闘力が ${gspWarning.value.toLocaleString()} になっています。\n` +
                `${describeGspWarning(gspWarning)}\n\n` +
                'このまま記録しますか？'
            );
            if (!ok) return;
        }

        // 戦闘力の上がり下がりと勝敗が逆なら、WIN/LOSE の押し間違いを疑う
        const resultMismatch = checkResultMismatch(gsp, previousGsp, result);
        if (resultMismatch) {
            const ok = window.confirm(
                `${resultMismatch}\n\n` +
                `本当に ${result === 'win' ? 'WIN' : 'LOSE'} で記録しますか？`
            );
            if (!ok) return;
        }

        const finalMyKillMoves = countsToList(myKillCounts);
        const finalOpponentKillMoves = countsToList(opponentKillCounts);

        addMatch({
            myFighter: prefs.lastMyFighter,
            opponentFighter: selectedOpponent.id,
            result,
            gsp: gsp ? parseInt(gsp, 10) : null,
            notes,
            rules,
            myKillMoves: finalMyKillMoves,
            opponentKillMoves: finalOpponentKillMoves
        });

        // 記録できたことと、戦闘力の増減・昇格をその場で知らせる
        const savedGsp = gsp ? parseInt(gsp, 10) : null;
        const before = getRankInfo(previousGsp);
        const after = getRankInfo(savedGsp);
        setToast({
            result,
            opponentName: selectedOpponent.name,
            delta: savedGsp && previousGsp ? savedGsp - previousGsp : null,
            rankUp: before && after && after.index > before.index ? after.rank : null
        });

        // Ensure we save the latest GSP immediately.
        if (gsp) {
            setPrefs(p => ({
                ...p,
                fighterGsp: {
                    ...(p.fighterGsp || {}),
                    [prefs.lastMyFighter]: parseInt(gsp, 10)
                }
            }));
        }

        setSelectedOpponent(null);
        setPrefs(p => ({ ...p, currentOpponentForObs: null }));
        setFighterSearch('');
        // 次の試合をすぐ始められるよう、段位と相手選びが見える位置に戻す
        window.scrollTo({ top: 0, behavior: 'smooth' });
        // Clear input so the updated placeholder shows the new latest GSP
        setGsp('');
        setNotes('');
        setMyKillCounts({});
        setOpponentKillCounts({});
    };

    /**
     * ボタンの位置をグリッド内の座標で拾ってポップアップを出す。
     * position:fixed だと backdrop-filter を持つ祖先が包含ブロックになって
     * ずれるため、グリッド(position:relative)基準の absolute で配置する。
     */
    const handleIconEnter = useCallback((e, fighter, mode) => {
        const btn = e.currentTarget;
        const gridWidth = btn.offsetParent ? btn.offsetParent.offsetWidth : 0;
        const x = btn.offsetLeft + btn.offsetWidth / 2;
        setHoveredFighter({
            fighter,
            mode,
            // 端で見切れないよう左右をクランプする
            x: gridWidth ? Math.min(Math.max(x, 96), gridWidth - 96) : x,
            top: btn.offsetTop,
            bottom: btn.offsetTop + btn.offsetHeight,
            // 上に出すとカード(約130px)が見切れる位置なら下に出す
            below: btn.offsetTop < 140
        });
    }, []);

    const clearHover = useCallback(() => setHoveredFighter(null), []);

    const saveFighterGsp = (value) => {
        if (!prefs.lastMyFighter) return;
        setPrefs(p => ({
            ...p,
            fighterGsp: { ...(p.fighterGsp || {}), [prefs.lastMyFighter]: value }
        }));
    };

    // 相手を選んだら、対面成績が見える位置まで戻す（一覧の下の方で選ぶと、入力欄を通り過ぎてしまうため）
    const opponentSectionRef = useRef(null);
    const selectOpponent = (f) => {
        setSelectedOpponent(f);
        setPrefs(p => ({ ...p, currentOpponentForObs: f.id }));
        setFighterSearch('');
        setHoveredFighter(null);
        requestAnimationFrame(() => {
            opponentSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    };

    const clearOpponent = () => {
        setSelectedOpponent(null);
        setPrefs(p => ({ ...p, currentOpponentForObs: null }));
    };

    const stockMax = typeof rules.stock === 'number' ? rules.stock : 3;
    const streakLevel = streakInfo.count >= 5 ? 'is-hot' : streakInfo.count >= 2 ? 'is-warm' : '';
    const canRecord = !isSelectingMine && !!selectedOpponent;

    const gridProps = {
        fighters: filteredFighters,
        frequentOpponents,
        fighterSearch,
        onIconEnter: handleIconEnter,
        onIconLeave: clearHover,
        hoveredFighter,
        matchupByOpponent,
        statsByMyFighter,
        myFighterName: myFighterObj?.name
    };

    return (
        <div className="log">

            {/* ── 使用ファイターと段位 ── */}
            <section className="hero">
                {isSelectingMine ? (
                    <div className="picker">
                        <div className="picker__head">
                            <h2 className="card__title">使用ファイターを選ぶ</h2>
                            {myFighterObj && (
                                <button className="btn btn--ghost btn--sm" onClick={() => { setIsSelectingMine(false); setFighterSearch(''); }}>
                                    <X size={15} /> やめる
                                </button>
                            )}
                        </div>
                        <div className="search-field">
                            <Search size={18} className="search-icon" />
                            <input
                                type="text"
                                className="search-input"
                                placeholder="ファイターを検索..."
                                value={fighterSearch}
                                onChange={(e) => setFighterSearch(e.target.value)}
                            />
                        </div>
                        <FighterGrid
                            {...gridProps}
                            mode="mine"
                            selectedId={prefs.lastMyFighter}
                            onSelect={(f) => {
                                setPrefs(p => ({ ...p, lastMyFighter: f.id }));
                                setIsSelectingMine(false);
                                setFighterSearch('');
                                setMyKillCounts({});
                            }}
                        />
                    </div>
                ) : (
                    <>
                        <div className="hero__fighter">
                            <div className="hero__portrait">
                                <img src={myFighterObj?.imageUrl} alt={myFighterObj?.name} onError={(e) => e.target.style.display = 'none'} />
                            </div>
                            <div className="hero__id">
                                <span className="eyebrow">使用ファイター</span>
                                <span className="hero__name">{myFighterObj?.name || '未選択'}</span>
                                {streakInfo.count > 0 && (
                                    <span className={`streak streak--${streakInfo.type === 'win' ? 'win' : 'lose'} ${streakLevel}`}>
                                        {streakInfo.type === 'win' ? <Flame size={15} /> : <Skull size={15} />}
                                        <b>{streakInfo.count}</b>{streakInfo.type === 'win' ? '連勝中' : '連敗中'}
                                    </span>
                                )}
                            </div>
                            <button className="btn btn--ghost btn--sm" onClick={() => setIsSelectingMine(true)}>
                                <Repeat size={15} /> 変更
                            </button>
                        </div>

                        <RankCard gsp={gaugeGsp} />
                    </>
                )}
            </section>

            {/* ── 対戦相手 ── */}
            {!isSelectingMine && (
                <section className="card opponent-card" ref={opponentSectionRef}>
                    {selectedOpponent ? (
                        <div className="versus animate-enter">
                            <div className="versus__head">
                                <div className="versus__side is-mine">
                                    <img src={myFighterObj?.imageUrl} alt="" onError={(e) => e.target.style.display = 'none'} />
                                    <span>{myFighterObj?.name}</span>
                                </div>
                                <span className="versus__vs">VS</span>
                                <div className="versus__side is-opponent">
                                    <img src={selectedOpponent.imageUrl} alt="" onError={(e) => e.target.style.display = 'none'} />
                                    <span>{selectedOpponent.name}</span>
                                </div>
                                <button className="btn btn--ghost btn--sm versus__change" onClick={clearOpponent}>
                                    <Repeat size={15} /> 相手を変更
                                </button>
                            </div>

                            {matchupStats && matchupStats.total > 0 ? (
                                <div className="matchup">
                                    <div className="matchup__main">
                                        <span className="matchup__rate" data-tone={matchupStats.winRate >= 50 ? 'good' : 'bad'}>
                                            {matchupStats.winRate}<small>%</small>
                                        </span>
                                        <span className="matchup__record">
                                            過去 {matchupStats.total}戦
                                            <b className="is-win">{matchupStats.wins}勝</b>
                                            <b className="is-lose">{matchupStats.losses}敗</b>
                                        </span>
                                    </div>

                                    {/* 勝敗の比率をそのまま横幅で見せる */}
                                    <div className="matchup-bar" title={`${matchupStats.wins}勝 ${matchupStats.losses}敗`}>
                                        <div className="matchup-bar__win" style={{ width: `${matchupStats.winRate}%` }} />
                                        <div className="matchup-bar__lose" style={{ width: `${100 - matchupStats.winRate}%` }} />
                                    </div>

                                    {matchupStats.recent.length > 0 && (
                                        <div className="matchup-form">
                                            <span className="matchup-form__label">直近{matchupStats.recent.length}戦</span>
                                            <div className="matchup-form__pips">
                                                <span className="matchup-form__edge">古</span>
                                                {matchupStats.recent.map((m, i) => {
                                                    const d = new Date(m.timestamp);
                                                    const isLatest = i === matchupStats.recent.length - 1;
                                                    return (
                                                        <span
                                                            key={i}
                                                            className={`form-pip is-lg ${m.result === 'win' ? 'is-win' : 'is-lose'} ${isLatest ? 'is-latest' : ''}`}
                                                            title={`${d.getMonth() + 1}/${d.getDate()} ${m.result === 'win' ? 'WIN' : 'LOSE'}`}
                                                        >
                                                            {m.result === 'win' ? 'W' : 'L'}
                                                        </span>
                                                    );
                                                })}
                                                <span className="matchup-form__edge is-new">最新</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                <div className="matchup matchup--empty">この組み合わせでの対戦はまだありません。初対戦です！</div>
                            )}
                        </div>
                    ) : (
                        <div className="picker animate-enter">
                            <div className="picker__head">
                                <h2 className="card__title">対戦相手を選ぶ</h2>
                                {frequentOpponents.length > 0 && (
                                    <span className="picker__hint"><Flame size={12} /> はよく当たる相手</span>
                                )}
                            </div>
                            <div className="search-field">
                                <Search size={18} className="search-icon" />
                                <input
                                    type="text"
                                    className="search-input"
                                    placeholder="対戦相手を検索..."
                                    value={fighterSearch}
                                    onChange={(e) => setFighterSearch(e.target.value)}
                                    ref={focusWithoutScroll}
                                />
                            </div>
                            <FighterGrid
                                {...gridProps}
                                showRecent={true}
                                selectedId={null}
                                onSelect={selectOpponent}
                            />
                        </div>
                    )}
                </section>
            )}

            {/* ── 試合の内容 ── */}
            {!isSelectingMine && (
                <div className="log__details">
                    {/* 世界戦闘力 */}
                    <section className="card gsp-entry">
                        <label className="card__title" htmlFor="gsp-input">試合後の世界戦闘力</label>
                        <div className="gsp-entry__row">
                            <input
                                id="gsp-input"
                                type="number"
                                inputMode="numeric"
                                value={gsp}
                                onChange={e => {
                                    setGsp(e.target.value);
                                    // 入力途中の値（"1" や "13" など）で上書きしないよう、
                                    // 戦闘力としてありえる桁数になってから保存する
                                    const typed = parseInt(e.target.value, 10);
                                    if (typed >= 1000000) saveFighterGsp(typed);
                                }}
                                placeholder={latestGspPlaceholder}
                                className={`gsp-input ${gspWarning ? 'has-warning' : ''}`}
                            />
                            {gspDelta !== null && gspDelta !== 0 && !gspWarning && (
                                <span className={`gsp-entry__delta ${gspDelta > 0 ? 'is-up' : 'is-down'}`}>
                                    {gspDelta > 0 ? '+' : '−'}{Math.abs(gspDelta).toLocaleString()}
                                </span>
                            )}
                        </div>
                        <p className="gsp-entry__hint">
                            {previousGsp
                                ? <>前回の記録 <b>{previousGsp.toLocaleString()}</b>。空欄のままでも記録できます。</>
                                : '入力すると、段位と推移グラフに反映されます。'}
                        </p>

                        {gspWarning && (
                            <div className="gsp-warning animate-enter">
                                <AlertTriangle size={18} className="gsp-warning__icon" />
                                <div className="gsp-warning__body">
                                    <span>{describeGspWarning(gspWarning)}</span>
                                    {gspWarning.suggestion && (
                                        <button
                                            type="button"
                                            className="gsp-warning__fix"
                                            onClick={() => {
                                                setGsp(String(gspWarning.suggestion));
                                                saveFighterGsp(gspWarning.suggestion);
                                            }}
                                        >
                                            {gspWarning.suggestion.toLocaleString()} に直す
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}
                    </section>

                    {/* 撃墜技。分析価値の高い「やられた技」を先に置く */}
                    <section className="card killmoves">
                        {selectedOpponent ? (
                            <div className="killmove-panel is-opponent">
                                <div className="killmove-panel__head">
                                    <span className="killmove-panel__title is-opponent">
                                        <Skull size={17} /> 相手に撃墜された技
                                    </span>
                                </div>
                                <KillMoveChips
                                    variant="opponent"
                                    moves={rankMoves(opponentCombinedKillMoves, opponentMoveFreq)}
                                    counts={opponentKillCounts}
                                    onChange={setOpponentKillCounts}
                                    max={stockMax}
                                />
                            </div>
                        ) : (
                            <p className="killmoves__wait"><Skull size={15} /> 相手を選ぶと「撃墜された技」を記録できます</p>
                        )}

                        {myFighterObj && (
                            <div className="killmove-panel is-mine">
                                <div className="killmove-panel__head">
                                    <span className="killmove-panel__title">
                                        <Crosshair size={17} /> 自分が撃墜した技
                                    </span>
                                    <button onClick={() => setIsEditingMyKillMoves(!isEditingMyKillMoves)} className="killmove-panel__edit">
                                        {isEditingMyKillMoves ? '完了' : '技を編集'}
                                    </button>
                                </div>

                                {isEditingMyKillMoves && (
                                    <div className="killmove-editor">
                                        <div className="killmove-editor__label">カスタム撃墜技の追加</div>
                                        <div className="killmove-editor__row">
                                            <input
                                                type="text"
                                                value={newCustomKillMove}
                                                onChange={e => setNewCustomKillMove(e.target.value)}
                                                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCustomKillMove(); } }}
                                                placeholder="新しい撃墜技を入力..."
                                            />
                                            <button onClick={handleAddCustomKillMove}>追加</button>
                                        </div>
                                        {(prefs.customKillMoves?.[prefs.lastMyFighter] || []).length > 0 && (
                                            <div className="killmove-editor__list">
                                                {(prefs.customKillMoves?.[prefs.lastMyFighter] || []).map(m => (
                                                    <span key={m} className="killmove-editor__item">
                                                        {m}
                                                        <button onClick={() => handleRemoveCustomKillMove(m)} aria-label={`${m} を削除`}>×</button>
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}

                                <KillMoveChips
                                    variant="mine"
                                    moves={rankMoves(myCombinedKillMoves, myMoveFreq)}
                                    counts={myKillCounts}
                                    onChange={setMyKillCounts}
                                    max={stockMax}
                                />
                            </div>
                        )}
                    </section>

                    {/* ルールとメモ */}
                    <section className="card rules">
                        <h2 className="card__title">ルール・メモ</h2>
                        <div className="rules__grid">
                            <Segmented
                                label="ストック"
                                value={rules.stock}
                                onChange={v => setRules({ ...rules, stock: v })}
                                options={[
                                    { value: 1, label: '1' },
                                    { value: 2, label: '2' },
                                    { value: 3, label: '3' },
                                    { value: 'タイム制', label: 'タイム' },
                                    { value: '体力制', label: '体力' }
                                ]}
                            />
                            <Segmented
                                label="タイム"
                                value={rules.time}
                                onChange={v => setRules({ ...rules, time: v })}
                                options={[
                                    { value: 3, label: '3:00' },
                                    { value: 5, label: '5:00' },
                                    { value: 7, label: '7:00' }
                                ]}
                            />
                            <Segmented
                                label="ステージ"
                                value={rules.stage || '戦場タイプ'}
                                onChange={v => setRules({ ...rules, stage: v })}
                                options={[
                                    { value: '戦場タイプ', label: '戦場' },
                                    { value: '終点タイプ', label: '終点' },
                                    { value: 'その他', label: 'その他' }
                                ]}
                            />
                        </div>
                        <textarea
                            value={notes}
                            onChange={e => setNotes(e.target.value)}
                            placeholder="メモ：立ち回りの反省点、相手の癖など..."
                            className="notes-input"
                            rows={2}
                        />
                    </section>
                </div>
            )}

            {/* ── 勝敗ボタン（常に画面の下に固定） ── */}
            {!isSelectingMine && (
                <div className={`actionbar ${canRecord ? 'is-ready' : ''}`}>
                    <div className="actionbar__inner">
                        {!canRecord && <span className="actionbar__hint">対戦相手を選ぶと記録できます</span>}
                        <button className="result-btn result-btn--win" onClick={() => saveMatch('win')} disabled={!canRecord}>
                            <Crown size={24} /> WIN
                        </button>
                        <button className="result-btn result-btn--lose" onClick={() => saveMatch('lose')} disabled={!canRecord}>
                            <Skull size={24} /> LOSE
                        </button>
                    </div>
                </div>
            )}

            {/* ── 記録した直後のお知らせ ── */}
            {toast && (
                <div
                    className={`toast toast--${toast.result === 'win' ? 'win' : 'lose'} ${toast.rankUp ? 'is-rankup' : ''}`}
                    data-tier={toast.rankUp?.tier}
                    role="status"
                    onClick={() => setToast(null)}
                >
                    {toast.rankUp ? (
                        <>
                            <RankEmblem rank={toast.rankUp} size="sm" />
                            <div className="toast__body">
                                <span className="toast__eyebrow"><ChevronsUp size={14} /> 昇格！</span>
                                <span className="toast__title">{rankFullName(toast.rankUp)}</span>
                            </div>
                        </>
                    ) : (
                        <>
                            <span className="toast__icon"><Check size={18} /></span>
                            <div className="toast__body">
                                <span className="toast__title">
                                    {toast.result === 'win' ? 'WIN' : 'LOSE'} を記録しました
                                </span>
                                <span className="toast__eyebrow">vs {toast.opponentName}</span>
                            </div>
                        </>
                    )}
                    {toast.delta !== null && toast.delta !== 0 && (
                        <span className={`toast__delta ${toast.delta > 0 ? 'is-up' : 'is-down'}`}>
                            {toast.delta > 0 ? '+' : '−'}{Math.abs(toast.delta).toLocaleString()}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
}
