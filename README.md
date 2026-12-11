# react-native-image-hub

A modern, highly customizable React Native image picker library supporting custom camera capture (powered by `react-native-vision-camera`), native gallery selection, and a custom image cropper screen.

---

## Installation

```sh
npm install react-native-image-hub
# or
yarn add react-native-image-hub
```

Make sure to install and configure the following required peer dependencies:
* `react-native-gesture-handler`
* `react-native-reanimated`
* `react-native-safe-area-context`
* `react-native-svg`
* `react-native-vision-camera`

---

## Basic Usage

### Import

```javascript
import { ImagePicker } from 'react-native-image-hub';
```

### 1. Open Camera to Capture Photo
```javascript
const image = await ImagePicker.openCamera({
  cropping: true,
  width: 500,
  height: 500,
  showFlash: true,
  showGrid: true,
});
```

### 2. Open Gallery Picker
```javascript
const images = await ImagePicker.openPicker({
  multiple: false,
  cropping: true,
  width: 400,
  height: 400,
});
```

### 3. Open Cropper Manually
```javascript
const cropped = await ImagePicker.openCropper({
  path: 'file://path/to/image.jpg',
  width: 300,
  height: 300,
});
```

---

## Advanced UI Customization

The camera UI (both in normal mode and overlay mode) can be customized using style objects or complete custom render functions. This is helpful to adjust for device-specific issues, such as avoiding the top bar gluing to the notification area/statusBar in production, or swapping default icons with your own custom PNGs/SVGs.

### Example: Fixing Safe Area offsets and Customizing Styles
```javascript
const image = await ImagePicker.openCamera({
  cropping: true,
  // Push the top bar away from the notification area on certain Android/iOS models in production
  topBarStyle: {
    paddingTop: 48,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  bottomBarStyle: {
    backgroundColor: 'rgba(0, 0, 0, 0.7)',
    paddingBottom: 24,
  },
  iconButtonStyle: {
    backgroundColor: '#333333',
    borderRadius: 8,
  },
});
```

### Example: Replacing Camera Buttons with Custom Icons / SVGs
```javascript
import { TouchableOpacity, Image } from 'react-native';

const image = await ImagePicker.openCamera({
  cropping: true,
  // Custom Close Button
  renderCloseButton: ({ onPress }) => (
    <TouchableOpacity onPress={onPress}>
      <Image source={require('./assets/custom-close.png')} style={{ width: 28, height: 28 }} />
    </TouchableOpacity>
  ),
  // Custom Capture Button
  renderCaptureButton: ({ onPress, disabled }) => (
    <TouchableOpacity onPress={onPress} disabled={disabled} style={{ opacity: disabled ? 0.5 : 1 }}>
      <Image source={require('./assets/custom-shutter.png')} style={{ width: 72, height: 72 }} />
    </TouchableOpacity>
  ),
});
```

---

## API Reference

### CameraOptions

| Property | Type | Description |
| :--- | :--- | :--- |
| `useFrontCamera` | `boolean` | Use front camera instead of back (default: `false`). |
| `enableShutterSound` | `boolean` | Enable camera shutter sound (default: `false`). |
| `flashMode` | `'on' \| 'off'` | Camera initial flash mode (default: `'off'`). |
| `showFlash` | `boolean` | Show flash toggle button (default: `false`). |
| `showGrid` | `boolean` | Show rule of thirds grid lines (default: `false`). |
| `showAspectRatio` | `boolean` | Show aspect ratio toggle button (default: `false`). |
| `aspectRatio` | `'4:3' \| '16:9' \| '1:1'` | Camera aspect ratio (default: `'4:3'`). |
| `showZoom` | `boolean` | Show current zoom indicator (default: `false`). |
| `zoom` | `number` | Initial zoom level (default: `1`). |
| `cropping` | `boolean` | Automatically open cropper screen after capture (default: `false`). |
| `width` | `number` | Max output width. The image is scaled down to fit `width` x `height` keeping its aspect ratio, never stretched or upscaled (default: `500`). |
| `height` | `number` | Max output height, see `width` (default: `500`). |
| `includeBase64` | `boolean` | Include base64 string representation in the result (default: `false`). |
| `compressImageQuality`| `number` | Compression factor between `0.0` and `1.0` (default: `0.8`). |
| `overlays` | `CameraOverlayItem[]` | List of transparent/SVG overlays to display on top of the camera viewfinder. |
| `mergeOverlay` | `boolean` | Merge overlays onto the final captured image (default: `false`). |
| `showConfirmModal` | `boolean` | Show confirmation card before returning merged overlay image (default: `true`). |

#### Custom Style Props
| Property | Type | Description |
| :--- | :--- | :--- |
| `topBarStyle` | `StyleProp<ViewStyle>` | Style object for the top bar container. |
| `bottomBarStyle` | `StyleProp<ViewStyle>` | Style object for the bottom bar container. |
| `topBarGradientStyle` | `StyleProp<ViewStyle>` | Style object for the top gradient background. |
| `bottomGradientStyle` | `StyleProp<ViewStyle>` | Style object for the bottom gradient background. |
| `topCenterButtonsStyle`| `StyleProp<ViewStyle>` | Style object for the container wrapping flash and grid toggles. |
| `bottomBarRowStyle` | `StyleProp<ViewStyle>` | Style object for the bottom row layout. |
| `iconButtonStyle` | `StyleProp<ViewStyle>` | Base styling for the small round icons. |
| `ratioButtonStyle` | `StyleProp<ViewStyle>` | Style object for the aspect ratio toggle button. |
| `zoomIndicatorStyle` | `StyleProp<ViewStyle>` | Style object for the zoom level badge container. |
| `zoomTextStyle` | `StyleProp<TextStyle>` | Style object for the zoom badge text. |
| `reviewCapture` | `boolean \| (() => boolean)` | Shows the confirm screen (CONFIRMAR / REFAZER) after an overlay capture. A function is read at capture time. Default `true`. |
| `reviewButtonStyle` | `StyleProp<ViewStyle>` | Style for the CONFIRMAR / REFAZER buttons of the overlay confirm screen. |
| `reviewButtonTextStyle` | `StyleProp<TextStyle>` | Style for the text of those buttons. |

#### Custom Render Props
| Property | Type | Description |
| :--- | :--- | :--- |
| `renderCloseButton` | `(props: { onPress: () => void }) => ReactNode` | Render function for close/exit button. |
| `renderRotateButton` | `(props: { onPress: () => void }) => ReactNode` | Render function for rotate/switch camera button. |
| `renderFlashButton` | `(props: { onPress: () => void, flashMode: 'on' \| 'off' }) => ReactNode` | Render function for flash toggle button. |
| `renderGridButton` | `(props: { onPress: () => void, showGrid: boolean }) => ReactNode` | Render function for rule of thirds grid button. |
| `renderRatioButton` | `(props: { onPress: () => void, aspectRatio: string }) => ReactNode` | Render function for aspect ratio toggle button. |
| `renderCaptureButton`| `(props: { onPress: () => void, disabled: boolean }) => ReactNode` | Render function for the main capture button. |
| `renderTopBar` | `(props: CustomTopBarProps) => ReactNode` | Replace the entire top bar. |
| `renderBottomBar` | `(props: CustomBottomBarProps) => ReactNode` | Replace the entire bottom bar. |
| `renderOverlay` | `(context: CameraRenderContext) => ReactNode` | Custom content (stamp, guide, watermark) drawn over the camera inside the photo frame. While overlay mode is on it is merged into the photo at full resolution. |
| `renderControls` | `(context: CameraRenderContext) => ReactNode` | Extra controls (buttons, settings panels) drawn over the whole camera screen. |

### Custom overlay (stamp / timemark)

`renderOverlay` draws anything over the viewfinder; `context.setOverlayActive(true)` turns overlay mode on. In overlay mode the camera:

- shows a 3:4 frame (4:3 in landscape) between the top and bottom bars and draws the overlay inside it, so the preview matches the photo and no control covers it. With `renderOverlay` set the frame is always shown, so turning the overlay on does not resize the preview;
- takes the photo, renders the overlay to a transparent PNG (`react-native-view-shot`) and draws it over the photo with `react-native-nitro-image` at the photo's own resolution, then fits `width` x `height`;
- skips the cropper and shows a confirm screen (CONFIRMAR / REFAZER), unless `reviewCapture` is `false`. The camera stays mounted and paused under the confirm screen, so REFAZER reuses the same session.

| `CameraRenderContext` | Type | Description |
| :--- | :--- | :--- |
| `frame` | `{ width: number; height: number }` | Size of the photo frame the overlay is drawn into. |
| `capturedAt` | `Date \| null` | Capture moment while the photo is processed, to freeze a clock in the stamp. |
| `cameraPosition` | `'front' \| 'back'` | Camera in use. |
| `isCapturing` | `boolean` | True while a photo is captured or composed. |
| `setOverlayActive` | `(active: boolean) => void` | Turns overlay mode on or off. |
| `setPaused` | `(paused: boolean) => void` | Pauses the camera session, e.g. while a settings panel covers it. |
| `setBackHandler` | `(handler: (() => boolean) \| null) => void` | Android back button: return `true` to keep the camera open (e.g. close a panel first). |

```tsx
function Stamp({ context }: { context: CameraRenderContext }) {
  const { setOverlayActive, frame, capturedAt } = context;
  useEffect(() => setOverlayActive(true), [setOverlayActive]);
  return <Text style={{ position: 'absolute', bottom: 12, left: 12, fontSize: frame.width / 20 }}>{(capturedAt ?? new Date()).toLocaleString()}</Text>;
}

ImagePicker.openCamera({ renderOverlay: (context) => <Stamp context={context} /> });
```

---

### PickerOptions

| Property | Type | Description |
| :--- | :--- | :--- |
| `multiple` | `boolean` | Allow multi-selection of photos (default: `false`). |
| `maxFiles` | `number` | Limit total images when `multiple: true` (default: `5`). |
| `cropping` | `boolean` | Automatically open cropper screen after selection (default: `false`). |
| `width` | `number` | Max output width. The image is scaled down to fit `width` x `height` keeping its aspect ratio, never stretched or upscaled (default: `500`). |
| `height` | `number` | Max output height, see `width` (default: `500`). |
| `includeBase64` | `boolean` | Include base64 string representation in the result (default: `false`). |
| `compressImageQuality`| `number` | Compression factor between `0.0` and `1.0` (default: `0.8`). |

---

### CropperOptions

| Property | Type | Description |
| :--- | :--- | :--- |
| `path` | `string` | **Required**. File path / URI of the image to load into the cropper. |
| `width` | `number` | Max output width. The image is scaled down to fit `width` x `height` keeping its aspect ratio, never stretched or upscaled (default: `500`). |
| `height` | `number` | Max output height, see `width` (default: `500`). |
| `styles` | `CropperStyles` | Customize the layout/colors of the cropper UI. |

#### CropperStyles Options
| Property | Type | Description |
| :--- | :--- | :--- |
| `backgroundColor` | `string` | Cropper container background (default: `'black'`). |
| `toolbarBackground` | `string` | Toolbar background color (default: `'white'`). |
| `toolbarTitleColor` | `string` | Color of the header title text (default: `'#333'`). |
| `toolbarTitleSize` | `number` | Font size of the header title (default: `17`). |
| `toolbarBorderColor` | `string` | Bottom border of the toolbar (default: `'#ccc'`). |
| `confirmColor` | `string` | Text color of the confirm button. |
| `cancelColor` | `string` | Text color of the cancel button. |
| `confirmSize` | `number` | Font size of the confirm button (default: `16`). |
| `cancelSize` | `number` | Font size of the cancel button (default: `16`). |
| `overlayColor` | `string` | Color outside the crop viewport boundaries (default: `'rgba(0,0,0,0.5)'`). |
| `borderColor` | `string` | Border line of the active crop viewport box (default: `'#5f8dd3'`). |
| `borderWidth` | `number` | Border line thickness of the crop viewport box (default: `2`). |
| `gridColor` | `string` | Rule of thirds crop grid line color (default: `'rgba(255,255,255,0.3)'`). |
| `handleColor` | `string` | Corner drag handle color (default: same as `borderColor`). |
| `processingBackground`| `string` | Processing dialog backdrop overlay (default: `'rgba(0,0,0,0.5)'`). |
| `processingCardBackground`| `string`| Processing dialog box background (default: `'white'`). |
| `processingTextColor` | `string` | Processing indicator text color (default: `'#333'`). |

---

## Cropper fallbacks & events

| Property | Type | Description |
| :--- | :--- | :--- |
| `allowSkipCrop` | `boolean` | Show **Usar original** in the cropper toolbar (default: `true`). |
| `skipCropOnError` | `boolean` | If the cropper fails to open/load/process, still return the image (default: `true`). |
| `cropperSkipText` | `string` | Label for the skip button (default: `'Usar original'`). |
| `onCropperEvent` | `(event) => void` | Per-call lifecycle callback. |

```javascript
import { ImagePicker } from 'react-native-image-hub';

const unsubscribe = ImagePicker.addCropperListener((event) => {
  // open | ready | confirm | cancel | skip | error | dismiss
  console.log('cropper', event);
});

await ImagePicker.openPicker({
  cropping: true,
  allowSkipCrop: true,
  skipCropOnError: true,
  onCropperEvent: (event) => console.log(event),
});
```

Gallery selection on Android uses the **system Photo Picker** (`MediaStore.ACTION_PICK_IMAGES` on API 33+), not `ACTION_PICK` + `createChooser` — HyperOS/MIUI was injecting Camera into the chooser and prompting for camera permission when the user only tapped Gallery. Selected `content://` URIs are materialized into a local `file://` cache before the cropper (important on Xiaomi). The cropper Modal also waits briefly after the gallery Activity returns and ignores spurious back/dismiss events.

---

## Contributing

- [Development workflow](CONTRIBUTING.md#development-workflow)
- [Sending a pull request](CONTRIBUTING.md#sending-a-pull-request)
- [Code of conduct](CODE_OF_CONDUCT.md)

## License

MIT
