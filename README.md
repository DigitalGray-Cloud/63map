# 63map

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
