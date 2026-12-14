# Frontend build stage
FROM node:20-alpine AS builder
WORKDIR /app
ARG VITE_API_URL=http://localhost:8001
ENV VITE_API_URL=$VITE_API_URL
# `npm ci` requires a committed lockfile for reproducible, auditable installs.
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Production stage: serve the static build with nginx
FROM nginx:alpine AS runner
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
