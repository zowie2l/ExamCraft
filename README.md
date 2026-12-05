# ExamCraft

A school exam maker that works as a website and as an installable tablet/phone app (PWA).

## What it does
- Startup loading screen, then a choice: **Manually** or **Automatic**.
- **Manually**: add item → pick the answer type → enter the answer / choices → Add item → Create exam.
- **Automatic**: upload a PDF, Word (.docx) or .txt file (or paste text) → choose answer types (one type or mixed, with how many of each) → Generate.
- Answer types: Multiple choice (A–D, up to F), True or false, Identification, Enumeration.
- **Review**: teacher sees every question grouped by type, can show/hide answers, edit, reorder, delete, add items, print, copy as text, and save to "My exams".
- Everything runs in the browser. Uploaded files never leave the device. Saved exams live in the browser's storage.

## Run it
Open a terminal in this folder and run any static server, for example:

    npx serve .

Then open the address it prints. On a tablet, open the site in Chrome/Safari and choose "Install app" / "Add to Home Screen".
(Opening index.html straight from disk works for manual mode, but PDF reading needs a server.)

## Files
- index.html, styles.css, app.js: the app
- generator.js: turns lesson text into questions (rule based, offline)
- sw.js, manifest.webmanifest, icon*: installable app + offline support
- vendor/: pdf.js 3.11.174 (Apache-2.0) and mammoth 1.8.0 (BSD-2) for reading PDF and Word files
