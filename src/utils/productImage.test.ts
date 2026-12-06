import { describe, expect, it } from 'vitest';
import { imageFileError, MAX_IMAGE_BYTES } from './productImage';

describe('imageFileError', () => {
  it('accepts JPG, PNG and WebP up to 5 MB', () => {
    for (const type of ['image/jpeg', 'image/png', 'image/webp']) {
      expect(imageFileError({ type, size: MAX_IMAGE_BYTES })).toBeNull();
    }
  });

  it('refuses other types', () => {
    expect(imageFileError({ type: 'image/gif', size: 100 })).toBe('Choose a JPG, PNG or WebP image.');
    expect(imageFileError({ type: 'application/pdf', size: 100 })).toBe('Choose a JPG, PNG or WebP image.');
  });

  it('refuses files over 5 MB', () => {
    expect(imageFileError({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 })).toBe('Image must be 5 MB or smaller.');
  });
});
