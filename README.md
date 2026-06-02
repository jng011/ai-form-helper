# AI Form Helper

A tiny Chrome extension that lets you highlight text on a webpage and get a short AI answer without opening a separate chat app.

You do not need to know how to code to use it. The only slightly annoying part is that Chrome makes you install this as a "developer mode" extension because it is not in the Chrome Web Store yet.

Important: Chrome may show the extension name as **Transcript Generator**. That is the same thing. It is just wrapped/labeled as the transcript thingy right now, so do not panic if you do not see the exact words "AI Form Helper."

## What This Does

- Press `Option+Z` on Mac, then highlight text on a webpage.
- A small red dot appears in the bottom-right corner while the extension is waiting for your highlight.
- When you release the mouse, the extension sends the highlighted text to AI.
- A tiny answer appears near the text.
- Press `Option+Shift+Z` if you want the AI to also use a saved reference document.
- Press `Option+X` to capture your whole screen and send the screenshot to AI.
- Press `Option+Shift+X` to capture your whole screen and use your saved reference document too.

On Windows, `Option` usually means `Alt`.

## What You Need

- Google Chrome.
- This extension folder downloaded from GitHub.
- An OpenRouter API key.

An API key is basically a password that lets the extension use AI models. Do not post it online. Do not send it in a group chat. Treat it like a private password.

## Step 1: Download The Extension

1. Go to this link:

   https://github.com/jng011/ai-form-helper

2. Look for the green **Code** button near the top-right of the file list.
3. Click **Code**.
4. Click **Download ZIP**.
5. After it downloads, open your Downloads folder.
6. Double-click the ZIP file to unzip it.
7. You should now have a folder named something like:

   `ai-form-helper-main`

Important: keep this folder somewhere you will not delete it. Chrome loads the extension from that folder. If you delete the folder, the extension breaks.

## Step 2: Open Chrome Extensions

1. Open Google Chrome.
2. Click the address bar at the top, the same place you type a website.
3. Type this exactly:

   `chrome://extensions`

4. Press Enter.

You should now be on Chrome's Extensions page.

## Step 3: Turn On Developer Mode

1. On the Extensions page, look in the top-right corner.
2. Find the switch labeled **Developer mode**.
3. Turn it on.

When it is on, Chrome will show extra buttons near the top-left, including **Load unpacked**.

## Step 4: Load The Extension

1. Click **Load unpacked**.
2. A file picker window will open.
3. Find the unzipped folder from Step 1.
4. Click the folder once.
5. Click **Select** or **Open**.

If it worked, you should see **Transcript Generator** appear on the Extensions page. That is this extension. The project is called AI Form Helper here, but the Chrome wrapper still uses the Transcript Generator name.

## Step 5: Pin It To Chrome

1. Look at the top-right of Chrome, next to the address bar.
2. Click the puzzle-piece icon.
3. Find this extension in the list.
4. Click the pin icon next to it.

Now the extension icon should stay visible in the top-right of Chrome.

## Step 6: Get An OpenRouter API Key

OpenRouter is the service this extension uses to talk to different AI models.

1. Go to:

   https://openrouter.ai/

2. Sign in or create an account.
3. Go to your API keys page:

   https://openrouter.ai/keys

4. Create a new key.
5. Copy the key.

The key will look like a long random password. It may start with something like `sk-or-v1-`.

Do not change random letters in the key. Copy the whole thing.

## Step 7: Set Up The Extension

1. Click the extension icon in the top-right of Chrome.
2. Find the **API Key** box.
3. Paste your OpenRouter key there.
4. Leave **Endpoint** alone unless someone specifically tells you to change it.

The endpoint should be:

`https://openrouter.ai/api/v1/chat/completions`

5. Pick a model from the **Model** dropdown.

Free models are marked with `(free)`. Models that can read screenshots are marked with `vision`. If you do not know what to choose for normal text mode, pick a free model first. For screenshot mode, choose a `vision` model.

6. Click **Save**.

## What Not To Change

Leave these alone unless you know what you are doing:

- **Endpoint**
- **Custom model**
- Any code files in the folder

The main thing you are supposed to change is:

- **API Key**
- **Model**
- Optional reference document

## How To Use It

1. Go to a normal webpage.
2. Press `Option+Z`.
3. Look at the bottom-right corner of the page.
4. You should see a small red dot.
5. Highlight the text you want to ask about.
6. Release your mouse.
7. Wait a second.
8. A small answer should appear near the highlighted text.

If you are on Windows, try `Alt+Z` instead of `Option+Z`.

## How To Use A Reference Document

This is for when you want the AI to answer using a specific document.

1. Click the extension icon.
2. Under **Reference Doc**, upload a text-like file.

Good file types:

- `.txt`
- `.md`
- `.csv`
- `.json`
- `.html`
- `.js`
- `.py`

PDF and Word documents are not supported yet.

3. Click **Save**.
4. On a webpage, press `Option+Shift+Z`.
5. Look for the purple dot in the bottom-right corner.
6. Highlight text and release.

The purple dot means the extension will include your saved document as extra context.

## How To Use Screenshot Mode

1. Open a normal webpage.
2. Press `Option+X` or `Option+Shift+X`.
3. Chrome will ask you to choose what to share.
4. Pick the screen you want to capture.
5. Wait for the AI answer to appear.

Screenshot mode only works with a `vision` model. If you use a text-only model, the extension will tell you to choose a vision model.

## If The Shortcut Does Not Work

Chrome sometimes does not automatically assign keyboard shortcuts.

1. Open this page in Chrome:

   `chrome://extensions/shortcuts`

2. Find this extension.
3. Set the shortcut for normal mode to:

   `Option+Z`

4. Set the shortcut for document mode to:

   `Option+Shift+Z`

On Windows, use:

- `Alt+Z`
- `Alt+Shift+Z`

After changing shortcuts, reload the webpage you are testing on.

## If The Red Dot Does Not Show

Try these in order:

1. Make sure you are on a normal website, not `chrome://extensions`, `chrome://newtab`, or the Chrome Web Store. Chrome blocks extensions on some Chrome-owned pages.
2. Reload the webpage.
3. Go to `chrome://extensions`.
4. Find the extension.
5. Click the reload icon on the extension card.
6. Try `Option+Z` again.
7. Check `chrome://extensions/shortcuts` and make sure the shortcut is assigned.

## If The Answer Says "No key set"

That means the extension does not have your API key saved.

1. Click the extension icon.
2. Paste your OpenRouter API key.
3. Click **Save**.
4. Try again.

## If The Answer Says "Malformed key"

That usually means the API key was copied wrong.

1. Go back to:

   https://openrouter.ai/keys

2. Copy the full key again.
3. Paste it into the extension.
4. Click **Save**.

## If The Answer Says "Out of credits"

Your OpenRouter account probably needs credits or you picked a paid model.

Try a model marked `(free)` first.

## Privacy Notes

When you use the extension, the highlighted text is sent to the AI provider through OpenRouter.

If you use document mode, your saved reference document is also sent with the highlighted text.

Do not use this on private information unless you are okay with sending that text to the AI service.

Your API key and reference document are stored locally in Chrome extension storage on your computer.
