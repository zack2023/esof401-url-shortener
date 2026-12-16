# Recipe for the app's container image.

# 1. Start from a small official Linux image that already has Node.js 22.
FROM node:22-alpine

# 2. All following commands run inside /app in the image.
WORKDIR /app

# 3. Copy ONLY the dependency list first and install. Docker caches each step,
#    so if package.json did not change, this slow step is reused next build.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# 4. Now copy the source code (changes often, so it comes after the install).
COPY src ./src

# 5. Run as the unprivileged "node" user, not as root: safer if the app is hacked.
USER node

ENV NODE_ENV=production \
    PORT=3000

# 6. Documents which port the app listens on.
EXPOSE 3000

# 7. Docker checks /health every 15 s and marks the container "unhealthy" if it fails.
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://localhost:3000/health || exit 1

# 8. The command that runs when the container starts.
CMD ["node", "src/server.js"]
