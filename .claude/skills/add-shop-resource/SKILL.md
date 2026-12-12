---
name: add-shop-resource
description: Adds one or more teaching resources to the MFL Workshop shop without filling in the Pages CMS form by hand. Reads each file (PDF, Word, PowerPoint, HTML or zip), works out every shop field, makes the 1200 x 630 thumbnail, puts the files in the site, builds it, and commits once the user approves. Use when the user says things like "add this to the shop", "upload a resource", "new free resource", "add these worksheets", "process the shop inbox", or drops resource files and wants them on the site.
---

# Add a resource to the MFL Workshop shop

This does everything the Pages CMS "Shop › New entry" form does, but from the file itself.
It writes exactly what the form would write, so entries made here can still be edited in Pages CMS later.

The repo is the `mfl-workshop` folder this skill sits in. All paths below are relative to it.

## Where the files come from

- Files the user names or attaches in the chat, or
- every file in the **shop inbox**: `C:\Users\Admin\Documents\Claude Code\shop-inbox\` (one level above the repo).
  Create the folder if it doesn't exist. After a resource is added, move its files to `shop-inbox\done\`.

Several files that clearly belong to one resource (e.g. `worksheet.pdf` + `worksheet-answers.pdf`) are one resource: zip them into one download (`<slug>.zip`) unless the user says otherwise. Ask if it isn't clear.

## Steps for each resource

### 1. Read it

- **PDF**: read it with the Read tool (use `pages` for long files).
- **Word / PowerPoint**: convert to PDF first, then read the PDF:
  `powershell -ExecutionPolicy Bypass -File .claude/skills/add-shop-resource/scripts/office-to-pdf.ps1 -In "<file>" -Out "<scratch>/<name>.pdf"`
  Use your scratchpad for the PDF. If it hangs for over a minute, Word or PowerPoint is showing a dialog: ask the user to close the app and try again.
- **HTML**: read the file. It is an interactive resource that opens in the browser.
- **Zip**: list its contents and read the main file inside.

### 2. Work out the fields

Fill in every field from what the resource actually contains. Don't invent anything.

| Field | Key in the JSON | How to fill it |
|---|---|---|
| Title | `title` | The resource's own title, in plain English sentence case (e.g. "School subjects sentence builder"). |
| Web address | `slug` | Lower-case words joined by hyphens, from the title. Must match `^[a-z0-9]+(-[a-z0-9]+)*$`. Must not clash with an existing file in `src/data/shop/`. Never change it for a resource that is already live. |
| Free or paid | `type` | `free` or `paid`. **Ask the user** unless they already said. Default: free. |
| Status | `status` | `live` (default), `soon` (card with no page) or `draft` (hidden). |
| Summary | `summary` | One or two sentences: what it is and what pupils do. Plain, specific, no hype. |
| Thumbnail | `image` | `"/images/<slug>.png"`, made in step 3. |
| Download file (free) | `file` | `"/files/<slug>.<ext>"`, keeping the original extension (pdf, docx, pptx, html, zip). Leave out for paid packs. |
| Price (paid) | `price` | e.g. `"£4"`. **Ask the user.** Leave out for free. |
| Payhip link (paid) | `payhipUrl` | **Ask the user.** A paid pack only goes live once this is filled in. |
| Language | `language` | Spanish, French or German, from the content. |
| Key stage | `level` | KS3, GCSE or KS5, from the content and difficulty. |
| Year groups | `years` | e.g. "Years 7 to 9", "Year 10 and 11". |
| Topic | `topic` | One or two words, e.g. "School", "Family", "Free time". |
| Number of pages | `pages` | From the PDF (the thumbnail script prints it). Leave out for HTML. |
| Includes an answer page | `answers` | `true` only if there really is an answer page or answer key. |
| Format | `format` | Leave out for free resources (the site works it out from the file type). For paid packs, e.g. "PDF and editable Word files". |
| Date added | `added` | Today, as `YYYY-MM-DD`. |
| Position (paid) | `order` | Leave out unless the user gives one. |
| What's included | `includes` | Paid packs: 3 to 5 short bullet points. Leave out for free resources. |

Only write keys that have a value. Keep the key order of the table.

### 3. Make the thumbnail

```
node .claude/skills/add-shop-resource/scripts/thumbnail.mjs --input "<pdf, png or html>" --out "src/images/<slug>.png" --title "<title>" --kicker "Free · Spanish · KS3"
```

- `--input`: the PDF (or the PDF made in step 1 for Word/PowerPoint), the HTML file itself, or an image. It uses page 1.
- `--kicker`: `Free · <language> · <key stage>`, or `£4 · <language> · <key stage>` for paid packs.
- It prints `{"pages": N, ...}`. Use N for `pages`.
- Look at the PNG with the Read tool before going on. If page 1 is a cover with nothing on it, make a PNG of a better page and pass that instead.

### 4. Put the files in the site

- Copy the download to `src/files/<slug>.<ext>` (free resources only).
- Write `src/data/shop/<slug>.json` (create the folder if needed), 2-space indented, ending with a newline.

Example:

```json
{
  "title": "School subjects sentence builder",
  "slug": "school-subjects-sentence-builder",
  "type": "free",
  "status": "live",
  "summary": "Give opinions on school subjects with porque es. A sentence builder, gap fill, translation, free writing and a speaking task, with a separate answer page.",
  "image": "/images/school-subjects-sentence-builder.png",
  "file": "/files/school-subjects-sentence-builder.pdf",
  "language": "Spanish",
  "level": "KS3",
  "years": "Years 7 to 9",
  "topic": "School",
  "pages": 3,
  "answers": true,
  "added": "2026-11-05"
}
```

### 5. Check it

- Run `node build.mjs`. It must finish with "Built N pages".
- Check `dist/shop/<slug>/index.html` exists (live, ready items only) and shows the right button: "Download free PDF", "Download free Word file", "Download free PowerPoint", "Open the free resource" (HTML) or "Download free files (zip)".
- If the dev server is running (`npm run dev`, port 8787), open `http://localhost:8787/shop/<slug>/` in the browser pane and look at it.

### 6. Show the user, then commit

Show a short table per resource: title, web address, free/paid, language, key stage, years, topic, pages, answers, summary, plus the thumbnail image.
Ask the user to confirm or correct. Don't commit before they say yes.

Then commit only the new or changed files for these resources (`src/data/shop/…`, `src/files/…`, `src/images/…`) to `main` with a message like `Add <title> to the shop`, and push.
Pages CMS commits to `main` in the same way, so this is the normal path. Cloudflare rebuilds the live site about a minute after the push.
Finally move the processed files to `shop-inbox\done\`.

## Good to know

- Free downloads must be safe to give away: if a resource uses ARASAAC pictograms (Pictorio), it can be free but never paid (CC BY-NC-SA).
- File names in `src/files` and `src/images` are always the slug, so links stay tidy and nothing gets overwritten by accident. If a file with that name exists for a different resource, pick a different slug.
- Don't touch `.pages.yml`, `build.mjs` or other resources' files as part of adding a resource.
