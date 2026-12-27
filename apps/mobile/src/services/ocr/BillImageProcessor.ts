import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { NativeModules, Platform } from 'react-native';
import { EnhanceImageOptions, EnhanceImageResult, ImageQualityReport } from './types';

interface TripMateOcrNative {
  analyzeImageQuality: (imageUri: string) => Promise<ImageQualityReport>;
  enhanceImageForOcr: (
    imageUri: string,
    options?: EnhanceImageOptions | null
  ) => Promise<EnhanceImageResult>;
}

const nativeOcr: TripMateOcrNative | undefined = NativeModules?.TripMateOcr;

export class BillImageProcessor {
  /**
   * Runs genuine Android bitmap pixel quality analysis (resolution, brightness,
   * contrast standard deviation, and Laplacian variance sharpness).
   */
  static async analyzeQuality(imageUri: string): Promise<ImageQualityReport | null> {
    if (Platform.OS !== 'android' || !nativeOcr?.analyzeImageQuality) {
      return null;
    }
    try {
      return await nativeOcr.analyzeImageQuality(imageUri);
    } catch (err) {
      console.warn('[BillImageProcessor] Quality analysis skipped:', err);
      return null;
    }
  }

  /**
   * Prepares a receipt image for maximum OCR accuracy WITHOUT modifying the original file.
   * Uses the native Kotlin Canvas/ColorMatrix pipeline on Android (EXIF rotation,
   * smart downscaling, contrast boost, brightness normalization, optional grayscale for faint thermal bills),
   * and falls back to SDK 58 `ImageManipulator.manipulate()` if native enhancement isn't available.
   */
  static async prepareForOcr(
    originalUri: string,
    qualityReport: ImageQualityReport | null,
    options: EnhanceImageOptions = {}
  ): Promise<EnhanceImageResult> {
    const contrast =
      options.contrast ??
      (qualityReport?.isLowContrast ? 1.42 : qualityReport?.isOverexposed ? 1.3 : 1.2);
    const brightness =
      options.brightness ??
      (qualityReport?.isTooDark ? 26 : qualityReport?.isOverexposed ? -18 : 6);
    const grayscale =
      options.grayscale ??
      Boolean(qualityReport?.isLowContrast || qualityReport?.isTooDark);
    const maxDimension = options.maxDimension ?? 2200;

    if (Platform.OS === 'android' && nativeOcr?.enhanceImageForOcr) {
      try {
        return await nativeOcr.enhanceImageForOcr(originalUri, {
          ...options,
          contrast,
          brightness,
          grayscale,
          maxDimension,
        });
      } catch (err) {
        console.warn('[BillImageProcessor] Native enhancement failed, falling back:', err);
      }
    }

    const ctx = ImageManipulator.manipulate(originalUri);
    if (options.rotateDegrees && options.rotateDegrees % 360 !== 0) {
      ctx.rotate(options.rotateDegrees);
    }
    if (options.crop) {
      ctx.crop({
        originX: Math.max(0, Math.round(options.crop.x)),
        originY: Math.max(0, Math.round(options.crop.y)),
        width: Math.max(10, Math.round(options.crop.width)),
        height: Math.max(10, Math.round(options.crop.height)),
      });
    }
    ctx.resize({ width: Math.min(maxDimension, 1800) });

    const rendered = await ctx.renderAsync();
    const saved = await rendered.saveAsync({
      compress: 0.92,
      format: SaveFormat.JPEG,
    });

    return {
      uri: saved.uri,
      width: saved.width,
      height: saved.height,
      fileSizeBytes: 0,
    };
  }

  /**
   * Rotates a receipt photo by +90° (clockwise) and saves a new image URI.
   */
  static async rotateImage90(imageUri: string): Promise<EnhanceImageResult> {
    const rendered = await ImageManipulator.manipulate(imageUri).rotate(90).renderAsync();
    const saved = await rendered.saveAsync({
      compress: 0.94,
      format: SaveFormat.JPEG,
    });
    return {
      uri: saved.uri,
      width: saved.width,
      height: saved.height,
      fileSizeBytes: 0,
    };
  }

  /**
   * Crops a receipt photo using pixel coordinates in oriented image space.
   */
  static async cropImage(
    imageUri: string,
    crop: { x: number; y: number; width: number; height: number }
  ): Promise<EnhanceImageResult> {
    const rendered = await ImageManipulator.manipulate(imageUri)
      .crop({
        originX: Math.max(0, Math.round(crop.x)),
        originY: Math.max(0, Math.round(crop.y)),
        width: Math.max(10, Math.round(crop.width)),
        height: Math.max(10, Math.round(crop.height)),
      })
      .renderAsync();
    const saved = await rendered.saveAsync({
      compress: 0.94,
      format: SaveFormat.JPEG,
    });
    return {
      uri: saved.uri,
      width: saved.width,
      height: saved.height,
      fileSizeBytes: 0,
    };
  }
}
