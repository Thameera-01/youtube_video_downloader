FROM golang:1.26-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
RUN CGO_ENABLED=0 go build -o worker .

FROM alpine:3.21
RUN apk add --no-cache python3 py3-pip ffmpeg ca-certificates \
    && pip3 install --no-cache-dir --break-system-packages yt-dlp
WORKDIR /app
COPY --from=builder /app/worker .
CMD ["./worker"]
