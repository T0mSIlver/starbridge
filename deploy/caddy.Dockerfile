# Caddy with the rate_limit handler, which stock Caddy lacks, for Umami's public collect endpoint
# (Caddyfile). The module is pinned to a commit; it has no recent release tag. Caddy's version is
# pinned too: a new image recreates the container, which drops every open connection, so it
# changes only when this file does.
FROM caddy:2.11.9-builder@sha256:409a9e515de42fb07fda78ac23b0c37f75d6a039858c399cad3de5c1c97eeeeb AS build
RUN xcaddy build --with github.com/mholt/caddy-ratelimit@5625512f24f6f59d6f64fb3aafe5eecff0b286db

FROM caddy:2.11.9@sha256:ba5419d52b77fc3e52d78418342ed27f009d9d36dbae790d12a5dfbbde1b4ab7
COPY --from=build /usr/bin/caddy /usr/bin/caddy
