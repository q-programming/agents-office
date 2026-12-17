# syntax=docker/dockerfile:1
FROM node:25-alpine AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json ./
COPY shared/package.json shared/
COPY server/package.json server/
COPY web/package.json web/
RUN npm ci
COPY shared shared
COPY server server
COPY web web
RUN npm run build -w web && \
    cd server && npx esbuild src/index.ts --bundle --minify --legal-comments=eof --platform=node --format=esm --target=node22 \
      --outfile=dist/index.js "--banner:js=import{createRequire}from'node:module';const require=createRequire(import.meta.url);" && \
    mkdir /data-empty

FROM node:25-alpine AS node-slim
# UPX effort: -1 (fast) .. -9, or --best (~2 MB smaller than -9 but ~19x slower); CI uses -1 for PRs, -9 for master.
ARG UPX_LEVEL=-9
RUN apk add --no-cache binutils upx
# Same-distro musl/libstdc++/libgcc as the node binary links against; -L dereferences the libstdc++ symlink.
RUN mkdir -p /rootfs/lib /rootfs/usr/lib && \
    strip --strip-all -o /rootfs/node /usr/local/bin/node && \
    cp -L /lib/ld-musl-*.so.1 /rootfs/lib/ && \
    cp -L /usr/lib/libstdc++.so.6 /usr/lib/libgcc_s.so.1 /rootfs/usr/lib/ && \
    strip --strip-unneeded /rootfs/usr/lib/*.so.* && \
    mkdir -p /rootfs/licenses && \
    { cp /usr/local/LICENSE /rootfs/licenses/NODE_LICENSE 2>/dev/null \
      || cp /usr/local/share/doc/node/LICENSE /rootfs/licenses/NODE_LICENSE 2>/dev/null \
      || wget -qO /rootfs/licenses/NODE_LICENSE "https://raw.githubusercontent.com/nodejs/node/v${NODE_VERSION}/LICENSE"; } && \
    test -s /rootfs/licenses/NODE_LICENSE && \
    if [ "$(uname -m)" = "x86_64" ]; then upx ${UPX_LEVEL} -q /rootfs/node; fi

FROM scratch
ARG VERSION=dev
LABEL org.opencontainers.image.title="Agents Office" \
      org.opencontainers.image.description="Live pixel-art office visualising AI coding agent activity" \
      org.opencontainers.image.source="https://github.com/q-programming/agents-office" \
      org.opencontainers.image.licenses="GPL-3.0-or-later" \
      org.opencontainers.image.version="$VERSION"
COPY --from=node-slim /rootfs/lib /lib
COPY --from=node-slim /rootfs/usr/lib /usr/lib
COPY --from=node-slim /rootfs/node /node
ENV NODE_ENV=production \
    OFFICE_HOST=0.0.0.0 \
    OFFICE_PORT=3333 \
    OFFICE_DATA_DIR=/data \
    OFFICE_WEB_DIR=/app/web \
    OFFICE_VERSION=$VERSION
WORKDIR /app
COPY --from=build --chown=65532:65532 /data-empty /data
COPY --from=build /app/server/dist/index.js ./index.js
COPY --from=build /app/web/dist ./web
COPY collector/cli.mjs collector/agents-office-hook.mjs ./collector/
COPY LICENSE THIRD_PARTY_NOTICES.md /app/licenses/
COPY --from=node-slim /rootfs/licenses/NODE_LICENSE /app/licenses/NODE_LICENSE
USER 65532:65532
VOLUME /data
EXPOSE 3333
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD ["/node", "-e", "fetch('http://127.0.0.1:3333/api/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["/node", "index.js"]
