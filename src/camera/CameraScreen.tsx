import {
  useState,
  useEffect,
  useRef,
  useMemo,
  useCallback,
  type ComponentRef,
} from 'react';
import {
  View,
  StyleSheet,
  TouchableOpacity,
  Text,
  ActivityIndicator,
  Dimensions,
  Image,
  useWindowDimensions,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';
import {
  Camera,
  useCameraDevice,
  usePhotoOutput,
  type CameraRef,
} from 'react-native-vision-camera';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { useSharedValue, runOnJS } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CaptureButton } from './CaptureButton';
import { CameraOverlay } from './CameraOverlay';
import { useCameraSession } from './useCameraSession';
import { cameraManager } from '../CameraManager';
import {
  CloseIcon,
  RotateIcon,
  FlashIcon,
  GridIcon,
  RatioIcon,
} from './CameraIcons';
import { requestCameraPermission } from '../utils/permissions';
import { CropperScreen } from '../cropper/CropperScreen';
import { cropToAspectRatio, processImage } from '../utils/imageProcessing';
import { composePhoto } from './composePhoto';
import type {
  CameraOptions,
  CameraRenderContext,
  ImageResult,
} from '../types';

type FlashMode = 'on' | 'off';
type AspectRatio = '4:3' | '16:9' | '1:1';

const FLASH_CYCLE: FlashMode[] = ['off', 'on'];
const RATIO_CYCLE: AspectRatio[] = ['4:3', '16:9', '1:1'];

interface CameraScreenProps {
  options: CameraOptions;
  onCapture: (result: ImageResult) => void;
  onCancel: () => void;
  onError: (error: { code: string; message: string }) => void;
}

export function CameraScreen({
  options,
  onCapture,
  onCancel,
  onError,
}: CameraScreenProps) {
  const insets = useSafeAreaInsets();
  const [hasPermission, setHasPermission] = useState(false);
  const [cameraPosition, setCameraPosition] = useState<'front' | 'back'>(
    options.useFrontCamera ? 'front' : 'back'
  );
  const [isCapturing, setIsCapturing] = useState(false);
  const [capturedUri, setCapturedUri] = useState<string | null>(null);
  const [flashMode, setFlashMode] = useState<FlashMode>(
    options.flashMode ?? 'off'
  );
  const [showFlash] = useState(options.showFlash === true);
  const [showGrid, setShowGrid] = useState(options.showGrid === true);
  const [showAspectRatio] = useState(options.showAspectRatio === true);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(
    options.aspectRatio ?? '4:3'
  );
  const [showZoom] = useState(options.showZoom === true);
  const initialZoom = options.zoom ?? 1;
  // Camera prop must be a number — SharedValue requires react-native-vision-camera-worklets.
  const [zoom, setZoom] = useState(initialZoom);
  const zoomSv = useSharedValue(initialZoom);
  const baseZoomSv = useSharedValue(initialZoom);
  const cameraRef = useRef<CameraRef>(null);
  const isProcessingRef = useRef(false);
  const pendingZoomRef = useRef<number | null>(null);
  const zoomTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const device = useCameraDevice(cameraPosition);
  const photoOutput = usePhotoOutput({
    quality: 0.9,
    qualityPrioritization: 'balanced',
    containerFormat: 'jpeg',
  });
  const session = useCameraSession();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const [overlayActive, setOverlayActive] = useState(false);
  const [paused, setPaused] = useState(false);
  const [capturedAt, setCapturedAt] = useState<Date | null>(null);
  const [reviewUri, setReviewUri] = useState<string | null>(null);
  const overlayRef = useRef<ComponentRef<typeof View>>(null);
  const hasOverlay = typeof options.renderOverlay === 'function';
  const overlayMode = hasOverlay && overlayActive;
  const [topBarBottom, setTopBarBottom] = useState<number | null>(null);
  const [bottomBarTop, setBottomBarTop] = useState<number | null>(null);

  const frame = useMemo(() => {
    const areaTop = topBarBottom ?? insets.top + 56;
    const areaHeight = (bottomBarTop ?? windowHeight - insets.bottom - 124) - areaTop;
    const ratio = windowHeight >= windowWidth ? 3 / 4 : 4 / 3;
    let width = windowWidth;
    let height = width / ratio;
    if (height > areaHeight) {
      height = areaHeight;
      width = height * ratio;
    }
    width = Math.round(width);
    height = Math.round(height);
    return {
      width,
      height,
      left: Math.round((windowWidth - width) / 2),
      top: Math.round(areaTop + (areaHeight - height) / 2),
    };
  }, [windowWidth, windowHeight, topBarBottom, bottomBarTop, insets.top, insets.bottom]);

  const minZoom = device?.minZoom ?? 1;
  const maxZoom = device?.maxZoom ?? 10;

  // Apply zoom via controller (catches inactive-camera cancellations) + state for UI.
  // Do not pass SharedValue to <Camera zoom> — that needs vision-camera-worklets.
  const pushZoom = useCallback((value: number) => {
    setZoom(value);
    const controller = cameraRef.current?.controller;
    if (controller == null) return;
    void Promise.resolve(controller.setZoom(value)).catch(() => undefined);
  }, []);

  // Throttle JS zoom updates so pinch stays on the UI thread (SharedValue)
  // without setState-every-frame (Reanimated crash) or SharedValue-as-prop (worklets).
  const scheduleZoom = useCallback(
    (value: number) => {
      pendingZoomRef.current = value;
      if (zoomTimerRef.current != null) return;
      zoomTimerRef.current = setTimeout(() => {
        zoomTimerRef.current = null;
        if (pendingZoomRef.current != null) {
          pushZoom(pendingZoomRef.current);
        }
      }, 48);
    },
    [pushZoom]
  );

  const flushZoom = useCallback(
    (value: number) => {
      pendingZoomRef.current = value;
      if (zoomTimerRef.current != null) {
        clearTimeout(zoomTimerRef.current);
        zoomTimerRef.current = null;
      }
      pushZoom(value);
    },
    [pushZoom]
  );

  useEffect(() => {
    requestCameraPermission().then((granted) => {
      setHasPermission(granted);
    });
  }, []);

  useEffect(() => {
    zoomSv.value = 1;
    baseZoomSv.value = 1;
    setZoom(1);
  }, [cameraPosition, zoomSv, baseZoomSv]);

  useEffect(() => {
    return () => {
      if (zoomTimerRef.current != null) {
        clearTimeout(zoomTimerRef.current);
      }
    };
  }, []);

  const handlePreviewStarted = useCallback(() => {
    const value = zoomSv.value;
    setZoom(value);
    const controller = cameraRef.current?.controller;
    if (controller == null) return;
    void Promise.resolve(controller.setZoom(value)).catch(() => undefined);
  }, [zoomSv]);

  // Must stay before any early return (Rules of Hooks).
  const pinchGesture = useMemo(
    () =>
      Gesture.Pinch()
        .onBegin(() => {
          baseZoomSv.value = zoomSv.value;
        })
        .onUpdate((e) => {
          const next = Math.min(
            maxZoom,
            Math.max(minZoom, baseZoomSv.value * e.scale)
          );
          zoomSv.value = next;
          runOnJS(scheduleZoom)(next);
        })
        .onEnd(() => {
          runOnJS(flushZoom)(zoomSv.value);
        }),
    [minZoom, maxZoom, scheduleZoom, flushZoom, zoomSv, baseZoomSv]
  );

  if (options.overlays && options.overlays.length > 0) {
    return (
      <CameraOverlay
        options={options}
        onCapture={onCapture}
        onCancel={onCancel}
        onError={onError}
      />
    );
  }

  const toggleCamera = () => {
    setCameraPosition((prev) => (prev === 'back' ? 'front' : 'back'));
  };

  const cycleFlash = () => {
    setFlashMode((prev) => {
      const idx = FLASH_CYCLE.indexOf(prev);
      return FLASH_CYCLE[(idx + 1) % FLASH_CYCLE.length]!;
    });
  };

  const cycleAspectRatio = () => {
    setAspectRatio((prev) => {
      const idx = RATIO_CYCLE.indexOf(prev);
      return RATIO_CYCLE[(idx + 1) % RATIO_CYCLE.length]!;
    });
  };

  const captureWithOverlay = async () => {
    setCapturedAt(new Date());
    try {
      const photo = await photoOutput.capturePhoto(
        {
          flashMode: flashMode === 'on' ? 'on' : 'off',
          enableShutterSound: options.enableShutterSound === true,
        },
        {}
      );
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const overlayUri = overlayRef.current
        ? await captureRef(overlayRef, { format: 'png', result: 'tmpfile' })
        : null;
      const uri = await composePhoto(photo, overlayUri, {
        aspectRatio: frame.width / frame.height,
        width: options.width,
        height: options.height,
        quality: options.compressImageQuality ?? 0.8,
      });
      const review =
        typeof options.reviewCapture === 'function'
          ? options.reviewCapture()
          : options.reviewCapture !== false;
      if (review) {
        setReviewUri(uri);
        return;
      }
      onCapture(await processImage(uri, { ...options, compressImageQuality: 1 }));
    } finally {
      setCapturedAt(null);
    }
  };

  const confirmReview = async () => {
    if (!reviewUri || isProcessingRef.current) return;
    isProcessingRef.current = true;
    setIsCapturing(true);
    try {
      onCapture(
        await processImage(reviewUri, { ...options, compressImageQuality: 1 })
      );
    } catch (error: any) {
      onError({
        code: 'unknown',
        message: error?.message || 'Failed to process photo',
      });
    } finally {
      isProcessingRef.current = false;
      setIsCapturing(false);
    }
  };

  const handleCapture = async () => {
    if (!photoOutput || !session.isReady || isProcessingRef.current) return;
    isProcessingRef.current = true;
    setIsCapturing(true);

    try {
      if (overlayMode) {
        await captureWithOverlay();
        return;
      }

      const resolvedFlash = flashMode === 'on' ? ('on' as const) : ('off' as const);

      const photo = await photoOutput.capturePhotoToFile(
        { flashMode: resolvedFlash, enableShutterSound: options.enableShutterSound === true },
        {}
      );

      const photoPath = photo.filePath;
      let uri = photoPath.startsWith('file://')
        ? photoPath
        : `file://${photoPath}`;

      // Crop to selected aspect ratio if not 4:3
      if (aspectRatio !== '4:3') {
        try {
          uri = await cropToAspectRatio(uri, aspectRatio);
        } catch {
          // If crop fails, use original
        }
      }

      if (options.cropping) {
        setCapturedUri(uri);
      } else {
        onCapture(await processImage(uri, options));
      }
    } catch (error: any) {
      onError({
        code: 'camera_unavailable',
        message: error.message || 'Failed to capture photo',
      });
    } finally {
      isProcessingRef.current = false;
      setIsCapturing(false);
    }
  };

  const cropperLayer = capturedUri ? (
      <CropperScreen
        imageUri={capturedUri}
        options={{
          ...options,
          path: capturedUri,
          allowSkipCrop: options.allowSkipCrop !== false,
          skipCropOnError: options.skipCropOnError !== false,
        }}
        onCrop={onCapture}
        onCancel={() => setCapturedUri(null)}
        onSkip={onCapture}
        onError={(err) => {
          if (options.skipCropOnError !== false) {
            onCapture({
              path: capturedUri,
              width: 0,
              height: 0,
              mime: 'image/jpeg',
              size: 0,
            });
            return;
          }
          setCapturedUri(null);
          onError(err);
        }}
      />
  ) : null;

  const reviewLayer = reviewUri ? (
      <View style={[styles.container, { paddingTop: insets.top }]}>
        <Image
          source={{ uri: reviewUri }}
          style={styles.reviewImage}
          resizeMode="contain"
        />
        <View style={[styles.reviewBar, { paddingBottom: insets.bottom + 24 }]}>
          <TouchableOpacity
            style={[styles.reviewButton, options.reviewButtonStyle]}
            onPress={confirmReview}
            disabled={isCapturing}
            activeOpacity={0.7}
          >
            {isCapturing ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={[styles.reviewButtonText, options.reviewButtonTextStyle]}>CONFIRMAR</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.reviewButton, styles.reviewButtonSecondary, options.reviewButtonStyle]}
            onPress={() => setReviewUri(null)}
            disabled={isCapturing}
            activeOpacity={0.7}
          >
            <Text style={[styles.reviewButtonText, options.reviewButtonTextStyle]}>REFAZER</Text>
          </TouchableOpacity>
        </View>
      </View>
  ) : null;

  const coverLayer = cropperLayer ?? reviewLayer;

  const frameStyle = {
    position: 'absolute' as const,
    left: frame.left,
    top: frame.top,
    width: frame.width,
    height: frame.height,
  };

  const renderContext: CameraRenderContext = {
    frame: { width: frame.width, height: frame.height },
    capturedAt,
    cameraPosition,
    isCapturing,
    setOverlayActive,
    setPaused,
    setBackHandler: cameraManager.setBackHandler,
  };

  if (!hasPermission) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="white" />
        <Text style={styles.permissionText}>
          Solicitando permissao de camera...
        </Text>
      </View>
    );
  }

  if (device == null) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.permissionText}>
          Nenhum dispositivo de camera encontrado.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
    <GestureDetector gesture={pinchGesture}>
      <View style={styles.container}>
        <View
          collapsable={false}
          style={hasOverlay ? [frameStyle, styles.frameClip] : StyleSheet.absoluteFill}
        >
          <Camera
            ref={cameraRef}
            style={StyleSheet.absoluteFill}
            device={device}
            isActive={session.isActive && !paused && coverLayer == null}
            outputs={[photoOutput]}
            resizeMode="cover"
            orientationSource={overlayMode ? 'interface' : undefined}
            onPreviewStarted={handlePreviewStarted}
            onStarted={session.onStarted}
            onStopped={session.onStopped}
            onInterruptionStarted={session.onInterruptionStarted}
            onInterruptionEnded={session.onInterruptionEnded}
          />
        </View>

        {/* Grid overlay */}
        {showGrid && (
          <View style={[styles.gridContainer]} pointerEvents="none">
            <View
              style={[styles.gridLine, styles.gridVertical, { left: '33.33%' }]}
            />
            <View
              style={[styles.gridLine, styles.gridVertical, { left: '66.66%' }]}
            />
            <View
              style={[
                styles.gridLine,
                styles.gridHorizontal,
                { top: '33.33%' },
              ]}
            />
            <View
              style={[
                styles.gridLine,
                styles.gridHorizontal,
                { top: '66.66%' },
              ]}
            />
          </View>
        )}

        {/* Aspect ratio guide overlays */}
        {showAspectRatio && aspectRatio !== '4:3' && (
          <AspectRatioGuide ratio={aspectRatio} />
        )}

        {/* Top bar gradient overlay */}
        {!hasOverlay && (
          <View style={[styles.topGradient, { height: insets.top + 80 }, options.topBarGradientStyle]} />
        )}

        {/* Top bar */}
        {options.renderTopBar ? (
          options.renderTopBar({
            onCancel,
            toggleCamera,
            flashMode,
            cycleFlash,
            showGrid,
            setShowGrid,
          })
        ) : (
          <View
            style={[styles.topBar, { paddingTop: insets.top }, options.topBarStyle]}
            onLayout={(e) => setTopBarBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height)}
          >
            {options.renderCloseButton ? (
              options.renderCloseButton({ onPress: onCancel })
            ) : (
              <TouchableOpacity
                onPress={onCancel}
                style={[styles.iconButton, options.iconButtonStyle]}
                activeOpacity={0.7}
              >
                <CloseIcon size={22} color="white" />
              </TouchableOpacity>
            )}

            {(showFlash || options.showGrid === true) && (
              <View style={[styles.topCenterButtons, options.topCenterButtonsStyle]}>
                {showFlash && (
                  options.renderFlashButton ? (
                    options.renderFlashButton({ onPress: cycleFlash, flashMode })
                  ) : (
                    <TouchableOpacity
                      onPress={cycleFlash}
                      style={[styles.iconButton, options.iconButtonStyle]}
                      activeOpacity={0.7}
                    >
                      <FlashIcon size={22} color="white" mode={flashMode} />
                    </TouchableOpacity>
                  )
                )}

                {options.showGrid === true && (
                  options.renderGridButton ? (
                    options.renderGridButton({ onPress: () => setShowGrid((prev) => !prev), showGrid })
                  ) : (
                    <TouchableOpacity
                      onPress={() => setShowGrid((prev) => !prev)}
                      style={[
                        styles.iconButton,
                        options.iconButtonStyle,
                        showGrid && styles.iconButtonActive,
                      ]}
                      activeOpacity={0.7}
                    >
                      <GridIcon size={20} color="white" />
                    </TouchableOpacity>
                  )
                )}
              </View>
            )}

          </View>
        )}

        {hasOverlay && (
          <View
            ref={overlayRef}
            collapsable={false}
            pointerEvents="none"
            style={frameStyle}
          >
            {options.renderOverlay!(renderContext)}
          </View>
        )}

        {/* Bottom bar gradient overlay */}
        {!hasOverlay && (
          <View
            style={[
              styles.bottomGradient,
              { height: 120 + insets.bottom },
              options.bottomGradientStyle,
            ]}
          />
        )}

        {/* Bottom bar */}
        {options.renderBottomBar ? (
          options.renderBottomBar({
            handleCapture,
            isCapturing,
            aspectRatio,
            cycleAspectRatio,
            zoom,
          })
        ) : (
          <View
            style={[
              styles.bottomBar,
              { paddingBottom: 28 + insets.bottom },
              options.bottomBarStyle,
            ]}
            onLayout={(e) => setBottomBarTop(e.nativeEvent.layout.y)}
          >
            <View style={[styles.bottomBarRow, options.bottomBarRowStyle]}>
              {showAspectRatio && (
                options.renderRatioButton ? (
                  options.renderRatioButton({ onPress: cycleAspectRatio, aspectRatio })
                ) : (
                  <TouchableOpacity
                    onPress={cycleAspectRatio}
                    style={[styles.ratioButton, options.ratioButtonStyle]}
                    activeOpacity={0.7}
                  >
                    <RatioIcon size={20} color="white" ratio={aspectRatio} />
                  </TouchableOpacity>
                )
              )}

              {options.renderCaptureButton ? (
                options.renderCaptureButton({ onPress: handleCapture, disabled: isCapturing })
              ) : (
                <CaptureButton onPress={handleCapture} disabled={isCapturing} />
              )}

              {showZoom && (
                <View style={[styles.zoomIndicator, options.zoomIndicatorStyle]}>
                  <Text style={[styles.zoomText, options.zoomTextStyle]}>
                    {zoom >= 10
                      ? `${Math.round(zoom)}x`
                      : `${zoom.toFixed(1)}x`}
                  </Text>
                </View>
              )}
            </View>

            <View style={[styles.rotateSlot, { bottom: 28 + insets.bottom }]}>
              {options.renderRotateButton ? (
                options.renderRotateButton({ onPress: toggleCamera })
              ) : (
                <TouchableOpacity
                  onPress={toggleCamera}
                  style={[styles.rotateButton, options.iconButtonStyle]}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel="Virar camera"
                >
                  <RotateIcon size={22} color="white" />
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {options.renderControls && (
          <View style={styles.controlsLayer} pointerEvents="box-none">
            {options.renderControls(renderContext)}
          </View>
        )}
      </View>
    </GestureDetector>
    {coverLayer != null && (
      <View style={[StyleSheet.absoluteFill, styles.coverLayer]}>{coverLayer}</View>
    )}
    </View>
  );
}

function AspectRatioGuide({ ratio }: { ratio: AspectRatio }) {
  const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');

  let guideWidth: number;
  let guideHeight: number;

  if (ratio === '16:9') {
    guideWidth = SCREEN_W;
    guideHeight = SCREEN_W * (9 / 16);
  } else if (ratio === '1:1') {
    guideWidth = SCREEN_W;
    guideHeight = SCREEN_W;
  } else {
    return null;
  }

  const topPx = (SCREEN_H - guideHeight) / 2;
  const sidePx = (SCREEN_W - guideWidth) / 2;
  const topPct = (topPx / SCREEN_H) * 100;
  const sidePct = (sidePx / SCREEN_W) * 100;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: `${topPct}%`,
          backgroundColor: 'rgba(0,0,0,0.3)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: `${topPct}%`,
          backgroundColor: 'rgba(0,0,0,0.3)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: `${topPct}%`,
          bottom: `${topPct}%`,
          left: 0,
          width: `${sidePct}%`,
          backgroundColor: 'rgba(0,0,0,0.3)',
        }}
      />
      <View
        style={{
          position: 'absolute',
          top: `${topPct}%`,
          bottom: `${topPct}%`,
          right: 0,
          width: `${sidePct}%`,
          backgroundColor: 'rgba(0,0,0,0.3)',
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'black',
  },
  coverLayer: {
    zIndex: 100,
    elevation: 100,
  },
  center: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  permissionText: {
    color: 'white',
    fontSize: 16,
    marginTop: 12,
    textAlign: 'center',
  },
  frameClip: {
    overflow: 'hidden',
  },
  topGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.35)',
    zIndex: 5,
  },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingBottom: 16,
    zIndex: 10,
  },
  topCenterButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconButtonActive: {
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
  bottomGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.4)',
    zIndex: 5,
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingTop: 24,
    paddingBottom: 28,
    zIndex: 10,
  },
  bottomBarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
  },
  ratioButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  zoomIndicator: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  zoomText: {
    color: 'white',
    fontSize: 12,
    fontWeight: '600',
  },
  rotateSlot: {
    position: 'absolute',
    right: 16,
    height: 72,
    justifyContent: 'center',
  },
  rotateButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlsLayer: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
  },
  reviewImage: {
    flex: 1,
  },
  reviewBar: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    paddingTop: 20,
    paddingHorizontal: 24,
    backgroundColor: 'black',
  },
  reviewButton: {
    flex: 1,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#5f8dd3',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reviewButtonSecondary: {
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  reviewButtonText: {
    color: 'white',
    fontSize: 15,
    fontWeight: '700',
  },
  gridContainer: {
    ...StyleSheet.absoluteFill,
  },
  gridLine: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.3)',
  },
  gridVertical: {
    width: 1,
    top: 0,
    bottom: 0,
  },
  gridHorizontal: {
    height: 1,
    left: 0,
    right: 0,
  },
});
