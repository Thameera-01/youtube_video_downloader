FROM golang:1.26-alpine AS go-builder
WORKDIR /src/go-worker
COPY go-worker/go.mod go-worker/go.sum ./
RUN go mod download
COPY go-worker/ .
RUN CGO_ENABLED=0 go build -o /worker .

FROM node:22-alpine
RUN apk add --no-cache python3 py3-pip ffmpeg redis ca-certificates \
    && pip3 install --no-cache-dir --break-system-packages yt-dlp

WORKDIR /app/node-app
COPY node-app/package.json ./
RUN npm install --omit=dev
COPY node-app/ ./

COPY --from=go-builder /worker /app/worker
COPY entrypoint.sh /app/entrypoint.sh
RUN sed -i 's/\r$//' /app/entrypoint.sh && chmod +x /app/entrypoint.sh

ENV PORT=4000
ENV DOWNLOAD_DIR=/downloads

EXPOSE 4000
ENTRYPOINT ["/app/entrypoint.sh"]
