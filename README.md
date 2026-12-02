# The AI Coloring Book Blueprint: Course Site

Course website for **The AI Coloring Book Blueprint**, hosted on GitHub Pages.

## What's here

| Path | What it is |
|---|---|
| `genie/` | **Prompt Genie**: the companion prompt generator (27 tools across 6 modules) |
| *(coming next)* | The magazine-style, password-protected course home |

## Prompt Genie

Plain HTML/CSS/JS with no build step, no backend, and no AI calls. Students pick a task, answer a few questions, and copy a ready-made prompt into ChatGPT.

- `genie/tools.js` holds **all modules, form fields, and prompt wording**. Edit this file to change what any prompt says.
- `genie/genie.js` runs the app (routing, forms, copy button, "My Book" autofill).
- `genie/genie.css` holds the styles.

**Deep links:** `genie/#/m3` opens Module 3's tools, and `genie/#/tool/one-at-a-time` opens a specific tool. The course pages use these to link each lesson to its Prompt Genie tool.

**My Book:** book basics (title, theme, audience, style instruction, etc.) are saved in the student's browser (`localStorage`) and pre-filled across tools. Nothing leaves their device.

To preview locally, open `genie/index.html` in a browser.
