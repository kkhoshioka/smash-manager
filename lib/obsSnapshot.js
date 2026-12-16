// OBS overlay polls the cloud often, so it reads a small separate key instead of
// the full user blob (which holds every match with kill moves, rules, notes...).
// The snapshot keeps only what ObsOverlay.jsx needs: the current fighter's recent
// matches (few fields), per-opponent win totals and best GSP over all matches,
// plus the prefs it displays.

const STREAK_CAP_NOTE = '追加された700試合';
const RECENT_LIMIT = 150;

export const obsKey = (userId) => `smash_obs_${userId}`;

export function buildObsSnapshot(data) {
    const prefs = (data && data.prefs) || {};
    const myFighter = prefs.lastMyFighter || null;
    const history = Array.isArray(data && data.history) ? data.history : [];

    const mine = history
        .filter((m) => m && (!myFighter || m.myFighter === myFighter))
        .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Totals over every match, so the overlay doesn't need the whole history
    const opponentStats = {};
    let highestGsp = 0;
    for (const m of mine) {
        if (m.gsp && m.gsp > highestGsp) highestGsp = m.gsp;
        if (!m.opponentFighter) continue;
        const s = opponentStats[m.opponentFighter] || (opponentStats[m.opponentFighter] = { wins: 0, total: 0 });
        s.total++;
        if (m.result === 'win') s.wins++;
    }

    // Recent matches only: enough for today's record, the streak and the last 3
    const matches = mine
        .slice(0, RECENT_LIMIT)
        .map((m) => {
            const slim = {
                myFighter: m.myFighter,
                opponentFighter: m.opponentFighter,
                result: m.result,
                timestamp: m.timestamp,
            };
            if (m.gsp) slim.gsp = m.gsp;
            if (typeof m.notes === 'string' && m.notes.includes(STREAK_CAP_NOTE)) slim.notes = STREAK_CAP_NOTE;
            return slim;
        });

    return {
        history: matches,
        opponentStats,
        highestGsp: highestGsp || null,
        prefs: {
            lastMyFighter: myFighter,
            fighterGsp: myFighter && prefs.fighterGsp ? { [myFighter]: prefs.fighterGsp[myFighter] } : {},
            currentOpponentForObs: prefs.currentOpponentForObs || null,
        },
    };
}
