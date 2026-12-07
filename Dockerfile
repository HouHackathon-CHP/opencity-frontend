# SPDX-FileCopyrightText: 2026 HouHackathon-CHP
# SPDX-License-Identifier: Apache-2.0
FROM node:22-alpine@sha256:1314fb30ec37592d5845e5a160d522c0e680972aa534549940b8d73bde88481a AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json ./
COPY src ./src
COPY public ./public
COPY services ./services
ARG VITE_DXOS_API_URL=http://localhost:8000
ARG VITE_DXOS_AUTHORITY=http://localhost:8081/realms/dxos
ENV VITE_DXOS_API_URL=$VITE_DXOS_API_URL
ENV VITE_DXOS_AUTHORITY=$VITE_DXOS_AUTHORITY
RUN npm run build

FROM nginx:alpine@sha256:54f2a904c251d5a34adf545a72d32515a15e08418dae0266e23be2e18c66fefa
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
