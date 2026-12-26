# syntax=docker/dockerfile:1

# hugo.Sites and hugo.Data require Hugo 0.156 or newer.
FROM hugomods/hugo:nightly AS builder

WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/src/resources/_gen/images hugo --minify --destination /site

FROM nginx:1.27-alpine AS runtime

RUN sed -i 's|application/javascript[[:space:]]*js;|application/javascript js mjs;|' /etc/nginx/mime.types

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /site /usr/share/nginx/html

EXPOSE 80