import { useEffect } from 'react';

/**
 * 今の段位に合わせて、アプリ全体のアクセント色を切り替える。
 * <html data-tier="vip"> のように付けておくと、CSS 側の --rank 系の変数が変わる。
 * 段位が分からない（戦闘力が未記録の）ときは、最後に付けた色のままにする。
 */
export function useRankTheme(tier) {
    useEffect(() => {
        if (tier) document.documentElement.dataset.tier = tier;
    }, [tier]);
}
