<p align="center"><img src=".github/assets/banner.png" alt="Handwritten Notebook - an Obsidian plugin for pen-first handwritten notes" width="100%"></p>

<h1 align="center">Handwritten Notebook</h1>

<p align="center">
  Write by hand on real pages in Obsidian - made with engineering students in mind (and useful for everyone else):<br>
  a circuit diagram builder, 3D solids, function plots, a calculator, shapes and PDFs, in notes that stay readable even without Obsidian.
</p>

<p align="center">
  <a href="https://handwriting.anulab.tech/demo/"><b>Try the live demo</b></a> ·
  <a href="https://handwriting.anulab.tech/">Website</a> ·
  <a href="#install">Install</a> ·
  <a href="#user-guide">User guide</a>
</p>


> **Made with AI.** This project is entirely vibe-coded using Claude Code.  
 
*This plugin started with frustration with the current tools. I wanted handwritten notes alongside regular ones hence the obsidian extension (I love markdown <3). I have been vibecoding it bc of lack of time, studies and stuff but after thinking about it for a long while I decided to publish it for others to use. Bc of its vibecoded nature there are gonna be bugs and rough edges so any and all feedback is deeply appreciated.*

## Features

| Feature | |
|---|---|
| **Pen, highlighter, eraser** | Pressure ink, a highlighter with flat or round ends, an eraser that cuts strokes |
| **Shapes** | Lines, arrows, right-angle paths, rectangles, ellipses, triangles (isosceles and right) - dashes, fills, separate outline and fill colors |
| **Lasso selection** | Move, scale, stretch, rotate, split, recolor, group, lock - even onto another page |
| **Pages panel** | Thumbnails grouped into sections; jump to, reorder, duplicate and restyle pages; two pages side by side |
| **Page styles** | Portrait, landscape or one endless page; dots, lines, grid, Cornell, music staff and more; light or dark notes |
| **Images and PDFs** | Paste and crop images, import a PDF and write on it |
| **Circuit diagrams** | Build a schematic with the pen in seconds (resistors, coils, capacitors, sources, meters, labels), or drop in a single element; it is inserted in black as ordinary strokes you can erase and write on |
| **3D solids** | Cube, cuboid, cylinder, tube, cone, sphere, torus, prisms, pyramids… isometric or rotated freely, with dashed hidden edges, center lines, shading in clear tones and colored parts; editable later |
| **Calculator and plots** | Scientific calculator with units and matrices, editable function plots |
| **Export and history** | PDF export with bookmarks, printing, automatic version history |
| **Tablets and OLED** | Palm rejection, pinch zoom, pen side button and a radial menu, dark pages, burn-in protection |

## Install

- **Community plugins:** Settings → Community plugins → Browse → search *Handwritten Notebook* → Install → Enable.
- **Beta via BRAT:** install *BRAT* → *Add beta plugin* → `otho-dll/Obsidian-Handwriting`.
- **Manually:** copy `main.js`, `manifest.json` and `styles.css` from the [latest release](https://github.com/otho-dll/Obsidian-Handwriting/releases/latest)
  into `<vault>/.obsidian/plugins/handwritten-notebook/` and enable the plugin.

**Quick start:** right-click a folder → **New handwritten note** (or the command *Create new handwritten note*).
The pen draws, fingers scroll and zoom, and everything saves automatically.
New notes are named after the folder and the date (Settings → Files → Naming scheme). If the folder already has numbered
notes (*Exercise 1*, *Exercise 2*), the new one continues the series (*Exercise 3*).

## User guide

Click a section to expand it.

- **Using the plugin:** [Writing and selecting](#writing-and-selecting) · [Pages and navigation](#pages-and-navigation) · [Images, PDFs and maths](#images-pdfs-and-maths)
- **Keeping your work:** [Export and history](#export-and-history) · [Your data and privacy](#your-data-and-privacy)
- **Setting it up:** [Settings and controls](#settings-and-controls) · [For developers](#for-developers)

### Writing and selecting

<details>
<summary>Tools, eraser options, shapes, the lasso and keyboard shortcuts</summary>

#### Tools

| Tool | |
|---|---|
| **Pen** | Pressure-sensitive ink, three thicknesses, color palette. Jitter is smoothed, sharp corners stay sharp. |
| **Highlighter** | Transparent marker with flat ends, or round ends like a felt-tip pen (tap the highlighter again: *Highlighter ends*). Overlapping strokes don't get darker. |
| **Eraser** | Cuts strokes where you rub. Same size on screen at every zoom; rub quickly and it grows up to 4×. The pen's eraser end and side button work too. |
| **Shapes** | Line (optionally an arrow or a right-angle path), rectangle, ellipse, triangle (isosceles or right). |
| **Selection** | Freehand lasso or rectangle. |

**Tap the active tool again** for its options - thickness, what the eraser erases, the shape options or
the selection mode. Colors sit on the toolbar; in a narrow window they move into a panel under the color button.
Prefer everything in view? Settings → Appearance → Toolbar → **Tool options: Dock** shows the active tool's options and colors in a
floating bar under the toolbar; it stays visible while you switch tools. The shapes' line style and fill always sit
together in one small button with their own menu. In a narrow window the other options that don't fit collapse one
by one into such buttons showing the current value (shapes: options, thickness, shape, colors last).
**Tool options: Side dock** stands the same bar upright at the edge opposite the pages handle. After each stroke it
moves to the height you write at, so the pen has the shortest way to the colors and the thickness (in a narrow window
it falls back to the bar under the toolbar).

#### Eraser options
Tap the eraser again (or see the dock). For **shapes** and for the **highlighter** separately: *Off* (left alone),
*Whole* (touching removes all of it; the default for the highlighter) or *Part* (cuts out only what you rub over; the
default for shapes). Filled shapes and arrows
are always removed whole.

#### Shapes
- Line styles: solid, dashed, dotted, dash-dot.
- Fill: outline only, solid, light fill with outline, or light fill only (the icons show the chosen shape).
- **Right-angle path** (line options): draw like wires in a schematic editor - one drag draws an **L**: two
  perpendicular segments meeting at a corner, and moving the pen changes the length of both. The first movement
  decides whether the L starts horizontally or vertically (go back to the start to choose again). Lift the pen and
  drag again to continue from the end (the next L starts with a turn). Tap without moving (or press Escape, or change
  the tool) to finish. The segments form one group.
- **Outline and fill colors** are separate: with a fill on, the *Outline* / *Fill* fields before the palette pick
  which one the palette changes. Right-click or long-press *Fill* to match the outline again.
- Hold **Shift** for straight angles, squares and circles.

#### Selection
- **Draw around** strokes and images, or **tap** one (it is selected with its whole group).
- **Drag** to move - also onto another page. **Corner handles** (all four corners): scale, the opposite corner stays
  in place. **Edge handles** (middle of every edge): stretch only the width / height, the opposite edge stays in place.
  **Round handle:** rotate (Shift = 15° steps).
- **Split** (the dashed-square button next to the trash while strokes are selected, or *Split along a line…* in the
  selection options): draw a line across the selection - strokes and shapes are cut along it
  (filled shapes into two filled parts) and each side becomes its own group, so you can recolor one half.
- The palette recolors the selection; tap the selection tool again for thickness.
- **Selection options** (toolbar button or right-click): group / ungroup, lock, bring to front / send to back, align,
  rotate 90°, duplicate, copy, cut, delete.
- Locked items can't be selected, moved or erased - right-click the page → *Unlock*.

#### Keyboard shortcuts

| Keys | |
|---|---|
| Ctrl/Cmd + Z, Ctrl/Cmd + Y | undo, redo |
| Ctrl/Cmd + C / X / V | copy / cut / paste the selection or an image |
| Delete / Backspace | delete the selection |
| Escape | clear the selection; close the page style / pages panel |
| Ctrl/Cmd + mouse wheel | zoom |
| Shift while drawing a shape / rotating | straight angles, squares, circles / 15° steps |
| your *Radial menu key* (Settings → Tools → Mouse and keyboard) | the radial menu at the mouse pointer |

</details>

### Pages and navigation

<details>
<summary>Scrolling and zoom, the pages panel, page style, titles and contents</summary>

#### Scrolling and zoom
- **Fingers / trackpad:** one finger scrolls (with inertia), two fingers pinch-zoom.
  **Mouse:** wheel scrolls, Shift + wheel scrolls sideways, Ctrl + wheel zooms. **Drag with the middle button** or
  **hold Space and drag** to move the page (the key can be changed in Settings → Tools → Mouse and keyboard).
- **Hand tool:** dragging with the mouse or the pen moves the page instead of drawing (in the ⋯ menu, or put it on the
  toolbar in Settings → Appearance → Toolbar).
- **Zoom button** (e.g. *135%*): - / +, *Fit width*, *100%* and up to four **favorite zoom levels**.
  *Open notes at …* makes every note open at that zoom.
- Zoomed in, you can push the page further sideways - bring its edge under your hand.
- Notes remember **where you stopped** and open there.
- **Two pages side by side:** Settings → Appearance → View → *Two pages side by side*: choose *Off*, *Always* or *Auto* -
  pages are shown in pairs 1-2, 3-4, … like an open notebook; with *Auto* the pairs appear when you zoom out far enough
  for two pages to fit, and one column comes back when you zoom in. With an odd number of pages choose whether the
  **last** or the **first** page sits alone (1 | 2-3 | 4-5, like a book). Only pages of the same orientation are paired;
  an endless page sits alone, centered.
- **Just two pages side by side:** right-click a page → *Show beside next page* / *Show beside previous page* (also in
  the pages panel, or select two neighboring pages → *Show side by side*). Only that pair changes, also when the
  two-page view is off; *Unpair pages* undoes it. The pair is saved in the note.
- The **current page** has an accent frame, the other pages are slightly dimmed (Settings → Appearance → View →
  *Dim other pages*), and its number (*12 / 40*, also *1 / 1*) sits beside it as a small button - tap it to open the
  pages panel.

#### Pages panel
Open it with the **handle** at the edge of the view (tap it or drag it inwards; a finger swipe in from that edge works
too), the *12 / 40* page number, ⋯ → *Pages panel*, or right-click / long-press a page (a *Pages panel* button can
also go on the toolbar). The handle sits on the panel's side (Settings → Appearance → Pages); on a narrow screen it is a
small pill at the bottom edge, where the panel slides up. A swipe may start right at the edge of Obsidian's window (a
little outside the note). On a phone the pill and the sheet sit above Obsidian's navigation bar. It fades while you
write and can be turned off. Tap anywhere outside the panel (or ×, or Escape) to close it - a tap on the page only
closes the panel, it doesn't draw.
- **Sections:** pages are grouped by their titles; tap a header to fold it. Search jumps to a page number or a title.
- **Tap** a thumbnail to go there; **drag** it (or long-press and drag) to move it.
- **Long-press / right-click** a thumbnail: add page before / after, duplicate, title, style, show beside the next /
  previous page, move to…, delete.
- **Select** several pages for *Style*, *Duplicate*, *Move to…* or *Delete*.
- **Contents** tab lists the titled pages (it replaces the former *Contents* toolbar button). **Columns:** 1, 2 or 3.
- Every change can be undone from the **Undo** message; deleting pages first saves a version.

#### Page style
⋯ → *Page style…*, right-click a page, or the pages panel. Apply it to **this page**, **all pages** (also used for new
pages), **another page** or the **selected pages**.
- **Note: Light / Dark:** turns the whole note into a dark note (black pages, white pen) or back. Black ink becomes white
  and white black, other colors stay. A dark note is dark in the file itself - on screen, in thumbnails and in PDF
  exports. New notes can start dark: Settings → Appearance → Pages → **New notes**.
- **Size:** portrait A4, landscape A4, or **endless** - one page that grows as you write (up to 16 A4 pages).
- **Pattern:** dots, lines, grid, blank, Cornell, isometric, lines + margin, checklist, millimetre paper, music staff.
- **Paper color:** presets or any color. *Use note default* removes a page's own style.
- **Dark pages on screen** (Settings → Appearance → View): light pages shown dark with light ink - easier on the eyes at
  night and in a dark theme, and it saves battery on OLED screens. Only the display changes; notes and PDF exports stay
  as they are. Dark notes stay dark whether it is on or off.

#### Page titles and contents
Right-click a page → **Page title…** (also in the pages panel and as a command). Titled pages start sections in the
pages panel, appear in the **Contents** tab, are found by **Go to page…** and become **bookmarks** in exported PDFs.

</details>

### Images, PDFs and maths

<details>
<summary>Images and screenshots, PDF import, calculator, function plots, circuit diagrams, 3D solids</summary>

#### Images and screenshots
- **Paste** (Ctrl+V), **drag and drop**, or **⋯ → Insert image…**.
- Move, scale and rotate like strokes; right-click → *Crop image…*.
- **Screenshot** (Windows): starts the Snipping Tool and inserts the capture.

#### PDF import
Each PDF page becomes a page of the note with the PDF as its background - write on lecture slides, worksheets or
papers. Landscape PDF pages become landscape pages. Uses the PDF engine built into Obsidian (offline).

#### Calculator
Toolbar button, ⋯ menu or command - it opens on the compact **Basic** tab; the **Scientific** tab adds complex
numbers, matrices, integrals, derivatives, equation solving and a unit converter. Click a result to copy it.

The **mini calculator** (the ⤡ button in the calculator's header, *Calculator (mini)* in the radial menu - it opens
where the menu was - or the command *Open mini calculator*) is a tiny one for leaving open while you write: + − × ÷ and √ only, a pocket-calculator keypad, the calculation shown above
its result. √ takes the root of the number just typed (`16 √` → √16), an operation on an empty entry goes on from the
last result, and it fades while you write next to it. It shares the history with the full calculator.

#### Function plots
⋯ menu or command. Functions, parametric and polar curves, or data points with a fitted curve. Options include
*One period*, π-based ticks, a clean style without a grid and size presets. A 2D plot goes in as **ink** (pen
strokes you can erase, recolor and write over, with your own axis / grid colors) or as an image - *Insert as* in the
dialog; 3D surfaces are images. Both stay **editable** (right-click → *Edit plot*).

#### Circuit diagrams
Toolbar button **Circuit**, ⋯ menu or command. Build the skeleton of a schematic in seconds - everything works with a
pen or a finger, no keyboard needed:

- The editor starts with one small square mesh - room for one element on each branch; a branch that gets more grows
  by itself (the opposite branch with it, so the mesh stays rectangular). **Tap a branch** to get **+** buttons (before, between and after its
  elements) and pick an element: resistor, inductor, capacitor, voltage and current sources, dependent sources,
  ammeter, voltmeter. Faster: tap an element in *Elements* and then tap branches to place it there (tap it again to stop).
- **Drag from a node or a wire** to draw a new branch (it snaps to the grid, and square or parallel to slanted
  branches). *Parallel branch* adds one next to the selected branch.
- Elements are numbered automatically (R1, R2…, C1…, L1…, E1…, I1…). Labels are optional: `U_1`, `I_{x}` for
  subscripts, `ohm` → Ω, `uF` → μF, or tap the symbol buttons under the label (Ω μ k M m _ ² ° ·) - handy with an
  on-screen keyboard. Source arrows: ↑ / ↓ (← / →) buttons, or tap the source again.
- Right-click or press and hold a branch, element or node for a menu (e.g. *Delete branch*). Draw a lasso from empty
  space to select several branches and move them with the blue ✥ handle.
- **Insert circuit** puts it in the middle of the view at a standard size, selected, as one group of **ordinary pen
  strokes** - always **black**, whatever the pen color, no background - resize it in the note like any selection: erase any part of it, recolor it or write on it like your own handwriting. One undo removes
  the whole circuit. The editor keeps your last circuit until Obsidian is closed.
- **Edit it later:** select the circuit → right-click / selection menu → **Edit circuit…**. The editor opens with the
  circuit as it was; *Update circuit* puts the new one in the same place and size (one undo step). Writing over it
  stays; once a part of the circuit is **erased**, it can no longer be edited.
- **Pinch with two fingers** to zoom and move the sheet (mouse: wheel scrolls, Ctrl + wheel zooms); **Fit** centers the
  circuit again. On a portrait tablet the sheet fills the whole free height and the panels sit compactly below it.
- The bar under the panels, next to *Cancel* and *Insert circuit*, has Undo, Redo, Start over, Fit, **?** (these tips) and **⚙**: On / Off
  for automatic numbering, junction dots, + on all branches and "ask for a label after inserting". Lines use your
  current pen thickness. Turning **automatic numbering** off also removes the automatic labels already in the circuit
  (R1, C2…; your own labels stay), turning it on numbers them again (Undo brings them back). The ⚙ options are
  remembered - after a restart too.
- **Just one element:** ⋯ menu → **Circuit element…** (also a toolbar shortcut or a radial menu field) - pick a
  resistor, coil, capacitor, source or meter from the list and it goes into the note with short leads, labeled
  according to automatic numbering (L1, or none). It is an ordinary circuit drawing: resize it, write on it or open it
  with *Edit circuit…*.

#### 3D solids
⋯ menu (or *+ Insert* / the *Insert* tab), a toolbar shortcut, or the command *Insert 3D solid*. The window is laid
out like the circuit editor: the preview, a strip of the solids next to it and the solid's options (its proportions,
look and coloring parts); the bar below has ↺ (back to isometric), **?** (tips) and **⚙** (view, hidden edges, center
lines). In a narrow window or on a portrait tablet the preview is on top and the solids in a row under it.

- **Solids:** cube, cuboid, cylinder, tube, cone, truncated cone, sphere, hemisphere, torus, prism and pyramid (3-8
  sides), tetrahedron, wedge.
- **Proportions only:** the sliders change the shape, not the size - e.g. the height of a cylinder as a multiple of
  its diameter, the wall of a tube, the hole of a torus, the number of sides of a prism. A cube, sphere, hemisphere and
  tetrahedron have none. The size is set in the note: the solid goes in at a standard size - select it and drag a
  corner. (Solids from earlier versions keep their shape.)
- **Views:** isometric, or free - **drag the preview** to rotate the solid to any angle (the *Drag to rotate* badge
  on the preview says so).
- **Hidden edges:** hidden, dashed or solid; **center lines** (dash-dot) for round solids, prisms and pyramids.
- The outlines of curved surfaces are computed exactly, so cylinders, spheres and rings stay smooth.
- **Look:** the color of the lines (black unless you pick another), and *Lines only* or *Shaded* - filled in four
  clear tones (lighter where the light falls, from the upper left), gray or in a color you pick. The swatches are the
  default pen colors; **+** adds a color of your own to this window's list (kept in the settings, separate from the
  pen colors).
- **Color parts:** tap *Color parts…* - a banner over the preview says what to do and holds the colors and *Done*.
  With a mouse or a hovering pen the edge or face under the pointer is shown in the chosen color before you tap; tap it
  to color it, tap it again to take the color off. *Clear* takes all these colors off.
- **Insert solid** puts it in the middle of the view as one group of ordinary pen strokes (fills are filled shapes
  under the lines): one tap selects it, the eraser cuts it, one undo removes it.
- **Edit it later:** select the solid → **Edit solid…** in the selection menu. Change anything; *Update solid* keeps
  its place and size on the page (one undo step). Moving, scaling, recoloring it or writing over it is fine; once a
  part of it is **erased**, it can no longer be edited (the option is gone).

</details>

### Export and history

<details>
<summary>PDF export, printing, version history, PDFs without Obsidian</summary>

#### Export to PDF
**⋯ → Export to PDF** (or the command). Choose where to save it each time, or set a default: next to the note, a vault
folder, or - on desktop - a folder on your computer. Page sizes, patterns, images and PDF backgrounds are kept; page
titles become bookmarks. Resolution: Settings → Files → Export and import.

#### Printing
**⋯ → Print…** On desktop the system print dialog opens with one sheet per page (endless pages are cut into A4 sheets).
On phones and tablets plugins can't open a print dialog, so the note is exported to PDF - print it from your PDF viewer.

#### Version history
Turn it on in Settings → Files → Version history (off by default). Versions are then saved automatically: while you work (at most every N minutes), when you close the note, before pages are
deleted and before an older version is restored. Identical and empty versions are never stored.

**⋯ → Version history…** lists versions by day with a preview: **restore** (can be undone), **open as a copy**,
**save a version now** or **delete**. The last 24 hours keep every version, older days keep one per day.
Retention and a size limit per note: Settings → Files → Version history.

#### PDF without Obsidian (`hnote2pdf.py`)
A small Python script (3.8+, no extra packages; Pillow optional) turns `.hnote` notes into vector PDFs on any computer.

1. Settings → Files → Export and import → **Save hnote2pdf.py**, or the command *Copy terminal line to convert this note to
   PDF with Python*.
2. Run it:

```bash
python3 hnote2pdf.py "Lectures/Physics/Lecture 1.hnote"          # → Lecture 1.pdf next to the note
python3 hnote2pdf.py "Lecture 1.hnote" -o ~/Desktop/lecture.pdf
python3 hnote2pdf.py MyVault -r -o ~/PDF/                         # every note in a folder, recursively
python3 hnote2pdf.py ".Lecture 1.hnote-data/history/20261019-212953_0f315cad_auto.hnote.gz"   # an old version
```

Options: `--no-pattern`, `--pressure 0.7` / `--no-pressure`, `--vault PATH`. The file format is described at the top
of the script and in [`src/tools/README.md`](src/tools/README.md).

After updating the plugin, save the script again from Settings so it knows the newest features (for example round
highlighter ends since 3.20.0).

</details>

### Your data and privacy

<details>
<summary>Where notes and images are stored, what the plugin does and doesn't do</summary>

#### Where your data lives
```
Lectures/Physics/Lecture 1.hnote                  ← the note (plain JSON)
Lectures/Physics/.Lecture 1.hnote-data/           ← hidden folder of this note
    attachments/        images, plots, imported PDF pages
    history/            versions (gzip) + images only old versions use
    meta.json
```
- The hidden folder **moves, renames and is deleted together with the note** - the two contain everything.
- Images the note no longer uses move to `history/attachments` and are removed once no version needs them.
- Prefer Obsidian's attachment folder? Settings → Files → Export and import → *Where to keep pasted images and PDF pages*.
  Some sync services (e.g. Obsidian Sync) skip hidden folders.
- Want **one file with everything**? Choose *Inside the note file* there: images and PDF pages are stored in the
  `.hnote` file itself (bigger file - a 30-page PDF is roughly 5-15 MB - and some sync plans limit file size).
  The command *Embed images of the current note into the note file* does it for an existing note; the hidden-folder
  command moves them back out. Version history keeps each embedded image only once (`history/blobs`).

#### Privacy
- **No network requests, no telemetry.** PDF import uses the PDF engine bundled with Obsidian.
- **Writes** only `.hnote` notes, their hidden `.<name>.hnote-data` folders and - when you ask - `hnote2pdf.py`.
  Files outside the vault only when you pick a folder on your computer for PDF export (desktop).
- **Reads** only `.hnote` files, never your Markdown notes. The vault file list is used to find other notes (so a
  renamed note can't take over another note's folder) and to offer folders for PDF export.
- **Clipboard** only when you ask: copy / paste, a screenshot, a calculator result or the `hnote2pdf.py` command - and
  while waiting for a Snipping Tool screenshot you started.
- **Desktop-only extras:** saving PDFs outside the vault, the Windows Snipping Tool, and reading images from the system
  clipboard. Everything else works on desktop, tablets and phones.

</details>

### Settings and controls

<details>
<summary>Toolbar, pen and touch, OLED care, all settings, commands</summary>

#### Toolbar and the ⋯ menu
Settings → Appearance → **Toolbar** decides what is on the toolbar:
- **Tool options** - popups (tap the active tool again), a **dock**: a floating bar under the toolbar with the active
  tool's thickness, colors and options, or a **side dock**: the same bar upright at the edge, following your pen.
- **Tools** - hand, eraser, highlighter, selection, shapes, undo / redo (the pen and the colors always stay).
- **Shortcut buttons** - calculator, zoom, plot, circuit, circuit element, insert image, pages panel, page style, screenshot,
  import / export PDF, print, version history, fit to width. Reorder (‹ ›), remove (×) or add from *Available*. The
  pages panel is not there by default - it has its own handle at the edge of the view and stays in the ⋯ menu.

Everything else is in the **⋯ menu** (nothing appears twice), together with quick switches for pen pressure and palm
rejection.

#### Pen and touch
- **Pen pressure** on / off and strength.
- **Thickness:** the widths behind the thin / medium / thick buttons, for the pen, the highlighter and shapes.
- **Palm rejection:** *Auto* ignores touch while the pen is near or was just used, and large contacts;
  *Strict* - fingers never scroll.
- **Pinch to zoom:** a sliding hand only scrolls, a resting hand (3+ contacts) does nothing. Can be turned off.
- **Long-press menu:** hold a finger still for the page menu.
- **Pen side button:**
  - *Switch to the previous tool*: a click toggles between the current and the previous
    tool, e.g. Shapes ↔ Pen.
  - *Hold: draw with another tool*: a stroke drawn with the button held uses the chosen tool (eraser, selection,
    highlighter or pen); let go and the previous tool is back.
  - *Radial menu at the pen* (default): tools and colors in a ring around the pen tip. Tap one, or keep the pen down and
    slide towards it. It also opens when you press the button while writing (the stroke being written is then
    dropped). **Tool and color in one go:** press the pen on Pen, Highlighter or Shapes, slide onto a color without
    lifting and lift - that tool is selected in that color (while you hold a tool, the inner ring shows its colors).
  - Also: page menu, undo, redo, Snipping Tool (Windows) or nothing. Holding the pen still on the
    screen (Windows press-and-hold) does not trigger it.
  - **How to press it:** hold the button and **tap the screen** with the pen. Pens on Windows tablets report the
    button only with the tip on the screen - pressed while the pen hovers or in the middle of a stroke they send no
    event at all, so nothing can react (for that, use the radial menu key below). Holding the button on the screen
    runs the action once. *Debug logging* (Troubleshooting) records what your pen sends.
- **Tap with two fingers to undo** (three fingers: redo). Off by default; ignored while the pen is near the screen.
- **Mouse:** middle-button drag and a hold-a-key drag (default Space) move the page.
- **Radial menu without a pen:** Settings → Tools → Mouse and keyboard → *Radial menu key*: click *Change…*, press the
  key (optionally with Ctrl/Alt/Shift). Then press it over a note - no need to click the note first - and the ring
  opens at the mouse pointer. The command *Open radial menu* can also get a hotkey in Obsidian's settings.
- **Radial menu size:** *Compact* (default), *Normal* or *Large* (Settings → Controls → Pen button and radial menu).
- **Editing the radial menu** (same page): the ring itself is the editor - × removes a
  field, + adds a tool or a shortcut (2-8, e.g. *3D solid*, *Pages panel*, *Calculator (mini)*), drag a tool round
  the ring to move it, tap a color to change it (0-4 colors of its own, independent of the toolbar's).

#### OLED care
- **Fade the toolbar while writing** - comes back when the pen or cursor gets close.
- **Pixel shift** - the view moves by 1-2 px every few minutes.
- **Dim when idle** - after 1-30 minutes; the first tap only wakes it.

#### All settings
The settings list their groups on the left - click a group to unfold its pages, click a page to open it on the right
(on a narrow screen: the list first, then the page with *← Settings*). The search field above the list (× clears it)
finds a setting by its name or description on all pages. Rarely needed options are folded under **Advanced** at the
bottom of each page.

| Group → page | What you can set |
|---|---|
| Tools → Pen | pressure, thickness values (Advanced: sensitivity strength) |
| Tools → Colors | five quick colors for the pen and for the highlighter |
| Tools → Mouse and keyboard | middle-button and hold-a-key panning, the radial menu key |
| Controls → Touch and palm | palm rejection, pinch zoom, long-press menu (Advanced: timings, palm size) |
| Controls → Pen button and radial menu | side button (switch / hold / radial menu …), radial menu size, the radial menu editor |
| Controls → Display and OLED | canvas sharpness, fading toolbar, pixel shift, dim when idle (Advanced: low-latency ink) |
| Appearance → Toolbar | tool options (popups / dock / side dock), tools and shortcut buttons |
| Appearance → Pages | new notes light or dark, default pattern and paper, pages panel side and handle (Advanced: panel columns) |
| Appearance → View | dark pages on screen, favorite zooms, zoom when opening, two pages side by side, dim other pages (Advanced: odd number of pages) |
| Files → Export and import | where images are stored, the Python converter, PDF location (Advanced: PDF resolution) |
| Files → Naming scheme | how new notes are named (Advanced: separators and date format) |
| Files → Version history | on / off, interval, retention (Advanced: space limit per note) |
| Troubleshooting | debug logging (with a log viewer and a button for the developer console – no keyboard needed), performance overlay |
| About | the logo, name, version, description and author |

Also kept in the settings data: `radialSize` (the radial menu size), `solidColors` (the colors added with + in the
Insert solid window) and `circuitLook` (the ⚙ options of the circuit editor).

#### Commands (Ctrl/Cmd + P)

| Command | |
|---|---|
| Create new handwritten note | |
| Open calculator / Open mini calculator | |
| Open radial menu (at the mouse pointer) | |
| Insert function plot into handwritten note | |
| Insert circuit into handwritten note | |
| Insert 3D solid into handwritten note | |
| Export current note to PDF / Print current note | |
| Show version history / Save a version now | |
| Go to page… / Set title of the current page | |
| Zoom to favorite zoom (repeat to cycle) / Save current zoom as favorite | |
| Move images of the current note into its hidden folder | for notes created before the hidden folder existed, or to take embedded images out of the note file |
| Embed images of the current note into the note file | one self-contained `.hnote` file |
| Remove unused images from the current note's hidden folder | |
| Save the PDF converter script / Copy terminal line to convert this note to PDF with Python | |
| Show debug log | when *Debug logging* is on (Settings → Troubleshooting) |

</details>

### For developers

<details>
<summary>Project layout, scripts, releasing</summary>

#### Project layout
```
src/main.ts             plugin + the view (lifecycle, loading / saving notes)
src/styles.css          all styles
src/view/*.ts           view features as mixins (input, navigation, selection, currentPage, pagesPanel, toolbar, versions, …)
src/format.ts           file format versions and migrations (v1 → v4)
src/pageFormat.ts       page sizes (A4, landscape, endless)
src/templates.ts        page patterns (shared geometry for screen, thumbnails, PDF)
src/math/               calculator, expression parser, units, function plots
src/circuit/            circuit editor: model and operations, geometry, Hershey font, the editor dialog
src/solid/              3D solids: shapes, projection, hidden lines, shading, the Insert solid dialog
src/gearPopover.ts      the ⚙ options panel shared by the circuit and solid dialogs
src/keys.ts, penButton.ts  key combinations; the pen side button (one press = one action)
tests/                  node:test unit tests (npm test)
src/tools/hnote2pdf.py  standalone converter; src/tools/embed_script.py copies it into src/converterScript.ts
scripts/                esbuild.config.mjs (build), build-site.mjs (website), deploy.mjs (copy the build into a vault)
site/                   website + live demo: content.mjs (texts and links), render.mjs, site.css, shim/ (fake Obsidian API)
manifest.json           plugin manifest - stays in the repository root, Obsidian reads it from there
.github/workflows/      release.yml: GitHub release on a version tag · pages.yml: the website on every push to master
build/                  build output (not committed)
```

#### Scripts
```bash
npm install
npm run dev           # build into build/ and rebuild on change
npm run build         # production build into build/
npm run typecheck     # TypeScript check
npm test              # unit tests (tests/*.test.ts)
npm run lint          # ESLint with Obsidian's review rules (eslint-plugin-obsidianmd)
npm run embed         # after changing src/tools/hnote2pdf.py
npm run deploy:local  # build and copy build/* into the vault folder set in .vault-plugin-dir
npm run site:dev      # website + live demo on http://localhost:8080 (rebuilds on change)
npm run site:build    # website into build/site/
npm run site:typecheck  # TypeScript check of the website and the demo
```

#### Releasing
Set the same version in `manifest.json` and `package.json`, then push a tag with that version (no `v` prefix).
`release.yml` builds the plugin and creates the GitHub release. The website (`pages.yml`) is published on every push
to `master`.

</details>

## License

[MIT](LICENSE) - free to use, change and share, also commercially, as long as the copyright notice and the license
text are kept.
