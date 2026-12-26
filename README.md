<img src="extension/icons/128.png" width="84" alt="NameSave icon">

# NameSave

NameSave gives generic downloads descriptive filenames in Chrome and Brave. It can turn a photo called `received_12903842154231.jpg` into `samoyed.jpg` and a poster called `image.png` into `summer-market.png`. Recognition runs on your device.

## Install

1. [Download NameSave.zip](https://github.com/orochi-codes/NameSave/releases/latest/download/NameSave.zip) and extract it to a permanent folder.
2. Open `chrome://extensions` or `brave://extensions` in Chromium 119 or newer. Enable Developer mode.
3. Click **Load unpacked** and select the extracted **extension** folder containing manifest.json.
4. Refresh existing tabs. Open an image in its own tab to start recognition before you save it.

For updates, replace the contents of the installed folder, reload NameSave on the Extensions page and reopen source tabs. The toolbar popup can pause renaming or turn off English OCR.

## Gemini and speed

Version 1.5.1 processes a Gemini preview when you hover over an image or open its menu. It matches the selected preview to a recent download in the chat. A Gemini page script signals temporary download links so NameSave can retain the image for up to 12 seconds. If the preview cannot be read directly, NameSave may request it again. Only Gemini previews on googleusercontent.com subdomains use signed-in browser credentials for that request.

NameSave starts loading its local artwork model when Gemini opens. It allows about 2.4 seconds for Gemini filename suggestions and 1.8 seconds elsewhere. Gemini uses a subject or visible text. If neither is ready, the browser keeps the original name. A cold start can exceed the deadline. The website and browser may take additional time to prepare the file and open the dialog.

In a signed-in Brave test, Gemini suggested app-icon.png for an app icon. The bundled [CLIP ViT-B/32 model](https://huggingface.co/Xenova/clip-vit-base-patch32/tree/6b7c523703ae26e39be4b03774966f8571c7f523/onnx) uses ONNX Runtime Web 1.20.1. Both licenses are included. The model adds about 100 MB unpacked and compares images with 119 local labels. It can miss subjects or assign a wrong label.

To rebuild the label vectors, place tokenizer.json and the matching text_model_quantized.onnx renamed text.onnx beside make_labels.py. Install numpy, onnxruntime and tokenizers 0.21.4. Run the script from that directory and copy labels.json and labels.bin into extension/.

## What gets renamed

Names that look generic, numeric or randomly generated are eligible. Descriptive filenames are typically left alone. NameSave preserves the file extension and lets the browser number duplicates. For images it checks object labels first, then prominent English text. Outside Gemini a low-confidence result may use colors, orientation and dimensions. The label can be wrong, and preview dimensions can differ from the original.

Text, Markdown and CSV downloads can use their first line. Some document and media downloads can use matching link text. If the image is unavailable, a file exceeds the size limit or the suggestion window expires, the original name may remain.

## Privacy and permissions

The downloads permission provides filename suggestions. HTTP and HTTPS site access lets the extension match images and read temporary browser URLs. For some downloads it may request a second copy from the source without cookies. Standalone image tabs are analyzed locally on opening while enabled. Offscreen processing runs the bundled models. Extension storage holds preferences. A short-lived in-memory cache reuses up to 20 image-tab results for up to three minutes. There is no remote recognition service. Names can expose text from personal files, so check filenames before sharing.

## Verification

The controlled test opens temporary blob URLs in new tabs in a fresh headless Chromium profile, downloads from those tabs and checks the resulting names and original bytes. It covers a dog photo, a text image and a descriptive filename. It does not log into Facebook. **Live Messenger has not been verified.**

Install Python Playwright and its Chromium browser, then run `python test_tabs.py PATH_TO_DOG_JPG` with the [PyTorch example photo](https://raw.githubusercontent.com/pytorch/hub/master/images/dog.jpg). The optional second argument sets milliseconds between image decode and download.

Run `python test_gemini.py PATH_TO_DOG_JPG` for an intercepted offline Gemini-style fixture with temporary URLs and an unrelated second image. This does not test a signed-in Gemini session.

## Build and attribution

The Rust WebAssembly component handles color extraction, subject confidence decisions and text-line thresholds. Chrome APIs, DOM integration and the bundled TensorFlow.js and Tesseract.js runtimes remain JavaScript-based.

Build from the repository root with the Rust toolchain installed.

```sh
rustup target add wasm32-unknown-unknown
cargo test --manifest-path rust/Cargo.toml --lib
cargo build --manifest-path rust/Cargo.toml --target wasm32-unknown-unknown --release
node -e "require('fs').copyFileSync('rust/target/wasm32-unknown-unknown/release/namesave.wasm','extension/namesave.wasm')"
node test_core.cjs
```


The extension folder runs as shipped. To rebuild the TensorFlow bundle from engine.js, run `npm ci` and `npm run build`. Keep the bundled model shards, OCR assets and WASM files with the extension.


- https://github.com/naptha/tesseract.js and https://github.com/naptha/tesseract.js-core
- https://github.com/tesseract-ocr/tessdata_fast (English)
- https://github.com/tensorflow/tfjs and https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
- https://tfhub.dev/google/imagenet/mobilenet_v2_100_224/classification/2


TensorFlow.js, MobileNet V2, Tesseract.js, Tesseract.js Core and English trained data are provided under their respective upstream licenses. Apache 2.0 license text and bundled notices are included in the extension directory.
