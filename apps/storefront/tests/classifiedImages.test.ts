import { describe, expect, it } from 'vitest';
import { CLASSIFIED_IMAGE_MAX, fitWithin, imageProblem, prepareImage } from '../src/utils/classifiedImages';

const file = (type: string, size = 10, name = 'a') => ({ type, size, name });

describe('classified photos', () => {
  it('allows four photos per post', () => expect(CLASSIFIED_IMAGE_MAX).toBe(4));

  it('accepts jpg, png and webp only', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) expect(imageProblem(file(type))).toBe('');
    for (const type of ['image/gif', 'image/svg+xml', 'application/pdf', '']) expect(imageProblem(file(type))).toMatch(/JPG, PNG hoặc WebP/);
  });

  it('refuses empty files', () => expect(imageProblem(file('image/png', 0))).toMatch(/rỗng/));

  it('shrinks the longest side to the limit and never enlarges', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: 1600, height: 1200 });
    expect(fitWithin(3000, 4000)).toEqual({ width: 1200, height: 1600 });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(10000, 1)).toEqual({ width: 1600, height: 1 });
  });

  it('rejects a file that is not an image before reading it', async () => {
    await expect(prepareImage(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow(/JPG, PNG hoặc WebP/);
  });
});
