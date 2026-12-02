# DownTube YouTube Downloader

A YouTube Video and Audio downloader built with Node.js (Express), Redis, a Go background worker, `yt-dlp`, and FFmpeg.

## Features
- Download 1080p, 720p, and 480p MP4 videos.
- Extract M4A audio.
- Background job queue using Redis + Go worker.
- Ready for local Docker Compose and Fly.io deployment.

## Run Locally with Docker Compose
```bash
docker compose up --build
```
Open `http://localhost:4000`.

## Deploy to Fly.io
1. Install `flyctl` and sign in:
   ```bash
   fly auth login
   ```
2. Launch and deploy from this directory:
   ```bash
   fly launch --no-deploy
   fly deploy
   ```
3. (Optional) Attach a persistent volume for `/downloads`:
   ```bash
   fly volumes create downloads_data --region sin --size 3
   ```
   Then uncomment the `[[mounts]]` section in `fly.toml` and run `fly deploy`.
