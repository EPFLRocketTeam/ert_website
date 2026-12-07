# EPFL Rocket Team Website

This repository contains the EPFL Rocket Team website. The live site is a Hugo static site, built into an Nginx container for deployment.

## Repository Layout

- `hugo/` contains the Hugo project: content, data, static assets, theme, Dockerfile, and Dokploy Compose configuration.
- `tools/` contains supporting project tools.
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

The Hugo `.dockerignore` excludes generated output, local Node/TinaCMS artifacts, editor files, and `.env` secrets from the image build context.

## Content and Assets

- Edit Markdown content under `hugo/content/` and its locale-specific content directories.
- Shared structured content is in `hugo/data/`.
- Website assets are in `hugo/static/`.
- Theme layouts and shortcodes are in `hugo/themes/EPFL-Rocket-Team/`.

Run `hugo --minify` from `hugo/` to generate a production build in `hugo/public/`.

## TinaCMS (Optional)

TinaCMS is used for content editing. From `hugo/`, install the Node dependencies and provide the credentials in a local `.env` file:

```sh
yarn install
```

Required variables are `NEXT_PUBLIC_TINA_CLIENT_ID` and `TINA_TOKEN`. Start TinaCMS with:

```sh
npx tina-dev dev
```

Do not commit `.env` files or credentials.

## Validation

There is no automated test suite configured. A Hugo production build (`hugo --minify`) validates templates and generates the site; the Dokploy Docker build runs the same Hugo production build inside its builder stage.
