import React, { useMemo, useRef, useState } from 'react';
import { Crown, MapPin, Star, ExternalLink, Check, ChevronsUp, LocateFixed } from 'lucide-react';
import { useMatchHistory } from '../hooks/useMatchHistory';
import { fighters } from '../data/fighters';
import { vipBorder, formatCheckedAt, getLatestGsp } from '../data/vipBorder';
import { getRankInfo, buildRanks, rankFullName, TIER_LABELS } from '../data/gspRanks';
import { useRankTheme } from '../hooks/useRankTheme';
import RankEmblem from './RankEmblem';
import VipPlan from './VipPlan';

/**
 * 段位のページ。
 * いまの段位・次の段位までの距離と、全段位の一覧（どこにいるか）を見せる。
 */
export default function RankPage() {
    const { history, prefs } = useMatchHistory();

    /** 戦闘力が分かっているファイター（高い順）。history は新しい順 */
    const myFighters = useMemo(() => {
        const ids = new Set([
            ...history.map(m => m.myFighter),
            ...Object.keys(prefs.fighterGsp || {})
        ]);
        const peaks = {};
        history.forEach(m => {
            if (m.myFighter && m.gsp && (!peaks[m.myFighter] || m.gsp > peaks[m.myFighter])) peaks[m.myFighter] = m.gsp;
        });

        return [...ids]
            .map(id => {
                const fighter = fighters.find(f => f.id === id);
                const gsp = getLatestGsp(id, prefs, history);
                if (!fighter || !gsp) return null;
                return { fighter, gsp, peak: Math.max(peaks[id] || 0, gsp), info: getRankInfo(gsp) };
            })
            .filter(Boolean)
            .sort((a, b) => b.gsp - a.gsp);
    }, [history, prefs]);

    const [selectedId, setSelectedId] = useState(prefs.lastMyFighter || null);
    const selected = myFighters.find(f => f.fighter.id === selectedId) || myFighters[0] || null;

    const info = selected?.info || null;
    const peakInfo = useMemo(() => getRankInfo(selected?.peak), [selected]);
    useRankTheme(info?.rank.tier);

    const fighterHistory = useMemo(
        () => (selected ? history.filter(m => m.myFighter === selected.fighter.id) : []),
        [history, selected]
    );

    /** 上が高い段位になるように並べた一覧 */
    const ladder = useMemo(() => [...buildRanks()].reverse(), []);

    const currentRowRef = useRef(null);
    const scrollToCurrent = () => {
        currentRowRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    return (
        <div className="rankpage">

            {/* ── いまの段位 ── */}
            <section className="rank-hero" data-tier={info?.rank.tier || 'none'}>
                <div className="rank-hero__glow" aria-hidden="true" />
                {info ? (
                    <>
                        <div className="rank-hero__top">
                            <RankEmblem rank={info.rank} size="xl" />
                            <div className="rank-hero__id">
                                <span className="eyebrow">
                                    {info.isVip && <Crown size={13} />}
                                    {selected.fighter.name} の段位
                                </span>
                                <span className="rank-hero__name">
                                    {info.rank.name}
                                    {info.rank.note && <small>{info.rank.tier === 'god' ? `(${info.rank.note})` : info.rank.note}</small>}
                                </span>
                                <span className="rank-hero__gsp">{selected.gsp.toLocaleString()}</span>
                            </div>
                        </div>

                        <div className="rank-hero__progress">
                            <div className="rankcard__track rankcard__track--lg">
                                <div className="rankcard__fill" style={{ width: `${Math.max(2, Math.round(info.progress * 100))}%` }} />
                            </div>
                            <div className="rankcard__foot">
                                {info.next ? (
                                    <>
                                        <span className="rankcard__next">
                                            <ChevronsUp size={14} /> 次は <strong>{rankFullName(info.next)}</strong>
                                            （{info.next.threshold.toLocaleString()}）
                                        </span>
                                        <span className="rankcard__remain">あと <strong>{info.toNext.toLocaleString()}</strong></span>
                                    </>
                                ) : (
                                    <span className="rankcard__next"><Crown size={14} /> 最高段位に到達しています</span>
                                )}
                            </div>
                        </div>

                        <div className="rank-hero__stats">
                            <div className="rank-stat">
                                <span className="rank-stat__label"><Star size={13} /> 自己最高</span>
                                <span className="rank-stat__value">{selected.peak.toLocaleString()}</span>
                                <span className="rank-stat__sub">{rankFullName(peakInfo?.rank)}</span>
                            </div>
                            <div className="rank-stat">
                                <span className="rank-stat__label"><Crown size={13} /> VIPボーダー</span>
                                <span className="rank-stat__value">{vipBorder.border.toLocaleString()}</span>
                                <span className={`rank-stat__sub ${info.borderDiff >= 0 ? 'is-up' : 'is-down'}`}>
                                    {info.borderDiff >= 0
                                        ? `+${info.borderDiff.toLocaleString()} 上`
                                        : `あと ${(-info.borderDiff).toLocaleString()}`}
                                </span>
                            </div>
                        </div>
                    </>
                ) : (
                    <div className="rank-hero__empty">
                        <RankEmblem size="xl" />
                        <p>
                            まだ世界戦闘力の記録がありません。<br />
                            「記録」タブで試合後の戦闘力を入れると、ここに段位が出ます。
                        </p>
                    </div>
                )}
            </section>

            {/* ── ファイターの切り替え ── */}
            {myFighters.length > 1 && (
                <section className="card">
                    <h2 className="card__title">マイファイター</h2>
                    <div className="myfighters">
                        {myFighters.map(f => (
                            <button
                                key={f.fighter.id}
                                className={`myfighter ${selected?.fighter.id === f.fighter.id ? 'is-active' : ''}`}
                                data-tier={f.info.rank.tier}
                                onClick={() => setSelectedId(f.fighter.id)}
                            >
                                <img src={f.fighter.imageUrl} alt="" onError={(e) => e.target.style.display = 'none'} />
                                <span className="myfighter__text">
                                    <span className="myfighter__name">{f.fighter.name}</span>
                                    <span className="myfighter__rank">{rankFullName(f.info.rank)}</span>
                                </span>
                                <span className="myfighter__gsp">{f.gsp.toLocaleString()}</span>
                            </button>
                        ))}
                    </div>
                </section>
            )}

            {selected && <VipPlan history={fighterHistory} />}

            {/* ── 段位表 ── */}
            <section className="card ladder-card">
                <div className="card__head">
                    <h2 className="card__title">段位表</h2>
                    {info && (
                        <button className="btn btn--ghost btn--sm" onClick={scrollToCurrent}>
                            <LocateFixed size={15} /> 現在地へ
                        </button>
                    )}
                </div>

                <ol className="ladder">
                    {ladder.map((rank, i) => {
                        const isCurrent = info?.rank.index === rank.index;
                        const isPeak = peakInfo?.rank.index === rank.index && !isCurrent;
                        const cleared = info ? info.rank.index > rank.index : false;
                        const startsTier = i === 0 || ladder[i - 1].tier !== rank.tier;
                        const gap = info ? rank.threshold - info.gsp : null;

                        return (
                            <React.Fragment key={rank.index}>
                                {startsTier && (
                                    <li className="ladder__tier" data-tier={rank.tier}>
                                        <span>{TIER_LABELS[rank.tier]}</span>
                                    </li>
                                )}
                                <li
                                    ref={isCurrent ? currentRowRef : null}
                                    className={`ladder__row ${isCurrent ? 'is-current' : ''} ${cleared ? 'is-cleared' : ''} ${isPeak ? 'is-peak' : ''}`}
                                    data-tier={rank.tier}
                                >
                                    <RankEmblem rank={rank} size="xs" />
                                    <div className="ladder__name">
                                        <span>
                                            {rank.name}
                                            {rank.note && <small>{rank.tier === 'god' ? `(${rank.note})` : rank.note}</small>}
                                        </span>
                                        {isCurrent && <em className="ladder__tag is-current"><MapPin size={11} /> 現在地</em>}
                                        {isPeak && <em className="ladder__tag"><Star size={11} /> 自己最高</em>}
                                    </div>
                                    <div className="ladder__value">
                                        <span className="ladder__threshold">{rank.threshold.toLocaleString()}〜</span>
                                        {isCurrent ? (
                                            <span className="ladder__gap is-current">{Math.round(info.progress * 100)}%</span>
                                        ) : cleared ? (
                                            <span className="ladder__gap is-cleared"><Check size={12} /> 突破</span>
                                        ) : gap !== null ? (
                                            <span className="ladder__gap">あと {gap.toLocaleString()}</span>
                                        ) : null}
                                    </div>
                                    {isCurrent && (
                                        <div className="ladder__progress">
                                            <div style={{ width: `${Math.max(2, Math.round(info.progress * 100))}%` }} />
                                        </div>
                                    )}
                                </li>
                            </React.Fragment>
                        );
                    })}
                </ol>

                <p className="card__note">
                    段位は
                    <a href={vipBorder.sourceUrl} target="_blank" rel="noreferrer">
                        {vipBorder.sourceName} <ExternalLink size={12} />
                    </a>
                    が独自に定義しているもので、任天堂の公式な指標ではありません。
                    各段位の数値は「VIPボーダーの推定値 × 段位ごとの係数」で、
                    ボーダー（{vipBorder.border.toLocaleString()}／{formatCheckedAt()}時点）が更新されると一緒に動きます。
                </p>
            </section>
        </div>
    );
}
