import jwt from 'jsonwebtoken';
import { getJwtSecret } from '../lib/jwtSecret.js';
import { buildObsSnapshot, obsKey } from '../lib/obsSnapshot.js';

export default async function handler(req, res) {
    // CORS headers
    res.setHeader('Access-Control-Allow-Credentials', true)
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization')
    res.setHeader('Cache-Control', 'no-store')

    if (req.method === 'OPTIONS') {
        res.status(200).end()
        return
    }

    if (req.method !== 'GET') {
        return res.status(405).json({ error: 'Method not allowed' })
    }

    let targetUserId = null;

    // Check if called by OBS
    if (req.query.obsId) {
        targetUserId = req.query.obsId;
    } else {
        // Otherwise require JWT
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({ error: '認証が必要です。ログインし直してください。' });
        }

        const token = authHeader.split(' ')[1];
        try {
            const jwtSecret = getJwtSecret();
            const decoded = jwt.verify(token, jwtSecret);
            targetUserId = decoded.userId;
        } catch (err) {
            return res.status(401).json({ error: 'トークンが無効または期限切れです。ログインし直してください。' });
        }
    }

    if (!targetUserId) {
        return res.status(400).json({ error: 'ユーザーIDが指定されていません。' });
    }

    const kvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL
    const kvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN

    if (!kvUrl || !kvToken) {
        return res.status(500).json({ error: 'Database is not configured.' })
    }

    // OBS overlay polls often: serve the small snapshot key (lib/obsSnapshot.js).
    // If it doesn't exist yet (no save since this change), build it once from the
    // full data and store it, so later polls stay small.
    if (req.query.obsId) {
        try {
            const kvGet = async (key) => {
                const r = await fetch(`${kvUrl}/get/${key}`, { headers: { Authorization: `Bearer ${kvToken}` } })
                if (!r.ok) throw new Error(`KV API responded with status ${r.status}`)
                let v = (await r.json()).result
                if (typeof v === 'string') { try { v = JSON.parse(v) } catch { v = null } }
                return v
            }
            let snapshot = await kvGet(obsKey(targetUserId))
            if (!snapshot) {
                const full = await kvGet(`smash_data_${targetUserId}`)
                if (full) {
                    snapshot = buildObsSnapshot(full)
                    await fetch(`${kvUrl}/set/${obsKey(targetUserId)}`, {
                        method: 'POST',
                        headers: { Authorization: `Bearer ${kvToken}`, 'Content-Type': 'application/json' },
                        body: JSON.stringify(snapshot),
                    })
                }
            }
            return res.status(200).json({ success: true, data: snapshot || null })
        } catch (error) {
            console.error('KV OBS Load Error:', error)
            return res.status(500).json({ error: 'Failed to load data' })
        }
    }

    try {
        const url = `${kvUrl}/get/smash_data_${targetUserId}`
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                Authorization: `Bearer ${kvToken}`,
            },
        })

        if (!response.ok) {
            throw new Error(`KV API responded with status ${response.status}`)
        }

        const json = await response.json()
        let parsedData = json.result

        if (typeof parsedData === 'string') {
            try {
                parsedData = JSON.parse(parsedData)
            } catch (e) {
                // Ignore parse error
            }
        }

        return res.status(200).json({ success: true, data: parsedData })
    } catch (error) {
        console.error('KV Load Error:', error)
        return res.status(500).json({ error: 'Failed to load data' })
    }
}
