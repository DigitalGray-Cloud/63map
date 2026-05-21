# 63map Development Ruleset

Version: 0.1

## 1. Product Identity

63map is a mobile-first map service for quickly finding places around the 63 Building in Yeouido. The current version focuses on nearby restaurants.

The core product goals are:

- Show restaurants around the 63 Building on a map.
- Filter restaurants by name, address, and road address.
- Show restaurant details including photo, address, phone number, Kakao Map link, and route action.
- Let users navigate, copy an address, share a place, or call directly from the detail card.

## 2. Tech Stack

The project uses the following stack:

- Frontend: React 19, TypeScript, Vite
- Styling: Tailwind CSS v4
- Map: Kakao Maps SDK, `react-kakao-maps-sdk`
- Database: Firebase Firestore
- Backend sync: Firebase Functions v2
- Hosting: Firebase Hosting
- Data source: Kakao Local REST API and Kakao Place detail API

## 3. Map Rules

The map is centered on the 63 Building.

```ts
const CENTER = { lat: 37.5208, lng: 126.9401 }
```

The default map level is `4`.

The map experience must provide:

- Custom overlay pins for restaurant locations.
- Orange emphasis and scale-up for the selected restaurant pin.
- Clear selected restaurant when the user clicks the map background.
- Zoom in and zoom out controls.
- Current location control.
- Skyview and roadmap toggle.
- Loading state while the Kakao Maps SDK is initializing.
- Error state when the Kakao Maps SDK fails to load.

## 4. Restaurant Data Rules

Restaurant documents live in the Firestore `restaurants` collection.

The current restaurant shape is:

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

The frontend subscribes to restaurants in ascending distance order.

```ts
query(collection(db, 'restaurants'), orderBy('distance', 'asc'))
```

Search filtering currently checks:

- `name`
- `address`
- `roadAddress`

## 5. Data Sync Rules

Restaurant data is collected from the Kakao Local REST API.

The search uses the 63 Building center point and eight surrounding grid points:

- Center
- North
- South
- East
- West
- Northeast
- Northwest
- Southeast
- Southwest

Each point searches Kakao category code `FD6` with a 500m radius.

Duplicate places are removed by Kakao place `id`.

Collected data is merged into Firestore at `restaurants/{id}`.

Distance is calculated as an approximate meter distance from the 63 Building center coordinate.

## 6. Firebase Rules

The current Firestore security model is public read and blocked client writes.

```js
match /restaurants/{id} {
  allow read: if true;
  allow write: if false;
}
```

The client only reads restaurant data.

Writes must be performed from trusted backend paths such as Firebase Functions or controlled admin scripts.

## 7. UI Rules

63map should feel like a compact mobile map app.

- The app uses a full-screen `100dvh` map-first layout.
- The top overlay contains search and category controls.
- The right-bottom overlay contains map controls.
- The bottom-center overlay shows the visible restaurant count.
- Selecting a restaurant opens a detail card near the bottom-left.
- The primary accent color is orange, matching the restaurant use case.
- Cards use white backgrounds, rounded corners, and shadows.
- Map overlays are positioned with absolute layout and explicit `z-index`.

## 8. Category Rules

The category model supports future expansion.

```ts
type Category = 'all' | 'restaurant' | 'cafe' | 'convenience' | 'attraction'
```

The current app actively uses only the restaurant category.

```ts
const activeCategory: Category = 'restaurant'
```

Keep the category configuration file because it defines the intended path for later cafe, convenience, and attraction support.

## 9. Detail Card Rules

The restaurant detail card displays:

- Main photo
- Restaurant name
- Kakao Map detail link
- Category label
- Distance from the 63 Building
- Road address and address
- Phone number
- Address copy action
- Share action
- Route action

If a restaurant has no photo, show the orange placeholder state.

Route links use the Kakao Map route URL format.

```ts
https://map.kakao.com/link/to/{name},{lat},{lng}
```

## 10. Build And Deploy Rules

Build the frontend with:

```bash
npm run build
```

The build output is `dist`.

Firebase Hosting serves `dist`.

All hosting paths rewrite to `/index.html` for the single-page app.

## 11. Operational Rules

The Kakao Maps SDK is loaded in `index.html`.

```html
<script src="https://dapi.kakao.com/v2/maps/sdk.js?appkey=%VITE_KAKAO_MAP_KEY%&libraries=services"></script>
```

Firebase Functions use the `asia-northeast3` region.

The scheduled sync runs at 03:00 KST, represented as `0 18 * * *` in UTC.

The manual sync endpoint accepts only `POST`.

## 12. Current Cautions

The current 0.1 implementation has known cleanup targets:

- `src/firebase.ts` contains Firebase config inline.
- `scripts/sync-restaurants.mjs` contains a hardcoded Kakao REST key.
- `src/App.css` still contains leftover Vite template styles.
- The category UI is prepared for expansion, but actual filtering currently uses only restaurants.
