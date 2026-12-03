import vipBorderData from './vipBorder.json';

/**
 * 世界戦闘力の「段位」。
 *
 * クマメイト (kumamate.net/vip) が独自に定義しているもので、公式の指標ではない。
 * 各段位の下限は「VIPボーダー × 段位指数」で決まる（端数切り捨て）。
 * ボーダーは vipBorder.json を定期実行のタスクが更新するので、段位の数値も
 * それに合わせて自動で動く。段位指数そのものは 2020年9月から変わっていない。
 *
 * tier は見た目（色）のまとまり。
 */
const DEFS = [
    // [段位, 単位, 名称, 補足, 段位指数, tier]
    ['0', '段', '未VIP発射台', '', 0, 'chaos'],
    ['1', '段', '未VIPカオス', '下', 0.1, 'chaos'],
    ['2', '段', '未VIPカオス', '中', 0.2, 'chaos'],
    ['3', '段', '未VIPカオス', '上', 0.3, 'chaos'],
    ['4', '段', 'VIPに向けた発射台', '', 0.4, 'chaos'],
    ['5', '段', '未VIP修行ゾーン', '下', 0.5, 'training'],
    ['6', '段', '未VIP修行ゾーン', '中', 0.6, 'training'],
    ['7', '段', '未VIP修行ゾーン', '上', 0.7, 'training'],
    ['8', '段', 'VIPの階段登る', '', 0.8, 'climb'],
    ['9', '段', 'VIPまでラストスパート', '', 0.9, 'climb'],
    ['9', 'の2', 'VIPまであと2-3勝！', '', 0.979, 'climb'],
    ['10', '段', 'VIP到達！', '', 1, 'vip'],
    ['11', '段', 'VIP入りたて', '', 1.011, 'vip'],
    ['12', '段', 'VIP不安定層', '', 1.039, 'vip'],
    ['13', '段', '一人前VIP', '', 1.046, 'vip'],
    ['14', '段', 'VIP街道爆進', '', 1.054, 'vip'],
    ['15', '段', '魔境まであと2-3勝', '', 1.076, 'gate'],
    ['16', '段', '魔境Lv.1', '魔境到達！', 1.081, 'makyo'],
    ['17', '段', '魔境Lv.2', '', 1.084, 'makyo'],
    ['18', '段', '魔境Lv.3', '魔境街道', 1.087, 'makyo'],
    ['19', '段', '魔境Lv.4', '', 1.09, 'makyo'],
    ['20', '段', '魔境Lv.5', 'トップオブザ魔境', 1.093, 'makyo'],
    ['21', '段', '魔境卒業', '', 1.095, 'legend'],
    ['22', '段', '地元最強', '', 1.097, 'legend'],
    ['23', '段', '宇宙最強', '', 1.099, 'legend'],
    ['24', 'I', '神', '1', 1.101, 'god'],
    ['24', 'II', '神', '2', 1.1023, 'god'],
    ['24', 'III', '神', '3', 1.1036, 'god'],
    ['25', '段', '桜井', '', 1.105, 'sakurai']
];

export const RANK_DEFS = DEFS.map(([dan, unit, name, note, coef, tier], index) => ({
    index, dan, unit, name, note, coef, tier
}));

/** tier ごとの見出し（段位表の区切りに使う） */
export const TIER_LABELS = {
    chaos: '未VIP',
    training: '修行ゾーン',
    climb: 'VIP目前',
    vip: 'VIP',
    gate: '魔境目前',
    makyo: '魔境',
    legend: '魔境の先',
    god: '神',
    sakurai: '頂点'
};

/**
 * tier の代表色。グラフの線など、CSS が届かない場所で使う。
 * styles.css の [data-tier] の --rank と揃えておくこと。
 */
export const TIER_COLORS = {
    chaos: '#8b97b0',
    training: '#34d8a6',
    climb: '#4db8ff',
    vip: '#ffc93c',
    gate: '#ff8f3c',
    makyo: '#c06bff',
    legend: '#ff4f7b',
    god: '#fff1b8',
    sakurai: '#ff9fce'
};

export const rankSource = {
    name: vipBorderData.sourceName,
    url: vipBorderData.sourceUrl
};

/** 段位ごとの下限値を付けた一覧（低い順） */
export function buildRanks(border = vipBorderData.border) {
    return RANK_DEFS.map(r => ({ ...r, threshold: Math.floor(border * r.coef) }));
}

/** 「神 (1)」「魔境Lv.1」など、補足つきの表示名 */
export function rankFullName(rank) {
    if (!rank) return '';
    if (rank.tier === 'god') return `${rank.name}(${rank.note})`;
    if (rank.name === '未VIPカオス' || rank.name === '未VIP修行ゾーン') return `${rank.name}（${rank.note}）`;
    return rank.name;
}

/**
 * 戦闘力がどの段位にあたるかを返す。
 * gsp が無いときは null。
 */
export function getRankInfo(gsp, border = vipBorderData.border) {
    if (!gsp || !border) return null;

    const ranks = buildRanks(border);
    let index = 0;
    for (let i = 0; i < ranks.length; i++) {
        if (gsp >= ranks[i].threshold) index = i;
    }

    const rank = ranks[index];
    const next = ranks[index + 1] || null;
    const span = next ? next.threshold - rank.threshold : 0;

    return {
        gsp,
        border,
        ranks,
        index,
        rank,
        next,
        /** 次の段位までの残り（最上位は 0） */
        toNext: next ? next.threshold - gsp : 0,
        /** 今の段位の中での進み具合 0〜1 */
        progress: next && span > 0 ? Math.max(0, Math.min(1, (gsp - rank.threshold) / span)) : 1,
        isVip: rank.coef >= 1,
        /** ボーダーとの差（プラスなら到達済み） */
        borderDiff: gsp - border
    };
}
