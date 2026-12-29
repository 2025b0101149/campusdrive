const path = require('path');

/**
 * Bonus #4: Optional AI-powered PDF/document tagging and short summaries.
 * Uses free Hugging Face Inference API when HUGGINGFACE_API_KEY is configured,
 * and falls back cleanly to a zero-cost deterministic content/filename analyzer.
 */
const ACADEMIC_KEYWORDS = [
  'syllabus',
  'assignment',
  'lab',
  'notes',
  'project',
  'hackathon',
  'abes',
  'cloud',
  'report',
  'resume',
  'certificate',
  'minutes',
  'agenda',
  'budget',
  'proposal',
  'invoice',
  'notice',
  'schedule',
  'exam',
  'presentation',
  'manual',
  'architecture',
  'database',
  'security',
];

function extractReadableTextFromPdf(buffer) {
  try {
    const raw = buffer.toString('latin1', 0, Math.min(buffer.length, 250000));
    const matches = raw.match(/\(([^()]{3,120})\)/g) || [];
    const cleaned = matches
      .map((m) => m.slice(1, -1).replace(/[^\x20-\x7E]/g, ' ').trim())
      .filter((s) => s.length >= 4 && /[a-zA-Z]{2,}/.test(s));
    return cleaned.slice(0, 60).join(' ').slice(0, 1200);
  } catch {
    return '';
  }
}

function generateHeuristicMetadata(filename, fileType, buffer) {
  const baseName = path.basename(filename, path.extname(filename));
  const tokens = baseName
    .split(/[^a-zA-Z0-9]+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2);

  const tags = new Set([fileType]);
  const extractedText = fileType === 'PDF' ? extractReadableTextFromPdf(buffer) : '';
  const combined = `${baseName} ${extractedText}`.toLowerCase();

  for (const kw of ACADEMIC_KEYWORDS) {
    if (combined.includes(kw)) {
      tags.add(kw.charAt(0).toUpperCase() + kw.slice(1));
    }
  }

  for (const token of tokens) {
    if (tags.size >= 5) break;
    if (token.length >= 3 && token.length <= 18) {
      tags.add(token.charAt(0).toUpperCase() + token.slice(1).toLowerCase());
    }
  }

  let summary;
  if (extractedText && extractedText.length > 40) {
    summary = `Extracted preview: "${extractedText.slice(0, 180).trim()}${
      extractedText.length > 180 ? '...' : ''
    }"`;
  } else {
    const sizeKb = Math.max(1, Math.round(buffer.length / 1024));
    summary = `${fileType} workspace document (${sizeKb} KB) tagged for ${Array.from(tags)
      .slice(0, 3)
      .join(', ')}.`;
  }

  return {
    tags: Array.from(tags).slice(0, 5),
    summary,
  };
}

async function analyzeDocument({ filename, fileType, buffer }) {
  const fallback = generateHeuristicMetadata(filename, fileType, buffer);

  const apiKey = process.env.HUGGINGFACE_API_KEY;
  if (!apiKey || fileType !== 'PDF') {
    return fallback;
  }

  const text = extractReadableTextFromPdf(buffer);
  if (!text || text.length < 60) {
    return fallback;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);

    const response = await fetch(
      'https://api-inference.huggingface.co/models/facebook/bart-large-cnn',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: text.slice(0, 1000),
          parameters: { max_length: 60, min_length: 15 },
        }),
        signal: controller.signal,
      }
    );

    clearTimeout(timer);

    if (response.ok) {
      const data = await response.json();
      if (Array.isArray(data) && data[0]?.summary_text) {
        return {
          tags: fallback.tags,
          summary: data[0].summary_text.trim(),
        };
      }
    }
  } catch {
    // Gracefully fall back without blocking upload
  }

  return fallback;
}

module.exports = {
  analyzeDocument,
  generateHeuristicMetadata,
};
