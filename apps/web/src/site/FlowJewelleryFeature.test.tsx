import { cleanup, render } from '@testing-library/react';
import { StaticRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FLOW_JEWELLERY_CHAPTERS,
  FlowJewelleryFeature,
  jewelleryChapterIndexForProgress,
} from './FlowJewelleryFeature';

vi.mock('@gsap/react', () => ({ useGSAP: () => undefined }));

afterEach(cleanup);

describe('homepage jewellery editorial feature', () => {
  it('uses five selected product studies in a non-circular scroll sequence', () => {
    const { container } = render(
      <StaticRouter location="/">
        <FlowJewelleryFeature />
      </StaticRouter>
    );
    const markup = container.innerHTML;

    expect(markup).toContain('id="antique-motion-feature"');
    expect(markup).toContain('data-active-chapter="sculpted-collar"');
    expect(FLOW_JEWELLERY_CHAPTERS).toHaveLength(5);
    FLOW_JEWELLERY_CHAPTERS.forEach((chapter) => {
      expect(markup).toContain(chapter.imageAvif);
      expect(markup).toContain(chapter.imageWebp);
      expect(markup).toContain(chapter.shortTitle);
    });
    expect(markup).toContain('A crescent built line by line.');
    expect(markup).toContain('The final detail changes the look.');
    expect(markup).toContain('/collections/kundan-glory');
    expect(markup).not.toContain('<video');
    expect(markup).not.toContain('<canvas');
    expect(markup).not.toContain('autoplay');
    expect(markup.toLowerCase()).not.toContain('orbit');
  });

  it('keeps every scroll boundary paired with the correct image and copy chapter', () => {
    expect(jewelleryChapterIndexForProgress(-1)).toBe(0);
    expect(jewelleryChapterIndexForProgress(0.1999)).toBe(0);
    expect(jewelleryChapterIndexForProgress(0.2)).toBe(1);
    expect(jewelleryChapterIndexForProgress(0.4)).toBe(2);
    expect(jewelleryChapterIndexForProgress(0.6)).toBe(3);
    expect(jewelleryChapterIndexForProgress(0.8)).toBe(4);
    expect(jewelleryChapterIndexForProgress(1)).toBe(4);
    expect(jewelleryChapterIndexForProgress(2)).toBe(4);
  });
});
