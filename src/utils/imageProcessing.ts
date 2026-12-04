import { getCacheFilePath } from './cache';
import type { ImageResult, BaseOptions } from '../types';

const { NativeModules, Platform, PixelRatio } = require('react-native');
const { ImageHub } = NativeModules;

/**
 * Size that fits (srcW, srcH) inside the maxW x maxH box keeping the aspect
 * ratio. Returns null when no resize is needed (no box, or already fits).
 */
export function fitInside(
  srcW: number,
  srcH: number,
  maxW?: number,
  maxH?: number
): { width: number; height: number } | null {
  const boxW = maxW || maxH;
  const boxH = maxH || maxW;
  if (!boxW || !boxH || !srcW || !srcH) return null;
  const scale = Math.min(boxW / srcW, boxH / srcH);
  if (scale >= 1) return null;
  return {
    width: Math.max(1, Math.round(srcW * scale)),
    height: Math.max(1, Math.round(srcH * scale)),
  };
}

/**
 * iOS draws into a context at screen scale (UIGraphicsBeginImageContextWithOptions
 * with scale 0.0), so the native side expects points, not pixels.
 */
export function toNativeSize(size: { width: number; height: number }) {
  if (Platform.OS !== 'ios') return size;
  const ratio = PixelRatio.get();
  return {
    width: Math.max(1, Math.round(size.width / ratio)),
    height: Math.max(1, Math.round(size.height / ratio)),
  };
}

/**
 * Process an image: read dimensions, compress, optionally generate base64.
 * width/height are a bounding box: the image is scaled down to fit inside it
 * keeping the aspect ratio, never stretched or upscaled.
 */
export async function processImage(
  uri: string,
  options: BaseOptions = {}
): Promise<ImageResult> {
  const quality = options.compressImageQuality ?? 0.8;
  const includeBase64 = options.includeBase64 ?? false;

  // Get image info (width, height, mime, size)
  const info = await getImageInfo(uri);

  const size = fitInside(info.width, info.height, options.width, options.height);

  // If compression is needed, process the image
  if (quality < 1.0 || size) {
    const processedUri = await compressImage(uri, {
      quality,
      ...(size ? toNativeSize(size) : {}),
    });

    const processedInfo = await getImageInfo(processedUri);

    let base64: string | undefined;
    if (includeBase64) {
      base64 = await readBase64(processedUri);
    }

    return {
      path: processedUri,
      width: processedInfo.width,
      height: processedInfo.height,
      mime: processedInfo.mime,
      size: processedInfo.size,
      data: base64,
      modificationDate: processedInfo.modificationDate,
    };
  }

  // No compression needed
  let base64: string | undefined;
  if (includeBase64) {
    base64 = await readBase64(uri);
  }

  return {
    path: uri,
    width: info.width,
    height: info.height,
    mime: info.mime,
    size: info.size,
    data: base64,
    modificationDate: info.modificationDate,
  };
}

/**
 * Get image metadata (width, height, mime, size).
 */
async function getImageInfo(uri: string): Promise<{
  width: number;
  height: number;
  mime: string;
  size: number;
  modificationDate?: string;
}> {
  return ImageHub.getImageInfo(uri);
}

/**
 * Compress an image with optional resize.
 */
async function compressImage(
  uri: string,
  options: { quality: number; width?: number; height?: number }
): Promise<string> {
  const outputPath = await getCacheFilePath('jpg');
  return ImageHub.compressImage(uri, outputPath, options);
}

/**
 * Read image as base64 string.
 */
async function readBase64(uri: string): Promise<string> {
  return ImageHub.readBase64(uri);
}

/**
 * Get image dimensions without full processing.
 */
export async function getImageDimensions(
  uri: string
): Promise<{ width: number; height: number }> {
  const info = await getImageInfo(uri);
  return { width: info.width, height: info.height };
}

/**
 * Crop an image to match the selected aspect ratio.
 * Center-crops the image to fit the target ratio.
 */
export async function cropToAspectRatio(
  uri: string,
  ratio: '4:3' | '16:9' | '1:1'
): Promise<string> {
  const info = await getImageInfo(uri);
  const srcW = info.width;
  const srcH = info.height;

  let targetRatio: number;
  if (ratio === '16:9') {
    targetRatio = 16 / 9;
  } else if (ratio === '1:1') {
    targetRatio = 1;
  } else {
    targetRatio = 4 / 3;
  }

  const srcRatio = srcW / srcH;

  let cropW: number;
  let cropH: number;
  let offsetX: number;
  let offsetY: number;

  if (srcRatio > targetRatio) {
    // Source is wider than target — crop sides
    cropH = srcH;
    cropW = Math.round(srcH * targetRatio);
    offsetX = Math.round((srcW - cropW) / 2);
    offsetY = 0;
  } else {
    // Source is taller than target — crop top/bottom
    cropW = srcW;
    cropH = Math.round(srcW / targetRatio);
    offsetX = 0;
    offsetY = Math.round((srcH - cropH) / 2);
  }

  const result = await ImageHub.cropImage(
    uri,
    offsetX,
    offsetY,
    cropW,
    cropH,
    0,
    0,
    0.9,
    'jpeg',
    false
  );

  return result.uri;
}
