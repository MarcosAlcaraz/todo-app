# Android build image for apps/mobile (scripts/build-apk.sh): JDK 17, Android SDK and Node 22.
# Versions follow react-native 0.88.2 (gradle/libs.versions.toml): compileSdk 37, build-tools
# 37.0.0, NDK 27.1. Other components a library asks for (e.g. an older build-tools) are installed
# by Gradle on demand into the SDK volume (licenses accepted here). Runs as the calling user; no
# secrets are baked into the image.
FROM node:22-bookworm-slim AS node

FROM eclipse-temurin:17-jdk-noble
ARG CMDLINE_TOOLS=17093898
ENV ANDROID_HOME=/opt/android-sdk \
    ANDROID_SDK_ROOT=/opt/android-sdk \
    COREPACK_HOME=/opt/corepack \
    GRADLE_USER_HOME=/cache/gradle \
    HOME=/tmp/home \
    CI=1
ENV PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$PATH

RUN apt-get update \
  && apt-get install -y --no-install-recommends unzip git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY --from=node /usr/local/bin/node /usr/local/bin/node
COPY --from=node /usr/local/lib/node_modules /usr/local/lib/node_modules
RUN ln -s ../lib/node_modules/corepack/dist/corepack.js /usr/local/bin/corepack \
  && ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
  && ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx \
  && corepack enable --install-directory /usr/local/bin pnpm \
  && corepack prepare pnpm@12.18.0 --activate \
  && node --version && pnpm --version

RUN mkdir -p $ANDROID_HOME/cmdline-tools \
  && cd /tmp \
  && curl -fsSLo tools.zip https://dl.google.com/android/repository/commandlinetools-linux-${CMDLINE_TOOLS}_latest.zip \
  && unzip -q tools.zip && rm tools.zip \
  && mv cmdline-tools $ANDROID_HOME/cmdline-tools/latest \
  && yes | sdkmanager --licenses > /dev/null \
  && sdkmanager --install "platform-tools" "platforms;android-37.0" "build-tools;37.0.0" \
       "ndk;27.1.12297006" "cmake;3.22.1" > /dev/null \
  && for d in platform-tools platforms/android-37.0 build-tools/37.0.0 ndk/27.1.12297006 cmake/3.22.1; do \
       test -d "$ANDROID_HOME/$d" || { echo "missing SDK component: $d" >&2; exit 1; }; \
     done \
  && chmod -R a+rwX $ANDROID_HOME \
  && chmod -R a+rwX $COREPACK_HOME \
  && mkdir -p /cache/gradle /cache/pnpm /tmp/home /build \
  && chmod 1777 /cache /cache/gradle /cache/pnpm /tmp/home /build

COPY --chmod=0755 docker/android/build-in-container.sh /usr/local/bin/build-in-container.sh
WORKDIR /build
ENTRYPOINT ["/usr/local/bin/build-in-container.sh"]
