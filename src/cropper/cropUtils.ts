import type { ImageResult, BaseOptions, CropData } from '../types';
import { fitInside, toNativeSize } from '../utils/imageProcessing';

const { NativeModules } = require('react-native');
const { ImageHub } = NativeModules;

/**
 * Apply crop to an image using the crop data from gestures.
 */
export async function applyCrop(
  imageUri: string,
  cropData: CropData,
  options: BaseOptions = {}
): Promise<ImageResult> {
  const quality = options.compressImageQuality ?? 0.8;
  const includeBase64 = options.includeBase64 ?? false;
  const size = fitInside(
    cropData.width,
    cropData.height,
    options.width ?? 500,
    options.height ?? 500
  );
  // 0 x 0 tells the native side to keep the cropped size.
  const nativeSize = size ? toNativeSize(size) : { width: 0, height: 0 };

  try {
    const result = await ImageHub.cropImage(
      imageUri,
      cropData.x,
      cropData.y,
      cropData.width,
      cropData.height,
      nativeSize.width,
      nativeSize.height,
      quality,
      'jpeg',
      includeBase64
    );

    return {
      path: result.uri,
      width: size?.width ?? cropData.width,
      height: size?.height ?? cropData.height,
      mime: result.type || 'image/jpeg',
      size: result.size,
      data: result.base64,
    };
  } catch (error: any) {
    throw {
      code: 'crop_failed',
      message: error.message || 'Failed to crop image',
    };
  }
}

/**
 * Calculate crop data from gesture state and image dimensions.
 */
export function calculateCropData(
  imageWidth: number,
  imageHeight: number,
  cropAreaWidth: number,
  cropAreaHeight: number,
  scale: number,
  translateX: number,
  translateY: number
): CropData {
  // Calculate the visible area of the image within the crop window
  const visibleWidth = cropAreaWidth / scale;
  const visibleHeight = cropAreaHeight / scale;

  // Center offset
  const offsetX = (imageWidth - visibleWidth) / 2;
  const offsetY = (imageHeight - visibleHeight) / 2;

  // Apply translation
  const x = Math.max(0, offsetX - translateX / scale);
  const y = Math.max(0, offsetY - translateY / scale);

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(Math.min(visibleWidth, imageWidth)),
    height: Math.round(Math.min(visibleHeight, imageHeight)),
  };
}

/**
 * Get image dimensions using native module.
 * Prefers the materialized local `path` when native copied a content:// URI.
 */
export async function getImageDimensions(uri: string): Promise<{
  width: number;
  height: number;
  path?: string;
}> {
  const info = await ImageHub.getImageInfo(uri);
  return {
    width: info.width,
    height: info.height,
    path: info.path,
  };
}

/**
 * Ensure the URI is a stable local file:// path (copies content:// on Android).
 */
export async function ensureLocalImageUri(uri: string): Promise<string> {
  if (uri.startsWith('file://') || uri.startsWith('/')) {
    return uri.startsWith('file://') ? uri : `file://${uri}`;
  }
  const info = await ImageHub.getImageInfo(uri);
  if (info?.path) {
    return info.path;
  }
  return uri;
}

