# cloudflared with a start guard: without CLOUDFLARE_TUNNEL_TOKEN it exits 0 and, with
# `restart: on-failure`, stays stopped (A-033). Build context: the repository root.
FROM cloudflare/cloudflared:latest AS cloudflared

FROM alpine:3
RUN apk add --no-cache ca-certificates
COPY --from=cloudflared /usr/local/bin/cloudflared /usr/local/bin/cloudflared
COPY --chmod=0755 docker/cloudflared/entrypoint.sh /usr/local/bin/entrypoint.sh
USER 10001:10001
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
