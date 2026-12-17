# Organizr image built from this fork.
#
# Builds on the official image (nginx, php-fpm, s6, cron) and bakes this
# repository's git history into /app/organizr. On start, init-org syncs
# /config/www/organizr to the baked commit instead of pulling causefx/Organizr,
# so the code version always matches the image tag.
ARG BASE_IMAGE=organizr/organizr:latest
FROM ${BASE_IMAGE}

ARG VCS_REF=unknown
LABEL org.opencontainers.image.source="https://github.com/joshlove007/Organizr" \
      org.opencontainers.image.title="Organizr (joshlove007 fork)" \
      org.opencontainers.image.revision="${VCS_REF}"

COPY .git /app/organizr/.git
COPY docker/root/ /

RUN set -e; \
    chmod +x /etc/s6-overlay/s6-rc.d/init-org/run; \
    git config --global --add safe.directory /app/organizr; \
    git -C /app/organizr config --unset-all "http.https://github.com/.extraheader" || true; \
    git -C /app/organizr rev-parse HEAD > /app/organizr.commit
