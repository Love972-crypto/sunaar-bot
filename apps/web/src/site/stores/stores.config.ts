export type StoreId =
  | 'chandigarh'
  | 'manimajra'
  | 'lajpat-nagar'
  | 'rajouri-garden'
  | 'pitampura'
  | 'noida'
  | 'jaipur';
export type StoreBeatId = 'intro' | 'tricity' | 'delhi' | 'jaipur' | 'outro';

export type StorePosition = { x: number; y: number };

export type CinematicStore = {
  id: StoreId;
  city: string;
  name: string;
  address: string;
  phone: string;
  hours: string;
  email: string;
  group: 'tricity' | 'delhi' | 'jaipur';
  coords?: { lat: number; lng: number };
  placeId?: string;
  directionsUrl?: string;
  pin: StorePosition;
  card: {
    side: 'left' | 'right';
    offsetY: number;
  };
  mobileCard: {
    direction: 'up' | 'down';
    offsetY: number;
    leaderLength: number;
  };
};

export type StoreBeat = {
  id: StoreBeatId;
  in: number;
  out: number;
  stores: StoreId[];
};

export const STORE_VIDEO_DURATION = 40;
export const STORE_VIDEO_DESKTOP = '/site/video/stores/stores-scrub-desktop.mp4';
export const STORE_VIDEO_LITE = '/site/video/stores/stores-scrub-lite.mp4';
export const STORE_VIDEO_MOBILE = '/site/video/stores/stores-scrub-mobile.mp4';
export const STORE_VIDEO_POSTER = '/site/video/stores/stores-poster.jpg';
export const STORE_VIDEO_POSTER_MOBILE = '/site/video/stores/stores-poster-mobile.jpg';

export const BEATS: StoreBeat[] = [
  { id: 'intro', in: 0, out: 7, stores: [] },
  { id: 'tricity', in: 14, out: 16.5, stores: ['chandigarh', 'manimajra'] },
  { id: 'delhi', in: 22, out: 24.5, stores: ['lajpat-nagar', 'rajouri-garden', 'pitampura', 'noida'] },
  { id: 'jaipur', in: 30, out: 32.5, stores: ['jaipur'] },
  { id: 'outro', in: 38, out: 40, stores: [] }
];

// These windows control only the copy/pins. The film itself remains a linear
// 0-40 second journey, so no transition footage is compressed or frozen.
export const STORE_OVERLAY_BEATS: StoreBeat[] = [
  { id: 'intro', in: 0, out: 0.205, stores: [] },
  { id: 'tricity', in: 0.325, out: 0.435, stores: ['chandigarh', 'manimajra'] },
  { id: 'delhi', in: 0.525, out: 0.635, stores: ['lajpat-nagar', 'rajouri-garden', 'pitampura', 'noida'] },
  { id: 'jaipur', in: 0.725, out: 0.835, stores: ['jaipur'] },
  { id: 'outro', in: 0.925, out: 1, stores: [] }
];

export const PIN_POSITIONS: Record<StoreId, StorePosition> = {
  chandigarh: { x: 67, y: 49 },
  manimajra: { x: 73.5, y: 47.5 },
  pitampura: { x: 46, y: 31 },
  'rajouri-garden': { x: 44, y: 40 },
  'lajpat-nagar': { x: 52, y: 46 },
  noida: { x: 61, y: 44 },
  jaipur: { x: 48, y: 33 }
};

// The sharp 16:9 plate sits vertically centred inside the rendered 9:16 mobile film.
export const PIN_POSITIONS_MOBILE: Record<StoreId, StorePosition> = {
  chandigarh: { x: 61, y: 49 },
  manimajra: { x: 71, y: 50.6 },
  pitampura: { x: 45, y: 44 },
  'rajouri-garden': { x: 35, y: 46.8 },
  'lajpat-nagar': { x: 60, y: 49.5 },
  noida: { x: 70, y: 47.8 },
  jaipur: { x: 48, y: 44.6 }
};

export const STORES: CinematicStore[] = [
  {
    id: 'chandigarh',
    city: 'Chandigarh',
    name: 'Jewellery Market',
    address: 'SCF 22, Sector 22D, Sector 22, Chandigarh 160022',
    phone: '+91 86997 77022',
    hours: '10:45 AM - 8:15 PM',
    email: 'sunaar.chk@thestjgoup.com',
    coords: { lat: 30.735364, lng: 76.769059 },
    placeId: 'ChIJBbhRQt_tDzkR1I_5udjygL8',
    group: 'tricity',
    pin: PIN_POSITIONS.chandigarh,
    card: { side: 'left', offsetY: -116 },
    mobileCard: { direction: 'up', offsetY: -245, leaderLength: 94 }
  },
  {
    id: 'manimajra',
    city: 'Manimajra',
    name: 'NAC Manimajra',
    address: 'SCO 821, Sector 13, NAC, Manimajra, Chandigarh 160101',
    phone: '+91 90565 55022',
    hours: '10:45 AM - 8:15 PM',
    email: 'sunaar.mmk@thestjgroup.com',
    coords: { lat: 30.710657, lng: 76.843167 },
    placeId: 'ChIJc8lbk-STDzkRyEf4UatIS5s',
    group: 'tricity',
    pin: PIN_POSITIONS.manimajra,
    card: { side: 'right', offsetY: 70 },
    mobileCard: { direction: 'down', offsetY: 55, leaderLength: 54 }
  },
  {
    id: 'lajpat-nagar',
    city: 'New Delhi',
    name: 'Lajpat Nagar',
    address: 'E-23A, Central Market, Lajpat Nagar II, New Delhi 110024',
    phone: '+91 90569 04615',
    hours: '11:00 AM - 8:30 PM',
    email: 'sunaar.dlj@thestjgroup.com',
    coords: { lat: 28.570238, lng: 77.240978 },
    placeId: 'ChIJyTwW0SXjDDkRgbpVA35VTa4',
    group: 'delhi',
    pin: PIN_POSITIONS['lajpat-nagar'],
    card: { side: 'right', offsetY: -70 },
    mobileCard: { direction: 'down', offsetY: 45, leaderLength: 44 }
  },
  {
    id: 'rajouri-garden',
    city: 'New Delhi',
    name: 'Rajouri Garden',
    address: 'A-21, Block D, Opp. Metro Pillar 403, Vishal Enclave, New Delhi 110027',
    phone: '+91 98759 29296',
    hours: '11:00 AM - 8:30 PM',
    email: 'drg.sunaar@thestjgroup.com',
    coords: { lat: 28.648652, lng: 77.121125 },
    placeId: 'ChIJZ96saVUDDTkR-BL_4EMEN4M',
    group: 'delhi',
    pin: PIN_POSITIONS['rajouri-garden'],
    card: { side: 'left', offsetY: 42 },
    mobileCard: { direction: 'up', offsetY: -150, leaderLength: 18 }
  },
  {
    id: 'pitampura',
    city: 'New Delhi',
    name: 'Pitampura',
    address: '35, Nishant Kunj, Metro Pillar 334, North EX, Pitampura, Delhi 110034',
    phone: '+91 90569 05222',
    hours: '11:00 AM - 8:30 PM',
    email: 'dpp.sunaar@thestjgroup.com',
    coords: { lat: 28.696468, lng: 77.143371 },
    placeId: 'ChIJtcWtTmEDDTkRRwzrsLGWqUQ',
    group: 'delhi',
    pin: PIN_POSITIONS.pitampura,
    card: { side: 'left', offsetY: -182 },
    mobileCard: { direction: 'up', offsetY: -285, leaderLength: 132 }
  },
  {
    id: 'noida',
    city: 'Noida',
    name: 'Wave One, Sector 18',
    address: 'Block G, GF, FF, SF, SCO/07, Wave One, Plot L2A, Sector 18, Noida, Uttar Pradesh 201301',
    phone: '+91 7028970289',
    hours: '11:00 AM - 8:30 PM',
    email: 'n18.sunaar@thestjgroup.com',
    directionsUrl:
      'https://www.google.com/maps/search/?api=1&query=Block%20G%2C%20GF%2C%20FF%2C%20SF%2C%20SCO%2F07%2C%20Wave%20One%2C%20Plot%20L2A%2C%20Sector%2018%2C%20Noida%2C%20Uttar%20Pradesh%20201301',
    group: 'delhi',
    pin: PIN_POSITIONS.noida,
    card: { side: 'right', offsetY: 130 },
    mobileCard: { direction: 'down', offsetY: 178, leaderLength: 176 }
  },
  {
    id: 'jaipur',
    city: 'Rajasthan',
    name: 'Jaipur',
    address: 'Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001',
    phone: '+91 9875932144',
    hours: '11:00 AM - 8:30 PM',
    email: 'jmi.sunaar@thestjgroup.com',
    coords: { lat: 26.916139, lng: 75.810239 },
    placeId: 'ChIJsfzIdLS3bTkRXrvaDGZbUO8',
    group: 'jaipur',
    pin: PIN_POSITIONS.jaipur,
    card: { side: 'right', offsetY: -30 },
    mobileCard: { direction: 'down', offsetY: 54, leaderLength: 53 }
  }
];

export function getStoreDirectionsUrl(store: CinematicStore) {
  if (store.directionsUrl) return store.directionsUrl;
  if (store.coords && store.placeId) {
    return `https://www.google.com/maps/search/?api=1&query=${store.coords.lat},${store.coords.lng}&query_place_id=${store.placeId}`;
  }
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    `Sunaar The Jeweller, ${store.address}, ${store.city}`
  )}`;
}

export function getBeatAtTime(time: number, previous: StoreBeatId | null, hysteresis = 0.15): StoreBeatId | null {
  const previousBeat = previous ? BEATS.find((beat) => beat.id === previous) : undefined;
  if (previousBeat && time >= previousBeat.in - hysteresis && time <= previousBeat.out + hysteresis) {
    return previousBeat.id;
  }
  return BEATS.find((beat) => time >= beat.in && time <= beat.out)?.id ?? null;
}

export function getOverlayBeatAtProgress(
  progress: number,
  previous: StoreBeatId | null,
  hysteresis = 0.004
): StoreBeatId | null {
  const boundedProgress = Math.min(1, Math.max(0, progress));
  const previousBeat = previous ? STORE_OVERLAY_BEATS.find((beat) => beat.id === previous) : undefined;
  if (
    previousBeat &&
    boundedProgress >= previousBeat.in - hysteresis &&
    boundedProgress <= previousBeat.out + hysteresis
  ) {
    return previousBeat.id;
  }
  return STORE_OVERLAY_BEATS.find((beat) => boundedProgress >= beat.in && boundedProgress <= beat.out)?.id ?? null;
}

export function getStoreVideoTimeForScrollProgress(progress: number, duration = STORE_VIDEO_DURATION) {
  return Math.min(1, Math.max(0, progress)) * Math.max(0, duration);
}

export function stepStoreVideoTime(current: number, target: number, maxStep = 0.24) {
  const delta = target - current;
  if (Math.abs(delta) <= maxStep) return target;
  return current + Math.sign(delta) * maxStep;
}

export function getCalibrationBeat(search: string): StoreBeatId | null {
  if (!import.meta.env.DEV) return null;
  const params = new URLSearchParams(search);
  if (!params.has('calibrate')) return null;
  const requested = params.get('calibrate');
  if (requested && BEATS.some((beat) => beat.id === requested)) return requested as StoreBeatId;
  return 'tricity';
}
