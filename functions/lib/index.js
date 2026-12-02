"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.commentDelete = exports.commentCreate = exports.opinionEdit = exports.opinionDelete = exports.opinionCreate = exports.manualSync = exports.scheduledSync = exports.trackVisit = exports.manualRestaurantRanking = exports.scheduledRestaurantRanking = exports.restaurantActionApi = exports.restaurantAction = void 0;
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const bcrypt = __importStar(require("bcryptjs"));
const axios_1 = __importDefault(require("axios"));
const crypto_1 = require("crypto");
(0, app_1.initializeApp)();
const db = (0, firestore_1.getFirestore)();
const SEARCH_POINTS = [
    { lat: 37.5208, lng: 126.9401 },
    { lat: 37.5240, lng: 126.9401 },
    { lat: 37.5176, lng: 126.9401 },
    { lat: 37.5208, lng: 126.9450 },
    { lat: 37.5208, lng: 126.9352 },
    { lat: 37.5240, lng: 126.9450 },
    { lat: 37.5240, lng: 126.9352 },
    { lat: 37.5176, lng: 126.9450 },
    { lat: 37.5176, lng: 126.9352 },
];
const CENTER = { lat: 37.5208, lng: 126.9401 };
const PLACE_TYPES = [
    { placeType: 'restaurant', label: '맛집', kakaoCode: 'FD6' },
    { placeType: 'cafe', label: '카페', kakaoCode: 'CE7' },
    { placeType: 'convenience', label: '편의시설', kakaoCode: 'CS2' },
    { placeType: 'attraction', label: '관광명소', kakaoCode: 'AT4' },
];
function calcDistance(lat, lng) {
    const dlat = (lat - CENTER.lat) * 111000;
    const dlng = (lng - CENTER.lng) * 88000;
    return Math.round(Math.sqrt(dlat * dlat + dlng * dlng));
}
function normalizeMainCategory(categoryName = '') {
    if (categoryName.includes('한식'))
        return '한식';
    if (categoryName.includes('중식'))
        return '중식';
    if (categoryName.includes('분식'))
        return '분식';
    if (categoryName.includes('양식'))
        return '양식';
    return '기타';
}
function isExcludedSnackShop(place) {
    return place.category_name?.includes('떡,한과') || place.place_name?.includes('떡집');
}
function isReachablePlace(place) {
    const text = [place.place_name, place.address_name, place.road_address_name].filter(Boolean).join(' ');
    return !isExcludedSnackShop(place) && !place.address_name?.startsWith('서울 동작구') && !text.includes('노량진');
}
async function fetchPagedPlaces(kakaoCode, lat, lng, radius = 500) {
    const REST_KEY = process.env.KAKAO_REST_KEY ?? '';
    const results = [];
    for (let page = 1; page <= 3; page++) {
        try {
            const res = await axios_1.default.get('https://dapi.kakao.com/v2/local/search/category.json', {
                params: { category_group_code: kakaoCode, x: lng, y: lat, radius, page, size: 15, sort: 'distance' },
                headers: { Authorization: `KakaoAK ${REST_KEY}` },
                timeout: 8000,
            });
            results.push(...res.data.documents);
            if (res.data.meta.is_end)
                break;
        }
        catch (e) {
            console.error(`fetchPagedPlaces error code=${kakaoCode} page=${page}`, e);
            break;
        }
        await sleep(200);
    }
    return results;
}
async function fetchPlacePhoto(placeId) {
    try {
        const res = await axios_1.default.get(`https://place.map.kakao.com/${placeId}`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36',
                'Referer': 'https://map.kakao.com/',
            },
            timeout: 6000,
            responseType: 'text',
        });
        const html = String(res.data);
        const image = html.match(/<meta property="og:image" content="([^\"]+)"/)?.[1];
        if (!image || image.includes('staticmap.kakao.com'))
            return null;
        return image.startsWith('//') ? `https:${image}` : image;
    }
    catch {
        return null;
    }
}
function sleep(ms) { return new Promise(resolve => setTimeout(resolve, ms)); }
async function clearPlaces() {
    const snap = await db.collection('places').get();
    for (let i = 0; i < snap.docs.length; i += 450) {
        const batch = db.batch();
        for (const doc of snap.docs.slice(i, i + 450))
            batch.delete(doc.ref);
        await batch.commit();
    }
    return snap.size;
}
async function syncAllPlaces() {
    const REST_KEY = process.env.KAKAO_REST_KEY ?? '';
    if (!REST_KEY)
        throw new Error('KAKAO_REST_KEY secret not configured');
    const deleted = await clearPlaces();
    console.log(`[63map] cleared ${deleted} existing places`);
    const seen = new Set();
    const all = [];
    for (const type of PLACE_TYPES) {
        let typeCount = 0;
        for (const pt of SEARCH_POINTS) {
            const results = await fetchPagedPlaces(type.kakaoCode, pt.lat, pt.lng);
            for (const place of results) {
                const docId = `${type.placeType}_${place.id}`;
                if (!isReachablePlace(place) || seen.has(docId))
                    continue;
                seen.add(docId);
                all.push({ ...place, docId, placeType: type.placeType });
                typeCount += 1;
            }
            await sleep(300);
        }
        console.log(`[63map] ${type.label} ${typeCount} places collected`);
    }
    const BATCH = 100;
    for (let i = 0; i < all.length; i += BATCH) {
        const batch = db.batch();
        const chunk = all.slice(i, i + BATCH);
        for (const place of chunk) {
            const lat = parseFloat(place.y);
            const lng = parseFloat(place.x);
            const photoUrl = await fetchPlacePhoto(place.id);
            await sleep(80);
            const data = {
                id: place.docId,
                kakaoId: place.id,
                name: place.place_name,
                placeType: place.placeType,
                categoryName: place.category_name,
                address: place.address_name,
                roadAddress: place.road_address_name,
                phone: place.phone,
                placeUrl: place.place_url,
                photoUrl,
                lat,
                lng,
                distance: calcDistance(lat, lng),
                isCustom: false,
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            };
            if (place.placeType === 'restaurant') {
                data.mainCategory = normalizeMainCategory(place.category_name);
            }
            batch.set(db.collection('places').doc(place.docId), data);
        }
        await batch.commit();
        console.log(`[63map] places batch ${Math.floor(i / BATCH) + 1} committed`);
    }
    return all.length;
}
const actionHashSalt = (0, params_1.defineSecret)('ACTION_HASH_SALT');
const rankingCallOpts = () => ({ region: 'asia-northeast3', secrets: [actionHashSalt] });
function dayKeyInSeoul(date = new Date()) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}
function userHashFromRequest(req) {
    const raw = req.rawRequest;
    const forwarded = String(raw?.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim();
    const ip = forwarded || String(raw?.ip ?? '');
    const userAgent = String(raw?.headers?.['user-agent'] ?? '').slice(0, 500);
    const salt = actionHashSalt.value() || process.env.ACTION_HASH_SALT || 'map63-local-action-salt';
    return (0, crypto_1.createHash)('sha256').update(ip + '|' + userAgent + '|' + salt).digest('hex');
}
function assertActionType(value) {
    if (value === 'WANT' || value === 'VISITED')
        return value;
    throw new https_1.HttpsError('invalid-argument', 'action_type must be WANT or VISITED');
}
async function assertRestaurantExists(restaurantId) {
    if (!restaurantId || restaurantId.length > 160)
        throw new https_1.HttpsError('invalid-argument', 'restaurantId is required');
    const place = await db.collection('places').doc(restaurantId).get();
    if (place.exists && place.data()?.placeType === 'restaurant')
        return;
    const legacy = await db.collection('restaurants').doc(restaurantId).get();
    if (legacy.exists)
        return;
    throw new https_1.HttpsError('not-found', 'restaurant not found');
}
function normalizeStatsData(restaurantId, data) {
    return {
        restaurant_id: String(data?.restaurant_id ?? restaurantId),
        want_count: Number(data?.want_count ?? 0),
        visited_count: Number(data?.visited_count ?? 0),
        weekly_rank: data?.weekly_rank == null ? null : Number(data.weekly_rank),
        weekly_rank_change: Number(data?.weekly_rank_change ?? 0),
        created_at: data?.created_at,
        updated_at: data?.updated_at,
    };
}
async function recordRestaurantAction(params) {
    await assertRestaurantExists(params.restaurantId);
    const today = dayKeyInSeoul();
    const actionId = [params.restaurantId, params.actionType, params.userHash, today].join('_');
    const actionRef = db.collection('restaurant_actions').doc(actionId);
    const statsRef = db.collection('restaurant_stats').doc(params.restaurantId);
    return db.runTransaction(async (tx) => {
        const existingAction = await tx.get(actionRef);
        const existingStats = await tx.get(statsRef);
        const current = normalizeStatsData(params.restaurantId, existingStats.data());
        if (existingAction.exists) {
            return { duplicate: true, stats: current };
        }
        const now = firestore_1.FieldValue.serverTimestamp();
        tx.create(actionRef, {
            restaurant_id: params.restaurantId,
            user_hash: params.userHash,
            action_type: params.actionType,
            action_day: today,
            created_at: now,
        });
        const next = {
            restaurant_id: params.restaurantId,
            want_count: current.want_count + (params.actionType === 'WANT' ? 1 : 0),
            visited_count: current.visited_count + (params.actionType === 'VISITED' ? 1 : 0),
            weekly_rank: current.weekly_rank,
            weekly_rank_change: current.weekly_rank_change,
            created_at: existingStats.exists ? current.created_at : now,
            updated_at: now,
        };
        tx.set(statsRef, next, { merge: true });
        return { duplicate: false, stats: next };
    });
}
exports.restaurantAction = (0, https_1.onCall)(rankingCallOpts(), async (req) => {
    const data = req.data;
    const restaurantId = String(data.restaurantId || data.restaurant_id || '').trim();
    const actionType = assertActionType(data.actionType || data.action_type);
    const userHash = userHashFromRequest(req);
    return recordRestaurantAction({ restaurantId, actionType, userHash });
});
exports.restaurantActionApi = (0, https_1.onRequest)({ region: 'asia-northeast3', cors: true, secrets: [actionHashSalt] }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'POST only' });
        return;
    }
    try {
        const restaurantId = String(req.body?.restaurantId || req.body?.restaurant_id || '').trim();
        const actionType = assertActionType(req.body?.actionType || req.body?.action_type);
        const raw = { rawRequest: { ip: req.ip, headers: req.headers } };
        const userHash = userHashFromRequest(raw);
        res.json(await recordRestaurantAction({ restaurantId, actionType, userHash }));
    }
    catch (e) {
        console.error('restaurantActionApi error', e);
        res.status(e instanceof https_1.HttpsError ? 400 : 500).json({ error: String(e) });
    }
});
async function getRestaurantIds() {
    const places = await db.collection('places').where('placeType', '==', 'restaurant').get();
    if (!places.empty)
        return places.docs.map(doc => doc.id);
    const restaurants = await db.collection('restaurants').get();
    return restaurants.docs.map(doc => doc.id);
}
function daysAgoInSeoul(days) {
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - days);
    return dayKeyInSeoul(date);
}
async function refreshRestaurantRankings() {
    const restaurantIds = await getRestaurantIds();
    const statsSnap = await db.collection('restaurant_stats').get();
    const previousRank = new Map();
    const stats = new Map();
    statsSnap.docs.forEach(doc => {
        const data = normalizeStatsData(doc.id, doc.data());
        stats.set(doc.id, data);
        if (data.weekly_rank)
            previousRank.set(doc.id, data.weekly_rank);
    });
    const sinceDay = daysAgoInSeoul(6);
    const recentActions = await db.collection('restaurant_actions').where('action_day', '>=', sinceDay).get();
    const weekly = new Map();
    recentActions.docs.forEach(doc => {
        const data = doc.data();
        const restaurantId = String(data.restaurant_id || '');
        if (!restaurantId)
            return;
        const row = weekly.get(restaurantId) || { want: 0, visited: 0 };
        if (data.action_type === 'WANT')
            row.want += 1;
        if (data.action_type === 'VISITED')
            row.visited += 1;
        weekly.set(restaurantId, row);
    });
    const ranked = restaurantIds
        .map(id => {
        const row = weekly.get(id) || { want: 0, visited: 0 };
        return { id, score: row.want + row.visited * 3, visited: row.visited, want: row.want };
    })
        .sort((a, b) => b.score - a.score || b.visited - a.visited || b.want - a.want || a.id.localeCompare(b.id));
    const now = firestore_1.FieldValue.serverTimestamp();
    for (let i = 0; i < ranked.length; i += 450) {
        const batch = db.batch();
        ranked.slice(i, i + 450).forEach((item, localIndex) => {
            const rank = i + localIndex + 1;
            const oldRank = previousRank.get(item.id);
            const current = stats.get(item.id);
            batch.set(db.collection('restaurant_stats').doc(item.id), {
                restaurant_id: item.id,
                want_count: current?.want_count ?? 0,
                visited_count: current?.visited_count ?? 0,
                weekly_rank: rank,
                weekly_rank_change: oldRank ? oldRank - rank : 0,
                created_at: current?.created_at ?? now,
                updated_at: now,
            }, { merge: true });
        });
        await batch.commit();
    }
    return ranked.length;
}
exports.scheduledRestaurantRanking = (0, scheduler_1.onSchedule)({ schedule: '0 18 * * *', timeZone: 'UTC', region: 'asia-northeast3' }, async () => { await refreshRestaurantRankings(); });
exports.manualRestaurantRanking = (0, https_1.onRequest)({ region: 'asia-northeast3', cors: true }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('Method Not Allowed');
        return;
    }
    try {
        const count = await refreshRestaurantRankings();
        res.json({ success: true, count });
    }
    catch (e) {
        console.error('manualRestaurantRanking error', e);
        res.status(500).json({ success: false, error: String(e) });
    }
});
// ── Visit Counter API ────────────────────────────────────────────────────────
function todayInSeoul() {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}
function sanitizeRequestId(value) {
    const fallback = 'visit_' + Date.now() + '_' + Math.random().toString(36).slice(2);
    if (typeof value !== 'string')
        return fallback;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 120)
        return fallback;
    return trimmed.replace(/[^a-zA-Z0-9_-]/g, '_');
}
async function trackVisitViaSupabase(params) {
    const baseUrl = String(process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
    const anonKey = String(process.env.SUPABASE_ANON_KEY ?? '');
    if (!baseUrl || !anonKey)
        throw new Error('Supabase environment variables are not configured');
    const response = await fetch(baseUrl + '/rest/v1/rpc/track_visit', {
        method: 'POST',
        headers: {
            apikey: anonKey,
            Authorization: 'Bearer ' + anonKey,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({
            p_date: params.date,
            p_request_id: params.requestId,
            p_user_agent: params.userAgent,
        }),
    });
    if (!response.ok) {
        const body = await response.text();
        throw new Error('Supabase track_visit failed: ' + response.status + ' ' + body);
    }
    const rows = await response.json();
    const result = rows[0];
    if (!result)
        throw new Error('Supabase track_visit returned empty result');
    return result;
}
exports.trackVisit = (0, https_1.onRequest)({ region: 'asia-northeast3', cors: true }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'POST only' });
        return;
    }
    try {
        const result = await trackVisitViaSupabase({
            date: todayInSeoul(),
            requestId: sanitizeRequestId(req.body?.requestId),
            userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
        });
        res.json(result);
    }
    catch (e) {
        console.error('trackVisit error', e);
        res.status(500).json({ error: String(e) });
    }
});
exports.scheduledSync = (0, scheduler_1.onSchedule)({ schedule: '0 18 * * *', timeZone: 'UTC', secrets: ['KAKAO_REST_KEY'], region: 'asia-northeast3' }, async () => { await syncAllPlaces(); });
exports.manualSync = (0, https_1.onRequest)({ secrets: ['KAKAO_REST_KEY'], region: 'asia-northeast3', cors: true }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).send('Method Not Allowed');
        return;
    }
    try {
        const count = await syncAllPlaces();
        res.json({ success: true, count });
    }
    catch (e) {
        console.error(e);
        res.status(500).json({ success: false, error: String(e) });
    }
});
// ── Opinion Board ────────────────────────────────────────────────────────────
const masterCode = (0, params_1.defineSecret)('MASTER_CODE');
const callOpts = () => ({ region: 'asia-northeast3', secrets: [masterCode] });
const SALT_ROUNDS = 10;
async function checkPassword(input, stored, hashed) {
    const master = masterCode.value();
    if (master && input === master)
        return true;
    if (hashed === 'bcrypt')
        return bcrypt.compare(input, stored);
    if (hashed === true) {
        // SHA-256 legacy (transitional — client used Web Crypto before server migration)
        const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
        const hex = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
        return hex === stored;
    }
    return input === stored;
}
exports.opinionCreate = (0, https_1.onCall)(callOpts(), async (req) => {
    const { name, content, password } = req.data;
    if (!content?.trim() || !password)
        throw new https_1.HttpsError('invalid-argument', 'content and password required');
    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const ref = await db.collection('opinions').add({
        name: (name || '').trim() || '한화인',
        content: content.trim(),
        password: hash,
        hashed: 'bcrypt',
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        isDeleted: false,
        editHistory: [],
    });
    return { id: ref.id };
});
exports.opinionDelete = (0, https_1.onCall)(callOpts(), async (req) => {
    const { opinionId, password } = req.data;
    if (!opinionId || !password)
        throw new https_1.HttpsError('invalid-argument', 'opinionId and password required');
    const snap = await db.collection('opinions').doc(opinionId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'opinion not found');
    const data = snap.data();
    const ok = await checkPassword(password, data.password, data.hashed);
    if (!ok)
        throw new https_1.HttpsError('permission-denied', 'wrong password');
    await snap.ref.update({
        isDeleted: true,
        deletedAt: firestore_1.FieldValue.serverTimestamp(),
        deletedByMaster: masterCode.value() ? password === masterCode.value() : false,
    });
    return { success: true };
});
exports.opinionEdit = (0, https_1.onCall)(callOpts(), async (req) => {
    const { opinionId, content, password } = req.data;
    if (!opinionId || !content?.trim() || !password)
        throw new https_1.HttpsError('invalid-argument', 'opinionId, content, password required');
    const snap = await db.collection('opinions').doc(opinionId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'opinion not found');
    const data = snap.data();
    const ok = await checkPassword(password, data.password, data.hashed);
    if (!ok)
        throw new https_1.HttpsError('permission-denied', 'wrong password');
    await snap.ref.update({
        content: content.trim(),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
        editedByMaster: masterCode.value() ? password === masterCode.value() : false,
        editHistory: firestore_1.FieldValue.arrayUnion({ content: data.content, editedAt: new Date().toISOString() }),
    });
    return { success: true };
});
exports.commentCreate = (0, https_1.onCall)(callOpts(), async (req) => {
    const { opinionId, name, content, password } = req.data;
    if (!opinionId || !content?.trim() || !password)
        throw new https_1.HttpsError('invalid-argument', 'opinionId, content, password required');
    const hash = await bcrypt.hash(password, SALT_ROUNDS);
    const ref = await db.collection('opinions').doc(opinionId).collection('comments').add({
        name: (name || '').trim() || '한화인',
        content: content.trim(),
        password: hash,
        hashed: 'bcrypt',
        createdAt: firestore_1.FieldValue.serverTimestamp(),
        isDeleted: false,
    });
    return { id: ref.id };
});
exports.commentDelete = (0, https_1.onCall)(callOpts(), async (req) => {
    const { opinionId, commentId, password } = req.data;
    if (!opinionId || !commentId || !password)
        throw new https_1.HttpsError('invalid-argument', 'opinionId, commentId, password required');
    const snap = await db.collection('opinions').doc(opinionId).collection('comments').doc(commentId).get();
    if (!snap.exists)
        throw new https_1.HttpsError('not-found', 'comment not found');
    const data = snap.data();
    const ok = await checkPassword(password, data.password, data.hashed);
    if (!ok)
        throw new https_1.HttpsError('permission-denied', 'wrong password');
    await snap.ref.update({
        isDeleted: true,
        deletedAt: firestore_1.FieldValue.serverTimestamp(),
        deletedByMaster: masterCode.value() ? password === masterCode.value() : false,
    });
    return { success: true };
});
//# sourceMappingURL=index.js.map