# Organizr image built from this repository.
#
# Builds on the official image (nginx, php-fpm, s6, cron) and bakes this
# repository's git history into /app/organizr. On start, init-org brings
# /config/www/organizr to the newer of the baked code and the update source
# on GitHub (ORGANIZR_REPO, or Settings > Main > Update Source), so restarting
# the container updates Organizr just like the official image. Settings >
# Updates > Update Now updates in place through /app/organizr-update.sh.
ARG BASE_IMAGE=organizr/organizr:latest
FROM ${BASE_IMAGE}

ARG VCS_REF=unknown
ARG IMAGE_NAME=joshlove007/organizr
ARG GITHUB_REPO=joshlove007/Organizr
LABEL org.opencontainers.image.source="https://github.com/${GITHUB_REPO}" \
      org.opencontainers.image.title="Organizr (${IMAGE_NAME})" \
      org.opencontainers.image.revision="${VCS_REF}"
ENV ORGANIZR_REPO=${GITHUB_REPO}

COPY .git /app/organizr/.git
COPY docker/root/ /

RUN set -e; \
    chmod +x /etc/s6-overlay/s6-rc.d/init-org/run /app/organizr-update.sh; \
    git config --global --add safe.directory /app/organizr; \
    git -C /app/organizr config --unset-all "http.https://github.com/.extraheader" || true; \
    git -C /app/organizr rev-parse HEAD > /app/organizr.commit; \
    echo "${IMAGE_NAME}" > /app/organizr.image
