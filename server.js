require('dotenv').config();
const express = require('express');
const { S3 } = require('@aws-sdk/client-s3');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');

const app = express();
const PORT = process.env.PORT || 3000;

// Security Middlewares
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Rate limiting for API endpoints
const rateLimitWindowMs = (parseInt(process.env.RATE_LIMIT_WINDOW_MINUTES) || 15) * 60 * 1000;
const rateLimitMax = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100;

const apiLimiter = rateLimit({
  windowMs: rateLimitWindowMs,
  max: rateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  message: `Too many requests from this IP, please try again after ${process.env.RATE_LIMIT_WINDOW_MINUTES || 15} minutes`
});
app.use('/api/', apiLimiter);

// MinIO S3 configuration
const s3 = new S3({
  endpoint: process.env.MINIO_ENDPOINT,
  credentials: {
    accessKeyId: process.env.MINIO_ACCESS_KEY,
    secretAccessKey: process.env.MINIO_SECRET_KEY,
  },
  region: process.env.MINIO_REGION || 'us-east-1',
  forcePathStyle: true,
});

const BUCKET_NAME = process.env.BUCKET_NAME;

// Exclusion list (URLs containing these will be excluded from search results)
const EXCLUSION_LIST = (process.env.EXCLUSION_LIST || '')
  .split(',')
  .map(item => item.trim())
  .filter(item => item.length > 0);

// Official sites for boosting results
let OFFICIAL_SITES = [];
try {
  OFFICIAL_SITES = JSON.parse(process.env.OFFICIAL_SITES || '[]');
} catch (e) {
  console.error('Error parsing OFFICIAL_SITES from environment:', e.message);
}

// Search index cache
let searchIndex = new Map();
let lastIndexUpdate = 0;
const INDEX_REFRESH_INTERVAL = (parseInt(process.env.INDEX_REFRESH_INTERVAL_MINUTES) || 5) * 60 * 1000;

// Extract content from markdown (removes front matter)
function extractContentFromMarkdown(text) {
  let content = text;
  if (content.startsWith('---')) {
    const endIndex = content.indexOf('---', 3);
    if (endIndex !== -1) {
      content = content.substring(endIndex + 3).trim();
    }
  }
  return content;
}

// Extract title from front matter
function extractTitleFromFrontMatter(text) {
  if (!text.startsWith('---')) return null;
  const endIndex = text.indexOf('---', 3);
  if (endIndex === -1) return null;
  const frontMatter = text.substring(3, endIndex);
  const titleMatch = frontMatter.match(/^title:\s*['"]?([^'""]*)['"]?\s*$/m);
  return titleMatch ? titleMatch[1].trim() : null;
}

// Normalize filename to URL
function normalizeUrl(filename) {
  let url = filename.replace(/\.md$/, '').replace(/_/g, '/');
  if (url.startsWith('pages/')) {
    url = url.substring(6);
  }
  return url;
}

// Convert filename to full HTTPS URL
function filenameToUrl(filename) {
  let normalized = normalizeUrl(filename);
  const safeDecode = (str) => {
    try {
      return decodeURIComponent(str);
    } catch (e) {
      const match = str.match(/%[0-9a-fA-F]{0,2}$/);
      if (match && match.index > 0) {
        return safeDecode(str.substring(0, match.index));
      }
      return str;
    }
  };
  normalized = safeDecode(normalized);
  normalized = normalized.replace(/\/index\.html$/, '');
  if (normalized.endsWith('/') && normalized.split('/').length > 2) {
    normalized = normalized.slice(0, -1);
  }
  return normalized.startsWith('http') ? normalized : `https://${normalized}`;
}

// Extract title from content with several fallbacks
function extractTitle(text, url) {
  let title = extractTitleFromFrontMatter(text);
  if (title) return title;

  const titleTag = text.match(/<title>([^<]+)<\/title>/i);
  if (titleTag) return titleTag[1].trim();

  const hTag = text.match(/<h[1-6][^>]*>([^<]+)<\/h[1-6]>/i);
  if (hTag) return hTag[1].trim();

  const mdH1 = text.match(/^#\s+(.+)$/m);
  if (mdH1) return mdH1[1].trim();

  const firstLine = text.split('\n').find(line => line.trim().length > 0);
  return firstLine ? firstLine.trim() : url;
}

// Helper: Convert stream to string
async function streamToString(stream) {
  return await new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', chunk => chunks.push(chunk));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
  });
}

// Build the search index by fetching files from S3
async function buildSearchIndex() {
  try {
    console.log('Building search index...');
    if (!BUCKET_NAME) {
      console.warn('BUCKET_NAME is not defined. Skipping index build.');
      return;
    }
    const params = { Bucket: BUCKET_NAME };
    const objects = await s3.listObjectsV2(params);
    const newIndex = new Map();

    for (const obj of objects.Contents || []) {
      if (obj.Key.endsWith('.md')) {
        try {
          const content = await s3.getObject({ Bucket: BUCKET_NAME, Key: obj.Key });
          const text = await streamToString(content.Body);
          const cleanContent = extractContentFromMarkdown(text);
          const url = filenameToUrl(obj.Key);
          let title = extractTitle(text, url);

          const lines = cleanContent.split('\n').filter(line => line.trim() && !line.startsWith('#'));
          let description = lines[0] ? lines[0] : '';
          description = description.replace(/[>#*`\-_\[\]\(\)\{\}"'~]/g, '').substring(0, 200) + (description.length > 200 ? '...' : '');

          newIndex.set(obj.Key, {
            url,
            title,
            description,
            content: cleanContent.toLowerCase(),
            fullContent: cleanContent,
            lastModified: obj.LastModified
          });
        } catch (error) {
          console.error(`Error processing ${obj.Key}:`, error);
        }
      }
    }

    searchIndex = newIndex;
    lastIndexUpdate = Date.now();
    console.log(`Search index updated: ${searchIndex.size} documents indexed`);
  } catch (error) {
    console.error('Search index build error:', error);
  }
}

function escapeRegExp(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function countOccurrences(text, searchTerm) {
  if (!text || !searchTerm) return 0;
  try {
    const escapedTerm = escapeRegExp(searchTerm);
    const matches = text.match(new RegExp(escapedTerm, 'gi'));
    return matches ? matches.length : 0;
  } catch (error) {
    let count = 0;
    let index = 0;
    const lowerText = text.toLowerCase();
    const lowerTerm = searchTerm.toLowerCase();
    while ((index = lowerText.indexOf(lowerTerm, index)) !== -1) {
      count++;
      index += lowerTerm.length;
    }
    return count;
  }
}

// Search algorithm
function performSearch(query, limit = 50) {
  const searchTerms = query.toLowerCase().split(/\s+/).filter(term => term.length > 0);
  const results = [];

  for (const [key, doc] of searchIndex.entries()) {
    let score = 0;
    for (const term of searchTerms) {
      if (doc.title.toLowerCase().includes(term)) score += 10;
      if (doc.url.toLowerCase().includes(term)) score += 5;
      const matches = countOccurrences(doc.content, term);
      score += matches * 1;
    }

    const isExcluded = EXCLUSION_LIST.some(ex => doc.url.includes(ex));
    if (isExcluded) continue;

    let boostScore = 0;
    for (const rule of OFFICIAL_SITES) {
      if (doc.url.includes(rule.url)) {
        const hasKeyword = rule.keywords.length === 0 || rule.keywords.some(k => query.toLowerCase().includes(k.toLowerCase()));
        if (hasKeyword) {
          boostScore = 1000;
          break;
        }
      }
    }
    if (boostScore > 0) score += boostScore;

    if (score > 0) {
      results.push({
        url: doc.url,
        title: doc.title,
        description: doc.description,
        score,
        lastModified: doc.lastModified,
        fullContent: doc.fullContent
      });
    }
  }

  const baseUrlMap = new Map();
  for (const result of results) {
    const baseUrl = result.url.split('#')[0];
    const existing = baseUrlMap.get(baseUrl);
    if (!existing || existing.score < result.score) {
      baseUrlMap.set(baseUrl, { ...result, url: baseUrl });
    }
  }

  const uniqueResults = Array.from(baseUrlMap.values());
  uniqueResults.sort((a, b) => b.score - a.score);
  return uniqueResults.slice(0, limit);
}

// API Endpoints
app.get('/api/search', async (req, res) => {
  const { q, limit = 10 } = req.query;
  if (!q) return res.json({ results: [], total: 0, query: '' });

  if (Date.now() - lastIndexUpdate > INDEX_REFRESH_INTERVAL) {
    await buildSearchIndex();
  }

  const results = performSearch(q, parseInt(limit));
  res.json({
    results,
    total: results.length,
    query: q,
    indexSize: searchIndex.size
  });
});

app.get('/api/stats', (req, res) => {
  res.json({
    totalDocuments: searchIndex.size,
    lastIndexUpdate: new Date(lastIndexUpdate).toISOString(),
    uptime: process.uptime()
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Start server
app.listen(PORT, async () => {
  console.log(`Server running at http://localhost:${PORT}`);
  await buildSearchIndex();
});

module.exports = app;