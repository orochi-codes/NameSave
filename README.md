<img src="extension/icons/128.png" width="84" alt="NameSave icon">

# NameSave

NameSave gives generic downloads descriptive filenames in Chrome and Brave. It can turn a photo called `received_12903842154231.jpg` into `samoyed.jpg` and a poster called `image.png` into `summer-market.png`. Recognition runs on your device.

## Install

1. [Download NameSave.zip](https://github.com/orochi-codes/NameSave/releases/latest/download/NameSave.zip) and extract it to a permanent folder.
2. Open `chrome://extensions` or `brave://extensions` in Chromium 119 or newer. Enable Developer mode.
3. Click **Load unpacked** and select the extracted **extension** folder containing manifest.json.
4. Refresh existing tabs. Open an image in its own tab to start recognition before you save it.

For updates, replace the contents of the installed folder, reload NameSave on the Extensions page and reopen source tabs. The toolbar popup can pause renaming or turn off English OCR.

## What gets renamed

Names that look generic, numeric or randomly generated are eligible. Descriptive filenames are typically left alone. NameSave preserves the file extension and lets the browser number duplicates. For images it checks object labels first, then prominent English text. A low-confidence result may use colors, orientation and dimensions. The label can be wrong, and preview dimensions can differ from the original.

Text, Markdown and CSV downloads can use their first line. Some document and media downloads can use matching link text. If the image is unavailable, a file exceeds the size limit or the three-second suggestion window expires, the original name may remain.

## Privacy and permissions

The downloads permission provides filename suggestions. HTTP and HTTPS site access lets the extension match images and read temporary browser URLs. For some downloads it may request a second copy from the source without cookies. Standalone image tabs are analyzed locally on opening while enabled. Offscreen processing runs the bundled models. Extension storage holds preferences. A short-lived in-memory cache reuses up to 20 image-tab results for up to three minutes. There is no remote recognition service. Names can expose text from personal files, so check filenames before sharing.

## Verification

The controlled test opens temporary blob URLs in new tabs in a fresh headless Chromium profile, downloads from those tabs and checks the resulting names and original bytes. It covers a dog photo, a text image and a descriptive filename. It does not log into Facebook. **Live Messenger has not been verified.**

Install Python Playwright and its Chromium browser, then run `python test_tabs.py PATH_TO_DOG_JPG` with the [PyTorch example photo](https://raw.githubusercontent.com/pytorch/hub/master/images/dog.jpg). The optional second argument sets milliseconds between image decode and download.

## Build and attribution

The extension folder runs as shipped. To rebuild the TensorFlow bundle from engine.js, run `npm ci` and `npm run build`. Keep the bundled model shards, OCR assets and WASM files with the extension.


- https://github.com/naptha/tesseract.js and https://github.com/naptha/tesseract.js-core
- https://github.com/tesseract-ocr/tessdata_fast (English)
- https://github.com/tensorflow/tfjs and https://github.com/tensorflow/tfjs-models/tree/master/mobilenet
- https://tfhub.dev/google/imagenet/mobilenet_v2_100_224/classification/2


TensorFlow.js, MobileNet V2, Tesseract.js, Tesseract.js Core and English trained data are provided under their respective upstream licenses. Apache 2.0 license text and bundled notices are included in the extension directory.
