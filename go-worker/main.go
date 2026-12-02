package main

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"github.com/go-redis/redis/v8"
)

var ctx = context.Background()

type JobData struct {
	URL     string `json:"url"`
	Quality string `json:"quality"`
}

func newRedisClient() (*redis.Client, error) {
	redisURL := os.Getenv("REDIS_URL")
	if redisURL == "" {
		redisURL = "redis://127.0.0.1:6379"
	} else if !strings.Contains(redisURL, "://") {
		redisURL = "redis://" + redisURL
	}

	opts, err := redis.ParseURL(redisURL)
	if err != nil {
		return nil, err
	}
	return redis.NewClient(opts), nil
}

func buildYtDlpArgs(job JobData, outputTemplate string) []string {
	baseArgs := []string{"--no-playlist", "--restrict-filenames"}

	if job.Quality == "audio" {
		return append(baseArgs,
			"-f", "bestaudio[ext=m4a]/bestaudio",
			"-x", "--audio-format", "m4a",
			"-o", outputTemplate,
			job.URL,
		)
	}

	height := "1080"
	switch job.Quality {
	case "720p":
		height = "720"
	case "480p":
		height = "480"
	}

	formatCode := fmt.Sprintf(
		"bestvideo[height<=%s][ext=mp4]+bestaudio[ext=m4a]/best[height<=%s][ext=mp4]/best",
		height, height,
	)

	return append(baseArgs,
		"-f", formatCode,
		"--merge-output-format", "mp4",
		"-o", outputTemplate,
		job.URL,
	)
}

func main() {
	downloadDir := os.Getenv("DOWNLOAD_DIR")
	if downloadDir == "" {
		downloadDir = "/downloads"
	}
	if err := os.MkdirAll(downloadDir, 0755); err != nil {
		fmt.Printf("Failed to create download directory %s: %v\n", downloadDir, err)
		os.Exit(1)
	}

	rdb, err := newRedisClient()
	if err != nil {
		fmt.Printf("Invalid REDIS_URL: %v\n", err)
		os.Exit(1)
	}

	outputTemplate := filepath.Join(downloadDir, "%(title)s.%(ext)s")
	fmt.Println("Go Worker started, waiting for jobs...")

	for {
		result, err := rdb.BRPop(ctx, 0, "video_queue").Result()
		if err != nil {
			fmt.Printf("Redis BRPop error: %v\n", err)
			time.Sleep(2 * time.Second)
			continue
		}

		var job JobData
		if err := json.Unmarshal([]byte(result[1]), &job); err != nil {
			fmt.Printf("Invalid job payload: %v\n", err)
			continue
		}
		if job.URL == "" {
			fmt.Println("Skipping job with empty URL")
			continue
		}

		fmt.Printf("Processing URL: %s | Quality: %s\n", job.URL, job.Quality)
		cmd := exec.Command("yt-dlp", buildYtDlpArgs(job, outputTemplate)...)
		cmd.Stdout = os.Stdout
		cmd.Stderr = os.Stderr

		if err := cmd.Run(); err != nil {
			fmt.Printf("Download error: %v\n", err)
		} else {
			fmt.Println("Video downloaded and saved successfully!")
		}
	}
}
