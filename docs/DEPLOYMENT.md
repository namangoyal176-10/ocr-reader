# Deployment Guide

## 1. Frontend (Static / CDN)
Build the production bundle:
```bash
cd frontend
npm run build
```
Deploy `frontend/dist/` to any static host (Vercel, Netlify, Cloudflare Pages, Nginx, or S3+CloudFront). Set `VITE_DEFAULT_BACKEND_URL` if using a remote backend.

## 2. Backend (Docker)
Build and run the FastAPI + PaddleOCR service:
```bash
docker compose up --build -d
```
Configure environment variables (see `.env.example`):
- `LUMINA_CORS_ORIGINS`: JSON array of allowed frontend origins
- `LUMINA_MAX_FILE_SIZE_MB`: Max upload size in MB (default `50`)
- `LUMINA_MAX_PDF_PAGES`: Max PDF pages per job (default `100`)

## Security Checklist
- Terminate TLS (HTTPS) at your reverse proxy (Nginx/Caddy/Cloudflare) before exposing the backend publicly.
- Restrict `LUMINA_CORS_ORIGINS` to your production frontend domain.
- Keep `LUMINA_MAX_FILE_SIZE_MB` and `LUMINA_MAX_IMAGE_PIXELS` bounded to prevent decompression bombs.
