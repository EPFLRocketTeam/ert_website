# EPFL Rocket Team Website

This repository contains the EPFL Rocket Team website. The live site is a Hugo static site, built into an Nginx container for deployment.

## Repository Layout

- `hugo/` contains the Hugo project: content, data, static assets, theme, Dockerfile, and Dokploy Compose configuration.
- `tools/` contains supporting project tools, including the Sveltia CMS GitHub OAuth Cloudflare Worker (`tools/sveltia-cms-auth/`).
- `unsorted/` contains archived or in-progress material and is not part of the production Hugo build.

## Local Development

Install Hugo Extended, then run the development server:

```sh
cd hugo
hugo server -D
```

Open <http://localhost:1313>. Hugo serves drafts in this mode.

To preview the production Nginx image locally:

```sh
cd hugo
docker build -t epfl-rocket-team-website .
docker run --rm -p 8080:80 epfl-rocket-team-website
```

Open <http://localhost:8080> and stop the container with Ctrl+C.

## Dokploy Deployment

Dokploy builds the website from the Compose file at `hugo/compose.yml`. Configure the Dokploy application to use that Compose file from the repository, keeping the Compose project/build directory at `hugo/`.

The Compose service uses `context: .` and `dockerfile: Dockerfile`, so its build context is the `hugo/` directory. The Dockerfile runs `hugo --minify --destination /site`, then copies the generated site into Nginx. The container serves the static site on port `80`; Compose does not publish a host port because Dokploy routes traffic to the service through its proxy. Configure the site domain to target the `website` service on port `80`.

The builder uses `hugomods/hugo:nightly` (currently Hugo `0.166.0-DEV`). Keep it at Hugo `0.156` or newer because the templates use the `hugo.Sites` and `hugo.Data` APIs.

Dokploy builds and deploys the configured Git revision when a deployment is triggered. Automatic deploy-on-push depends on the repository and branch settings configured in Dokploy.

The Hugo `.dockerignore` excludes generated output, editor files, and `.env` secrets from the image build context.

## Content and Assets

- Edit Markdown content under `hugo/content/` and its locale-specific content directories.
- Shared structured content is in `hugo/data/`.
- Website assets are in `hugo/static/`.
- Theme layouts and shortcodes are in `hugo/themes/EPFL-Rocket-Team/`.

Run `hugo --minify` from `hugo/` to generate a production build in `hugo/public/`.

### LLM-friendly index

Hugo generates `/llms.txt` at build time from published page titles and descriptions. It uses a page's `description`
front matter, falling back to `header_text`; the introduction comes from the site description in `hugo/hugo.toml`.
The file helps compatible AI tools discover the site's content, but does not guarantee discovery or inclusion.

### Images

Source images are organised under `hugo/static/images/library/` by purpose, including `projects/`, `sponsors/`,
`team/`, and `gallery/`. The CMS uploads to the appropriate library folder. Keep source images in their original
format; Hugo generates cached WebP variants for JPEG and PNG images under `/images/` and `/board/`, and resizes
oversized WebP images. This applies where the site's templates or Markdown image renderer use the image processor.
SVG, AVIF, GIF, video, and external images are left unchanged. For raw HTML, use the `image-url` shortcode; template
authors can use the `image-url.html` partial.

Existing image URLs are preserved by `hugo/data/legacy_images.yml`: Hugo publishes the original bytes at each old URL
as well as the organised source path. Do not remove a mapped source without updating that compatibility mapping.
Originals remain publicly available, so this migration reduces image transfer sizes but not published site size.
The first build may take several minutes; Docker builds cache generated variants when BuildKit's cache is retained.

## Sveltia CMS (`/admin/`)

A browser-based content editor powered by **Sveltia CMS** is served as static files from `hugo/static/admin/` (no Node build step required).

- Configuration: `hugo/static/admin/config.yml`
- Editable collections:
  - **Site Data**: `hugo/data/board_members.yml` (photos in `hugo/static/images/library/team/board/`), `hugo/data/team_members.yml`, `hugo/data/sponsors.yaml` (logos in `hugo/static/images/library/sponsors/`, with `homepage` toggle for featured homepage sponsors), `hugo/data/semester_projects.yml`, `hugo/data/open_positions.yml`, `hugo/data/homepage_projects.yml`, and `hugo/data/testimonials.yml`
  - **Projects**: `hugo/content/projects/` (overview page + individual projects with specs, highlights, FAQ, and call-to-action banners)
  - **Pages**: all standalone pages under `hugo/content/`
  - **Posts**: `hugo/content/posts/`
- **Local editing**: run `hugo server -D` and open `http://localhost:1313/admin/` in a Chromium browser to edit the local repository directly, or sign in with a GitHub Personal Access Token.
- **Production GitHub login**: handled by the `ert-website-sveltia-cms` Cloudflare Worker in `tools/sveltia-cms-auth/` (configured as `backend.base_url` in `hugo/static/admin/config.yml`). Cloudflare deploys it directly from this repository with root directory `/tools/sveltia-cms-auth` and deploy command `npx wrangler deploy`. Required runtime environment variables/secrets under **Worker → Settings → Variables and Secrets** are `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `ALLOWED_DOMAINS=epflrocketteam.ch` (see `tools/sveltia-cms-auth/README.md`).
- **Homepage sponsors**: under Site Data → Sponsors & Homepage, enable **Show on Homepage** for each sponsor to feature.
- **Contact emails**: Site Data → Contact Form Email controls the recipient and email copy. The new Cloudflare Worker and Amazon SES integration must be configured before it is enabled; see `tools/contact-worker/README.md`. Until then the form keeps using the existing endpoint.

## Validation

A Hugo production build (`hugo --minify`) validates templates and generates the site; the Dokploy Docker build runs
the same Hugo production build inside its builder stage.

After building, run `sh tests/check-image-output.sh public` from `hugo/` to verify legacy image URLs and representative
processed images.
Run `sh tests/check-llms-output.sh public` to verify the generated LLM index and its page links.
