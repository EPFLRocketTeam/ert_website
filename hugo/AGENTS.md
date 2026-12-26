# AGENTS.md - EPFL Rocket Team Website

## Project Overview

This is a **Hugo static site** for the EPFL Rocket Team. The site is multilingual (English, French, German) and uses a custom theme `EPFL-Rocket-Team`.

## Build Commands

### Hugo Development Server
```bash
hugo server -D
```
Starts the Hugo development server with drafts enabled at `http://localhost:1313`.

### Hugo Production Build
```bash
hugo
```
Generates the static site to the `public/` directory.

### Image Optimization
```bash
hugo --minify
```
Generates cached WebP variants for supported images used by the site.

## Project Structure

```
hugo/
├── content/           # English content (Markdown)
├── content.fr/        # French translations
├── content.de/        # German translations
├── data/              # Structured YAML data (board_members.yml, sponsors.yaml)
├── themes/
│   └── EPFL-Rocket-Team/  # Custom theme
├── static/            # Static assets (images, icons, admin/)
└── hugo.toml          # Hugo configuration
```

## Content Guidelines

### Frontmatter Format

All content files use YAML frontmatter:

```yaml
---
title: "Page Title"
subtitle: "OPTIONAL SUBTITLE"
header_title: "HEADER TITLE"
header_text: "Header description text"
header_background: "/images/path.jpg"
date: 2025-03-12T20:54:33+01:00
layout: single
padding: 30px
callToAction:
    text: "Button text"
    action: "BUTTON LINK"
specs:
  - key: "Label"
    value: "Value"
highlights:
  - key: "Label"
    value: "Value"
---
```

### Available Shortcodes

The theme provides many shortcodes. See `themes/EPFL-Rocket-Team/layouts/shortcodes/`:

- `{{< flexbox >}}` - Flexbox container
- `{{< specs >}}` - Specifications table
- `{{< highlights >}}` - Highlights section
- `{{< component-section >}}` - Rocket component section
- `{{< video >}}` - Video player
- `{{< gallery >}}` - Image gallery
- `{{< card >}}` - Card component
- `{{< accordion >}}` - Collapsible sections
- `{{< grid >}}` - Grid layout
- `{{< pdf-report src="/reports/report.pdf" title="Technical report" size="98 MB" >}}` - Scrollable PDF.js reader

### PDF Reports

Store reports in `static/reports/`. The `pdf-report` shortcode loads its styles and script only on pages that use it,
and loads the document automatically. All pages are continuously scrollable, but only pages near the reader's
viewport are rendered; offscreen canvases are released to limit memory use. Open/download links also work
without JavaScript. The original PDF remains available for text selection and assistive document readers.
Byte-range-capable hosting avoids fetching the entire PDF for a preview.
The toolbar includes page navigation, zoom, and a fullscreen toggle where the browser supports the Fullscreen API.
Visitors can leave fullscreen with the same button or Escape.

PDF.js 5.4.394 is self-hosted in `static/vendor/pdfjs/` with its Apache-2.0 license. When updating it, replace
`pdf.min.mjs` and `pdf.worker.min.mjs` together from the same `pdfjs-dist` release, along with `cmaps/`,
`standard_fonts/`, `wasm/`, and their licenses. No Node build step or external CDN is needed for the reader.

### Multilingual Content

- Add content to `content.fr/` for French
- Add content to `content.de/` for German
- Frontmatter and body content should be translated
- Keep file names consistent across language directories

## Code Style Guidelines

### Hugo Templates

- Use Hugo's built-in functions and template syntax
- Follow Go template conventions
- Use partials for reusable components in `layouts/partials/`

### Markdown Content

- Use ATX-style headers (`#`, `##`, `###`)
- Use fenced code blocks with language identifiers
- Keep lines under 120 characters when practical
- Use descriptive link text

### CSS/ Styling

- Theme uses two styles: `original` and `herman` (set in `hugo.toml`)
- Page-specific CSS can be defined in frontmatter: `css: "page.css"`
- Put custom CSS in `static/css/` directory

### Images

- Keep original images in `static/images/library/`, grouped by purpose (projects, sponsors, team, gallery, etc.).
- Reference their public paths, for example `/images/library/projects/example.jpg`. The CMS stores new uploads in the
  relevant library folder.
- Templates use the `image-url.html` partial to generate cached WebP variants for JPEG and PNG files under `/images/`
  or `/board/`, and resize oversized WebP files. Markdown images and the `image-url` shortcode use the same
  processing. SVG, AVIF, GIF, video, and remote URLs are left unchanged.
- `data/legacy_images.yml` maps former public paths to moved source files. Hugo republishes those original bytes at
  the old URLs; keep the mappings and source files together when editing the library.

## Development Workflow

1. Create/edit content in `content/` or `data/` (directly or via Sveltia CMS at `/admin/`, configured in `static/admin/config.yml`)
2. Run `hugo server -D` to preview changes
3. Build for production with `hugo`
4. Commit changes to git

## No Tests

This project does not have automated tests configured.
