# AI Form Helper

A minimal Chrome extension for quick AI answers from highlighted webpage text.

## What it does

- `Option+Z`: start highlight mode, then select text to get a short AI answer.
- `Option+Shift+Z`: start highlight mode with a saved reference document included as context.
- Popup settings let you save an OpenRouter-compatible API key, endpoint, model, and optional reference document.
- The model picker loads the current OpenRouter text models and marks free models.

## Local install

1. Open `chrome://extensions`.
2. Enable Developer mode.
3. Click **Load unpacked**.
4. Select this project folder.
5. Open the extension popup and save your API settings.

## Notes

API keys and reference documents are stored locally in Chrome extension storage.
