# 63map

루트 경로 `/`에는 작품 선택 화면 **63MAP · My Journey**가 있고, 기존 여의도 맛집 지도는 `/map/`에서 열린다. 랭킹은 `/map/ranking`, 통계는 `/map/admin/stats`에서 확인할 수 있다.

### 서비스 추가와 좌표 조정

`src/sky/services.js`의 `services` 배열에 작품명, 영문 이름, 목적지 URL, 요정의 소개말과 좌표를 추가한다. `/?edit=1`에서 지도 그림을 누르면 해당 위치의 x와 y가 백분율로 표시된다. 섬을 추가할 때는 같은 파일의 `islands` 배열에 이미지를 등록하고 서비스의 `page`에 섬 번호를 적는다. 첫 섬은 0이다.

### 운영 배포

현재 `63map.com`은 Firebase Hosting의 `map63-database` 프로젝트에서 제공한다. `npm run build` 후 `firebase deploy --only hosting --project map63-database`로 대문과 각 작품의 진입 페이지를 함께 배포한다.

주식 작품은 `/stock/`에서 공개 프런트엔드의 전용 배포본을 연다. 데이터 조회는 운영 API에 연결된다. LuckyStock 화면을 새로 배포한 뒤에는 Wrangler에 로그인한 환경에서 `node scripts/refresh-stock-portal.mjs`로 63맵용 화면도 갱신한다.

### Vercel로 이전할 때

저장소를 Vercel에서 가져와 Vite 프리셋, 빌드 명령 `npm run build`, 출력 폴더 `dist`를 선택한다. 기존 맛집 지도를 위해 빌드 환경에 `VITE_KAKAO_MAP_KEY` 등 기존 운영 설정을 등록한다. 미리보기에서 대문과 맛집 지도를 확인한 뒤 프로젝트의 Domains에 `63map.com`을 추가하고 도메인 관리 화면에 Vercel이 제시하는 DNS 레코드를 적용한다.

63map은 여의도 63빌딩 주변 식당을 지도에서 빠르게 찾기 위한 모바일 우선 지도 서비스입니다.

현재 버전은 63빌딩 중심 좌표를 기준으로 카카오 API에서 식당 데이터를 수집하고, Firestore에 저장된 데이터를 React 지도 UI에서 실시간으로 표시합니다.

## Current Version

- Version: `0.1`
- Ruleset: [rules.md](./rules.md)
- Backup: `backups/63map-v0.1-20260521-050007.tar.gz`

## Core Features

- 63빌딩 주변 식당 지도 표시
- 식당명, 지번주소, 도로명주소 검색
- 식당 선택 시 상세 카드 표시
- 사진, 주소, 전화번호, 거리, 카카오맵 링크 제공
- 길찾기, 전화 연결, 주소 복사, 공유 기능
- 현재 위치 이동
- 확대/축소
- 스카이뷰/일반지도 전환

## Tech Stack

- React 19
- TypeScript
- Vite
- Tailwind CSS v4
- Kakao Maps SDK
- `react-kakao-maps-sdk`
- Firebase Firestore
- Firebase Functions v2
- Firebase Hosting

## Project Structure

```text
src/
  App.tsx
  firebase.ts
  main.tsx
  index.css
  components/
    CategoryBar.tsx
    MapControls.tsx
    PlaceDetailCard.tsx
  data/
    categories.ts
    places.ts
  hooks/
    useRestaurants.ts
  types/
    index.ts
functions/
  src/
    index.ts
scripts/
  sync-restaurants.mjs
firestore.rules
firebase.json
rules.md
```

## Data Model

Restaurant documents are stored in the Firestore `restaurants` collection.

```ts
interface Restaurant {
  id: string
  name: string
  categoryName: string
  address: string
  roadAddress: string
  phone: string
  placeUrl: string
  photoUrl: string | null
  lat: number
  lng: number
  distance: number
  isCustom: boolean
}
```

The frontend reads restaurants ordered by `distance` ascending.

## Development

Install dependencies:

```bash
npm install
```

Run local development server:

```bash
npm run dev
```

Run lint:

```bash
npm run lint
```

Build:

```bash
npm run build
```

Preview build:

```bash
npm run preview
```

## Supabase TODAY Counter

TODAY 방문 카운터는 Firebase Firestore 쿼터와 분리하기 위해 Supabase Postgres를 사용합니다.

1. Supabase 프로젝트를 생성합니다.
2. Supabase SQL Editor에서 `supabase-track-visit.sql` 내용을 실행합니다.
3. Vite 환경변수에 Supabase 값을 설정합니다. Spark 플랜에서도 동작하도록 프론트에서 Supabase RPC를 직접 호출하고, SQL에서 RPC 실행 권한만 anon에 부여합니다.

```bash
VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
```

- `VITE_SUPABASE_URL`: Supabase Project URL
- `VITE_SUPABASE_ANON_KEY`: Supabase anon public key

앱 접속 시 Supabase RPC `track_visit`를 호출해 오늘 카운트를 1 증가시킨 뒤 최신 값을 반환합니다.

## Firebase

The Firebase project is configured as:

```text
map63-database
```

Firestore rules currently allow public reads and block client writes for restaurant data.

```js
match /restaurants/{id} {
  allow read: if true;
  allow write: if false;
}
```

Data writes should happen through trusted backend paths such as Firebase Functions or controlled admin scripts.

## Kakao Maps

The Kakao Maps SDK is loaded from `index.html`.

```html
<script src="https://dapi.kakao.com/v2/maps/sdk.js?appkey=%VITE_KAKAO_MAP_KEY%&libraries=services"></script>
```

The map center is the 63 Building.

```ts
const CENTER = { lat: 37.5208, lng: 126.9401 }
```

## Data Sync

Restaurant data is collected from Kakao Local REST API using category code `FD6`.

The sync logic searches the 63 Building center point plus eight surrounding grid points, removes duplicate places by Kakao place ID, calculates approximate distance from the center, and merges documents into Firestore.

Cloud Functions include:

- `scheduledSync`: scheduled restaurant sync
- `manualSync`: POST-only manual sync endpoint

## Deployment

Firebase Hosting serves the `dist` directory.

```bash
npm run build
firebase deploy
```

All hosting paths rewrite to `/index.html`.

## Current Cleanup Targets

- Move inline Firebase config in `src/firebase.ts` to environment variables.
- Remove hardcoded Kakao REST key from `scripts/sync-restaurants.mjs`.
- Remove unused Vite template styles from `src/App.css`.
- Expand category filtering beyond restaurants when cafe, convenience, and attraction data are added.
