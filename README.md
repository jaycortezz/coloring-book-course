# The AI Coloring Book Blueprint: Course Site

Course website for **The AI Coloring Book Blueprint**, hosted on GitHub Pages.

## What's here

| Path | What it is |
|---|---|
| `genie/` | **Prompt Genie**: one-page prompt generator for students |
| *(coming next)* | The magazine-style, password-protected course home |

## Prompt Genie

A single page that helps students say what they don't know how to say. They choose "Try a test page" or "Make the whole book", fill in their theme and art style (plus an optional test scene or the number of designs, and things to leave out). The Genie writes image prompts in the course format: "[Scene]. Coloring book page, portrait orientation, [style], pure black and white… Do not include […]."

- `genie/genie.js`: the five art styles (`STYLES`) and the prompt wording (`tail`, `testPrompt`, `bookPrompt`). Edit here to change what the prompt says.
- `genie/genie.css`: styles.

Plain HTML/CSS/JS with no build step, no backend and no AI calls. To preview, open `genie/index.html` in a browser.
