import { describe, expect, it } from 'vitest';
import {
  BEATS,
  getBeatAtTime,
  getCalibrationBeat,
  getOverlayBeatAtProgress,
  getStoreVideoTimeForScrollProgress,
  getStoreDirectionsUrl,
  PIN_POSITIONS_MOBILE,
  stepStoreVideoTime,
  STORES,
  STORE_VIDEO_MOBILE
} from './stores.config';

describe('cinematic stores configuration', () => {
  it('keeps seven unique stores represented across the geographic beats', () => {
    expect(STORES).toHaveLength(7);
    expect(new Set(STORES.map((store) => store.id)).size).toBe(7);
    expect(new Set(BEATS.flatMap((beat) => beat.stores))).toEqual(new Set(STORES.map((store) => store.id)));
  });

  it('keeps Delhi card placements separated vertically', () => {
    const offsets = STORES.filter((store) => store.group === 'delhi').map((store) => store.card.offsetY);
    expect(new Set(offsets).size).toBe(4);
    expect(Math.max(...offsets) - Math.min(...offsets)).toBeGreaterThanOrEqual(300);
  });

  it('keeps the Noida desktop card below the Lajpat Nagar card on short laptop viewports', () => {
    const lajpatNagar = STORES.find((store) => store.id === 'lajpat-nagar');
    const noida = STORES.find((store) => store.id === 'noida');

    expect(lajpatNagar).toBeDefined();
    expect(noida).toBeDefined();
    expect((noida?.card.offsetY ?? 0) - (lajpatNagar?.card.offsetY ?? 0)).toBeGreaterThanOrEqual(230);
  });

  it('keeps all four Delhi NCR mobile cards in separate readable lanes', () => {
    const mobilePlateHeight = 960;
    const expectedOrder = ['pitampura', 'rajouri-garden', 'lajpat-nagar', 'noida'] as const;
    const cardTops = expectedOrder.map((id) => {
      const store = STORES.find((candidate) => candidate.id === id);
      expect(store).toBeDefined();
      return (PIN_POSITIONS_MOBILE[id].y / 100) * mobilePlateHeight + (store?.mobileCard.offsetY ?? 0);
    });

    expect(cardTops).toEqual([...cardTops].sort((left, right) => left - right));
    cardTops.slice(1).forEach((top, index) => {
      const previousTop = cardTops[index];
      expect(previousTop).toBeDefined();
      if (previousTop === undefined) return;
      expect(top - previousTop).toBeGreaterThanOrEqual(150);
    });
  });

  it('keeps mobile pins inside the portrait sharp-plate zone', () => {
    expect(STORE_VIDEO_MOBILE).toBe('/site/video/stores/stores-scrub-mobile.mp4');
    expect(Object.keys(PIN_POSITIONS_MOBILE)).toHaveLength(7);
    Object.values(PIN_POSITIONS_MOBILE).forEach((position) => {
      expect(position.x).toBeGreaterThanOrEqual(34);
      expect(position.x).toBeLessThanOrEqual(72);
      expect(position.y).toBeGreaterThanOrEqual(43);
      expect(position.y).toBeLessThanOrEqual(51);
    });
  });

  it('keeps the supplied official store facts exact', () => {
    expect(STORES.find((store) => store.id === 'chandigarh')).toMatchObject({
      address: 'SCF 22, Sector 22D, Sector 22, Chandigarh 160022',
      hours: '10:45 AM - 8:15 PM'
    });
    expect(STORES.find((store) => store.id === 'jaipur')).toMatchObject({
      city: 'Rajasthan',
      name: 'Jaipur',
      address:
        'Jaipuria Mansion, Plot No. A-1, Arvind Marg, Panch Batti, C Scheme, Ashok Nagar, Jaipur, Rajasthan 302001',
      phone: '+91 9875932144',
      pin: { x: 48, y: 33 }
    });
    expect(STORES.find((store) => store.id === 'noida')).toMatchObject({
      city: 'Noida',
      name: 'Wave One, Sector 18',
      address: 'Block G, GF, FF, SF, SCO/07, Wave One, Plot L2A, Sector 18, Noida, Uttar Pradesh 201301',
      phone: '+91 7028970289',
      hours: '11:00 AM - 8:30 PM',
      email: 'n18.sunaar@thestjgroup.com'
    });
  });

  it('builds safe Maps URLs and supports calibration query selection', () => {
    const firstStore = STORES[0];
    expect(firstStore).toBeDefined();
    if (!firstStore) return;
    expect(getStoreDirectionsUrl(firstStore)).toMatch(/^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=/);
    expect(getCalibrationBeat('?calibrate=delhi')).toBe('delhi');
    expect(getCalibrationBeat('?calibrate')).toBe('tricity');
    expect(getCalibrationBeat('')).toBeNull();
  });

  it('uses hysteresis around beat boundaries without claiming travel windows', () => {
    expect(getBeatAtTime(14.05, null)).toBe('tricity');
    expect(getBeatAtTime(16.6, 'tricity')).toBe('tricity');
    expect(getBeatAtTime(17, 'tricity')).toBeNull();
  });

  it('keeps the entire film linear while overlays use wider readable windows', () => {
    expect(getStoreVideoTimeForScrollProgress(0)).toBe(0);
    expect(getStoreVideoTimeForScrollProgress(0.25)).toBe(10);
    expect(getStoreVideoTimeForScrollProgress(0.5)).toBe(20);
    expect(getStoreVideoTimeForScrollProgress(0.75)).toBe(30);
    expect(getStoreVideoTimeForScrollProgress(1)).toBe(40);

    expect(getOverlayBeatAtProgress(0.33, null)).toBe('tricity');
    expect(getOverlayBeatAtProgress(0.43, 'tricity')).toBe('tricity');
    expect(getOverlayBeatAtProgress(0.48, 'tricity')).toBeNull();
    expect(getOverlayBeatAtProgress(0.53, null)).toBe('delhi');
    expect(getOverlayBeatAtProgress(0.63, 'delhi')).toBe('delhi');
    expect(getOverlayBeatAtProgress(0.73, null)).toBe('jaipur');
    expect(getOverlayBeatAtProgress(0.83, 'jaipur')).toBe('jaipur');
  });

  it('caps catch-up seeks so a fast scroll cannot skip whole transition shots', () => {
    expect(stepStoreVideoTime(0, 40)).toBe(0.24);
    expect(stepStoreVideoTime(20, 0)).toBe(19.76);
    expect(stepStoreVideoTime(9.9, 10)).toBe(10);
  });
});
