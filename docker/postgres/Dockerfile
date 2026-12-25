FROM postgres:16.16-alpine3.25
RUN apk add --no-cache openssl
COPY nawba-db.sh /usr/local/bin/nawba-db
RUN sed -i 's/\r$//' /usr/local/bin/nawba-db && chmod 755 /usr/local/bin/nawba-db
