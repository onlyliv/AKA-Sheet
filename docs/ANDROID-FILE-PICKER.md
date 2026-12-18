# Android file picker · 1.34.0

Prefer showOpenFilePicker whenever the API exists, including tablets reporting desktop Linux. Select one document with explicit supported types. Cancel stops the flow. If unavailable or blocked, use the file input with a binary filter on identified Android and touch Linux devices. Other browsers retain their input filters. Android and the browser decide which providers appear. Test on Y700 in desktop mode and in the installed PWA, with local and Drive documents.

## Android file picker · 1.33.2

On Android, call showOpenFilePicker directly from the file button when supported. Read one File through getFile and reuse the existing validator. Cancellation does not open a second picker. Unsupported browsers use the previous binary input. Chrome and Android control the available providers. Test on an actual tablet with local storage and Drive after browser updates.

https://developer.chrome.com/blog/new-in-chrome-132/

## Android file picker · 1.11.3-beta.1

User report: Y700 Chrome showed only camera, camcorder and media picker with the unfiltered file input from 1.11.2.

Chromium source inspected 2026-12-14:
https://chromium.googlesource.com/chromium/src/+/HEAD/ui/android/java/src/org/chromium/ui/base/SelectFileDialog.java

- acceptsType returns true for an empty MIME list or */*. This adds camera/video/audio intents to the chooser.
- application/octet-stream is GENERIC_TYPE. It keeps the underlying GET_CONTENT intent at */* without EXTRA_MIME_TYPES, allowing documents and images.
- That nonempty list contains no image/video/audio prefix, so capture intents and the media-only photo picker are not requested.
- CATEGORY_OPENABLE remains Chromium controlled. The website cannot force a particular Android activity, install/enable DocumentsUI, or enumerate Drive providers.

The Android input now uses application/octet-stream. Desktop/iOS retain their existing filter; folder selection is unchanged. PDF, EPUB, ZIP and supported image validation still occurs after selection. No new Drive scope or file upload is introduced.

Validation: Node VM initialization for Android UA/Android UA-CH/non-Android, supported-file routing and cancellation. Y700 and OEM chooser behavior require physical-device confirmation; no Android emulator/device was available here. If only Media Picker remains after confirming version 1.11.3-beta.1, inspect the system DocumentsUI/provider availability and whether Chrome desktop mode omits Android identification.
