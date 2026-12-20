# AKA Sheet

**v2.2.1** · Read. Write. Hide. Recall. Landscape and portrait icons switch desktop and mobile layouts. Use the notebook toolbar to sort or shuffle. Open the list to switch notebooks, or use ⚙ to change display settings. Japanese, Korean and English vocabulary with CSV import, inline editing and shuffle. Manage language order, readings and examples per notebook. Hiding a language keeps its data.

Notebooks combine text, handwriting, and images and can be saved as .akanote files or exported to PDF.

[한국어](README.md) · English · [日本語](README.ja.md)

An offline-first study reader for PDF, DRM-free EPUB and image books. Hide colored answers, recognize selected text on your device, translate, highlight, take text or drawing notes, look up dictionaries and collect vocabulary.

**[Open AKA Sheet](https://aka-sheet.g-flow.chatgpt.site/)** · [Open Light](https://aka-sheet-light.g-flow.chatgpt.site/) · [Restricted test app](https://aka-sheet-drive-beta-7k29.g-flow.chatgpt.site/)

The `main` branch contains **1.35.0**, including Google Drive sync and authentication, pressure-sensitive drawing, automatic reading direction and mobile page counts. [Light](https://github.com/onlyliv/AKA-Sheet/tree/Light) preserves **1.2.2**. Reading works without login. Optional Drive sync requires only a Google account. Export your data from the [previous app](https://akai-sheet-beta-local-7k29.g-flow.chatgpt.site/) before switching sites. Browser storage is separate for each address.

## Interface languages

Korean, English and Japanese are supported. The first launch follows your system language, with English as the fallback for unsupported languages. Choose **Settings → Menu UI → App display language** to override it. The preference applies on the next launch, so changing it does not interrupt your current work.

UI language is independent of OCR recognition, translation and dictionary target languages. Books, notes, vocabulary meanings and historical release records retain their original content.

## Try it

Open the app and use the built-in sample sheet without uploading a book. Select a color and choose **Hide colors**. Open your own book and use **Select area** for OCR, highlights, notes, translation, dictionary lookup or vocabulary.

Original books stay on your device. OCR and translation run locally; downloaded models and dictionaries can be reused offline. First use needs internet and storage, and browser capabilities vary. Large translation models and dictionary packs download only when you choose them. NLLB is experimental and noncommercial.

## Run locally

```sh
python3 -m http.server 8765 --bind 127.0.0.1 --directory public
```

Open `http://127.0.0.1:8765/`. Browser data is isolated by site and port. Export important learning data before moving origins or clearing site storage.

For translation contributions and catalog checks, see [i18n notes](docs/I18N.md). For design decisions, limitations and development history, see the [portfolio](docs/PORTFOLIO.md).

Drawing mode supports full-page ink and movable tools. Settings → Menu UI can switch the button back to regional drawing notes.

### Split view (1.30.0)

The active tab follows the study sheet color. While drawing, tap either side of the other pane or swipe horizontally to turn its pages independently. Touch that pane with a stylus to save and switch tools to it, then start writing. The folded mobile toolbar includes a drawing shortcut.

### Storage (1.31.0)

Existing records and pressure values are preserved. Large backups use gzip inside JSON when beneficial. Import compressed files with 1.31.0 or later and a gzip-capable browser. A copy of the previous automatic backup is kept on first conversion. Settings show uncompressed study data and preferences in bytes. Drive checkpoint storage can use multiple parts. The uncompressed sync batch limit remains 25 MiB.
