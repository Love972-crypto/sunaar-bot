import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PhoneStoreCards } from './PhoneStoreCards';
import { STORES } from './stores.config';

describe('PhoneStoreCards', () => {
  it('renders the four Delhi NCR stores in a stable phone reading order', () => {
    const { container } = render(<PhoneStoreCards stores={STORES} visibleBeat="delhi" />);
    const slots = [...container.querySelectorAll<HTMLElement>('.cinematic-phone-store-card-slot')];

    expect(slots.map((slot) => slot.dataset.store)).toEqual([
      'pitampura',
      'rajouri-garden',
      'lajpat-nagar',
      'noida'
    ]);
    expect(container.querySelector('.cinematic-phone-store-connectors')).toBeTruthy();
    expect(screen.getByText('Wave One, Sector 18')).toBeTruthy();
  });

  it('does not add the phone-only card layer outside the Delhi beat', () => {
    const { container } = render(<PhoneStoreCards stores={STORES} visibleBeat="tricity" />);
    expect(container.firstChild).toBeNull();
  });
});
