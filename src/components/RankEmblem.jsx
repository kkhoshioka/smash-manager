import React from 'react';

/**
 * 段位のエンブレム（六角形のバッジ）。
 * 色は data-tier で決まる。rank が無いときは無色の「–」を出す。
 */
export default function RankEmblem({ rank, size = 'md' }) {
    return (
        <div className={`emblem emblem--${size}`} data-tier={rank?.tier || 'none'} aria-hidden="true">
            <div className="emblem__core">
                <span className="emblem__num">{rank ? rank.dan : '–'}</span>
                {rank && <span className="emblem__unit">{rank.unit}</span>}
            </div>
        </div>
    );
}
