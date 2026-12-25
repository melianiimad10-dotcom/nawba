FROM caddy:2.11.9-alpine
COPY Caddyfile /etc/caddy/Caddyfile
COPY site /srv/nawba
COPY ca-fingerprint.sh /usr/local/bin/ca-fingerprint
# Ports above 1024 need no privilege, so the file capability can go and the
# server can run as an ordinary user.
RUN sed -i 's/\r$//' /etc/caddy/Caddyfile /usr/local/bin/ca-fingerprint \
    && chmod 755 /usr/local/bin/ca-fingerprint \
    && setcap -r /usr/bin/caddy \
    && addgroup -g 1000 nawba && adduser -D -H -u 1000 -G nawba nawba \
    && chown -R nawba:nawba /data /config
USER nawba
EXPOSE 8080 8443
