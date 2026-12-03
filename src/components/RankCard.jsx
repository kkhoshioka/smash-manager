import React from 'react';
import { ChevronsUp, Crown } from 'lucide-react';
import RankEmblem from './RankEmblem';
import { getRankInfo, rankFullName } from '../data/gspRanks';
import { vipBorder, formatCheckedAt } from '../data/vipBorder';

/**
 * 現在の世界戦闘力と段位、次の段位までの距離を見せるカード。
 * gsp が未設定のときは、VIPボーダーの数値だけを出す。
 *
 * @param {'full'|'compact'} variant  compact は段位名とバーだけ
 */
export default function RankCard({ gsp, variant = 'full' }) {
    const info = getRankInfo(gsp);
    const borderText = `${vipBorder.border.toLocaleString()}（${formatCheckedAt()}時点）`;

    if (!info) {
        return (
            <div className={`rankcard rankcard--${variant} is-empty`} data-tier="none">
                <RankEmblem size={variant === 'compact' ? 'sm' : 'md'} />
                <div className="rankcard__main">
                    <span className="rankcard__eyebrow">段位</span>
                    <span className="rankcard__empty">戦闘力を記録すると、段位が出ます</span>
                    <span className="rankcard__border">VIPボーダー {borderText}</span>
                </div>
            </div>
        );
    }

    const { rank, next, toNext, progress, isVip, borderDiff } = info;

    return (
        <div className={`rankcard rankcard--${variant}`} data-tier={rank.tier}>
            <RankEmblem rank={rank} size={variant === 'compact' ? 'sm' : 'md'} />

            <div className="rankcard__main">
                <span className="rankcard__eyebrow">
                    {isVip && <Crown size={13} />}
                    {rank.dan}{rank.unit === '段' ? '段' : `段${rank.unit}`}
                </span>
                <span className="rankcard__name">
                    {rank.name}
                    {rank.note && <small>{rank.tier === 'god' ? `(${rank.note})` : rank.note}</small>}
                </span>
                <span className="rankcard__gsp">{gsp.toLocaleString()}</span>
            </div>

            <div className="rankcard__progress">
                <div className="rankcard__track" title={`${Math.round(progress * 100)}%`}>
                    <div className="rankcard__fill" style={{ width: `${Math.max(2, Math.round(progress * 100))}%` }} />
                </div>
                <div className="rankcard__foot">
                    {next ? (
                        <>
                            <span className="rankcard__next">
                                <ChevronsUp size={14} /> 次は <strong>{rankFullName(next)}</strong>
                            </span>
                            <span className="rankcard__remain">あと <strong>{toNext.toLocaleString()}</strong></span>
                        </>
                    ) : (
                        <span className="rankcard__next"><Crown size={14} /> 最高段位に到達しています</span>
                    )}
                </div>
                {variant === 'full' && (
                    <div className="rankcard__border" title={`${vipBorder.sourceName} の推定値`}>
                        VIPボーダー {borderText}
                        <strong className={borderDiff >= 0 ? 'is-up' : 'is-down'}>
                            {borderDiff >= 0 ? `+${borderDiff.toLocaleString()}` : `あと ${(-borderDiff).toLocaleString()}`}
                        </strong>
                    </div>
                )}
            </div>
        </div>
    );
}
