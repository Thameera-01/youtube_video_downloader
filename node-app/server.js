const express = require('express');
const cors = require('cors');
const redis = require('redis');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const DOWNLOAD_DIR = process.env.DOWNLOAD_DIR || '/downloads';
const REDIS_URL = process.env.REDIS_URL || 'redis://127.0.0.1:6379';

fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

app.use(cors());
app.use(express.static(__dirname));
app.use('/view-file', express.static(DOWNLOAD_DIR));

const redisClient = redis.createClient({ url: REDIS_URL });
redisClient.on('error', (err) => console.error('Redis Error:', err.message));
redisClient.connect()
    .then(() => console.log('Node.js: Redis connected'))
    .catch((err) => console.error('Initial Redis connection failed:', err.message));

function isValidHttpUrl(value) {
    try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

app.get('/health', (req, res) => {
    res.json({ status: 'ok', redisReady: redisClient.isReady });
});

app.get('/list-files', (req, res) => {
    fs.readdir(DOWNLOAD_DIR, (err, files) => {
        if (err) {
            console.error('Error reading downloads directory:', err.message);
            return res.status(500).json({ error: 'Unable to scan downloads directory' });
        }
        const mediaFiles = files.filter((file) => file.endsWith('.mp4') || file.endsWith('.m4a'));
        res.json(mediaFiles);
    });
});

app.get('/start', (req, res) => {
    const videoURL = (req.query.url || '').trim();
    const requestedQuality = (req.query.quality || '1080p').trim();

    if (!isValidHttpUrl(videoURL)) {
        return res.status(400).send('Invalid YouTube URL');
    }

    const downloadEndpoint = `/download?url=${encodeURIComponent(videoURL)}&quality=${encodeURIComponent(requestedQuality)}`;

    const loadingHTML = `
    <!DOCTYPE html>
    <html lang="si">
    <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Processing Video...</title>
        <style>
            body {
                margin: 0; height: 100vh;
                display: flex; flex-direction: column; justify-content: center; align-items: center;
                background: linear-gradient(135deg, #0f2027, #203a43, #2c5364);
                color: white; font-family: 'Segoe UI', Tahoma, sans-serif; text-align: center;
                padding: 20px; box-sizing: border-box;
            }
            .spinner {
                width: 60px; height: 60px;
                border: 6px solid rgba(255, 255, 255, 0.1);
                border-top-color: #ff4757;
                border-radius: 50%;
                animation: spin 1s linear infinite;
                margin-bottom: 25px;
            }
            @keyframes spin { to { transform: rotate(360deg); } }
            h2 { margin: 0; font-size: 26px; letter-spacing: 1px; }
            p { color: #dcdde1; font-size: 15px; margin-top: 15px; line-height: 1.6; max-width: 480px; }
            .highlight { color: #ff4757; font-weight: bold; }
            a.back-btn {
                display: inline-block; margin-top: 24px; padding: 12px 24px;
                background: #ff4757; color: white; text-decoration: none;
                border-radius: 8px; font-weight: bold;
            }
        </style>
    </head>
    <body>
        <div id="loader" class="spinner"></div>
        <h2 id="title">Processing your video...</h2>
        <p id="msg">Adding your download to the worker queue.<br>
        <span class="highlight">Please wait...</span></p>
        <a href="/" class="back-btn">Back to Downloads</a>

        <script>
            const endpoint = ${JSON.stringify(downloadEndpoint)};

            fetch(endpoint)
                .then(async (response) => {
                    const text = await response.text();
                    document.getElementById('loader').style.display = 'none';
                    if (!response.ok) {
                        document.getElementById('title').innerText = 'Download Failed';
                        document.getElementById('msg').innerText = text || 'Could not queue the download.';
                        return;
                    }
                    document.getElementById('title').innerText = 'Download Queued!';
                    document.getElementById('msg').innerText = 'Your video is downloading in the background. Return to the main page and click "Refresh List" in a few moments.';
                })
                .catch(() => {
                    document.getElementById('loader').style.display = 'none';
                    document.getElementById('title').innerText = 'Network Error';
                    document.getElementById('msg').innerText = 'Unable to reach the server.';
                });
        </script>
    </body>
    </html>
    `;

    res.send(loadingHTML);
});

app.get('/download', async (req, res) => {
    const videoURL = (req.query.url || '').trim();
    const requestedQuality = (req.query.quality || '1080p').trim();

    if (!isValidHttpUrl(videoURL)) {
        return res.status(400).send('Invalid YouTube URL');
    }

    if (!redisClient.isReady) {
        return res.status(503).send('Queue service is unavailable. Please try again shortly.');
    }

    try {
        const jobData = JSON.stringify({
            url: videoURL,
            quality: requestedQuality
        });

        await redisClient.lPush('video_queue', jobData);
        console.log(`Queued job: ${videoURL} (${requestedQuality})`);
        res.send('Success');
    } catch (error) {
        console.error('Queue Error:', error.message);
        res.status(500).send('Error connecting to Queue');
    }
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Node.js Server is running on port ${PORT}`);
});
