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
exports.commentDelete = exports.commentCreate = exports.opinionEdit = exports.opinionDelete = exports.opinionCreate = exports.manualSync = exports.scheduledSync = exports.trackVisit = void 0;
const admin = __importStar(require("firebase-admin"));
const scheduler_1 = require("firebase-functions/v2/scheduler");
const https_1 = require("firebase-functions/v2/https");
const params_1 = require("firebase-functions/params");
const bcrypt = __importStar(require("bcryptjs"));
const axios_1 = __importDefault(require("axios"));
admin.initializeApp();
const db = admin.firestore();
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
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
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
    if (typeof value !== 'string')
        return db.collection('visit_logs').doc().id;
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 120)
        return db.collection('visit_logs').doc().id;
    return trimmed.replace(/[^a-zA-Z0-9_-]/g, '_');
}
exports.trackVisit = (0, https_1.onRequest)({ region: 'asia-northeast3', cors: true }, async (req, res) => {
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'POST only' });
        return;
    }
    try {
        const date = todayInSeoul();
        const requestId = sanitizeRequestId(req.body?.requestId);
        const statsRef = db.collection('visit_stats').doc(date);
        const logRef = db.collection('visit_logs').doc(requestId);
        const result = await db.runTransaction(async (tx) => {
            const existingLog = await tx.get(logRef);
            if (existingLog.exists) {
                const data = existingLog.data() ?? {};
                const existingSequence = data.sequence ?? 0;
                const existingCount = data.count ?? existingSequence;
                return { count: existingCount, sequence: existingSequence, date, duplicate: true };
            }
            const snap = await tx.get(statsRef);
            const current = snap.exists ? (snap.data()?.count || 0) : 0;
            const next = current + 1;
            const now = admin.firestore.FieldValue.serverTimestamp();
            tx.set(statsRef, { count: next, date, updatedAt: now }, { merge: true });
            tx.set(logRef, {
                date,
                count: next,
                sequence: next,
                requestId,
                userAgent: String(req.headers['user-agent'] ?? '').slice(0, 300),
                createdAt: now,
            });
            return { count: next, sequence: next, date, duplicate: false };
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
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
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
        deletedAt: admin.firestore.FieldValue.serverTimestamp(),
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
        updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        editedByMaster: masterCode.value() ? password === masterCode.value() : false,
        editHistory: admin.firestore.FieldValue.arrayUnion({ content: data.content, editedAt: new Date().toISOString() }),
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
        createdAt: admin.firestore.FieldValue.serverTimestamp(),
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
        deletedAt: admin.firestore.FieldValue.serverTimestamp(),
        deletedByMaster: masterCode.value() ? password === masterCode.value() : false,
    });
    return { success: true };
});
//# sourceMappingURL=index.js.map