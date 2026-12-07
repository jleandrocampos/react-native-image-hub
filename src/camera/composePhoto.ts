import { Images, type Image } from 'react-native-nitro-image';
import type { Photo } from 'react-native-vision-camera';
import { fitInside } from '../utils/imageProcessing';

interface ComposeOptions {
  aspectRatio: number;
  width?: number;
  height?: number;
  quality: number;
}

function stripFileScheme(uri: string) {
  return uri.startsWith('file://') ? uri.slice('file://'.length) : uri;
}

async function cropToRatio(image: Image, ratio: number): Promise<Image> {
  const current = image.width / image.height;
  if (Math.abs(current - ratio) < 0.01) return image;
  if (current > ratio) {
    const width = Math.round(image.height * ratio);
    const x = Math.round((image.width - width) / 2);
    return image.cropAsync(x, 0, x + width, image.height);
  }
  const height = Math.round(image.width / ratio);
  const y = Math.round((image.height - height) / 2);
  return image.cropAsync(0, y, image.width, y + height);
}

/**
 * Turns a captured photo into a JPEG file framed like the overlay, scaled down to fit
 * width x height, with the overlay PNG (same frame, transparent background) drawn on top.
 * Works on the photo's own pixels, so the overlay never lowers the output resolution.
 */
export async function composePhoto(
  photo: Photo,
  overlayUri: string | null,
  options: ComposeOptions
): Promise<string> {
  const original = await photo.toImageAsync();
  (photo as Photo & { dispose?: () => void }).dispose?.();

  const framed = await cropToRatio(original, options.aspectRatio);
  const size = fitInside(framed.width, framed.height, options.width, options.height);
  const base = size ? await framed.resizeAsync(size.width, size.height) : framed;

  let output = base;
  if (overlayUri) {
    const overlay = await Images.loadFromFileAsync(stripFileScheme(overlayUri));
    output = await base.renderIntoAsync(overlay, 0, 0, base.width, base.height);
  }

  const quality = Math.round(Math.min(1, Math.max(0, options.quality)) * 100);
  const path = await output.saveToTemporaryFileAsync('jpg', quality);
  return path.startsWith('file://') ? path : `file://${path}`;
}
