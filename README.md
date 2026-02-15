# MinIO Search Site

A Google-style search interface for markdown files stored in MinIO S3. This project crawls an S3 bucket for `.md` files, indexes their content, and provides a fast, responsive search UI with security best practices.

## Features

- **S3 Indexing**: Automatically indexes markdown files from a MinIO/S3 bucket.
- **Responsive UI**: Modern, clean, and mobile-friendly search interface.
- **Dark Mode**: Supports light, dark, and system themes.
- **Security**: Includes protection against XSS, rate limiting, and security headers.
- **Open Source Ready**: Environment-based configuration with no hardcoded secrets.

## Prerequisites

- [Node.js](https://nodejs.org/) (v14 or higher)
- [MinIO](https://min.io/) or any S3-compatible storage with markdown files.

## Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/kaisan10/minio-search-site.git
   cd minio-search-site
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   Copy `.env.example` to `.env` and fill in your details.
   ```bash
   cp .env.example .env
   ```

4. **Run the server**:
   - Development mode:
     ```bash
     npm run dev
     ```
   - Production mode:
     ```bash
     npm start
     ```

## Configuration (.env)

| Variable | Description |
| --- | --- |
| `MINIO_ENDPOINT` | The URL of your MinIO/S3 server. |
| `MINIO_ACCESS_KEY` | Your S3 Access Key. |
| `MINIO_SECRET_KEY` | Your S3 Secret Key. |
| `BUCKET_NAME` | The bucket containing markdown files. |
| `EXCLUSION_LIST` | Comma-separated URL fragments to hide from search. |
| `OFFICIAL_SITES` | JSON array for boosting specific sites in results. |
| `PORT` | The port the server listens on (default: 3000). |

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
# minio-search-site
