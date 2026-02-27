import { franc } from 'franc';

const LANG_MAP = {
  eng: 'english', fra: 'french', deu: 'german', spa: 'spanish',
  por: 'portuguese', hin: 'hindi', tam: 'tamil', zho: 'chinese',
  jpn: 'japanese', kor: 'korean', und: 'general',
};

const TAG_RULES = [
  { tags: ['auth', 'jwt'],          patterns: [/\bjwt\b/i, /\btoken\b/i, /\brefresh.token\b/i] },
  { tags: ['auth', 'session'],      patterns: [/\bsession\b/i, /\bcookie\b/i] },
  { tags: ['auth', 'oauth'],        patterns: [/\boauth\b/i] },
  { tags: ['database', 'sql'],      patterns: [/\bsql\b/i, /\bpostgres\b/i, /\bsupabase\b/i] },
  { tags: ['database', 'rls'],      patterns: [/\brls\b/i, /\brow.level.security\b/i] },
  { tags: ['database', 'vector'],   patterns: [/\bpgvector\b/i, /\bembedding\b/i] },
  { tags: ['api', 'rest'],          patterns: [/\brest.?api\b/i, /\bendpoint\b/i] },
  { tags: ['api', 'rate-limit'],    patterns: [/\brate.limit\b/i, /\bthrottle\b/i] },
  { tags: ['api', 'graphql'],       patterns: [/\bgraphql\b/i] },
  { tags: ['infra', 'docker'],      patterns: [/\bdocker\b/i, /\bcontainer\b/i] },
  { tags: ['infra', 'ci-cd'],       patterns: [/\bci.?cd\b/i, /\bgithub.actions\b/i] },
  { tags: ['arch', 'multi-tenant'], patterns: [/\bmulti.?tenant\b/i, /\borg.?id\b/i] },
  { tags: ['arch', 'caching'],      patterns: [/\bcache\b/i, /\bredis\b/i] },
  { tags: ['frontend', 'react'],    patterns: [/\breact\b/i, /\bcomponent\b/i] },
  { tags: ['onboarding'],           patterns: [/\bonboarding\b/i, /\bnew.hire\b/i] },
  { tags: ['policy'],               patterns: [/\bpolicy\b/i, /\bguideline\b/i] },
  { tags: ['security'],             patterns: [/\bsecurity\b/i, /\bvulnerabilit/i] },
];

export function detectLanguage(text) {
  if (!text || text.length < 20) return 'general';
  return LANG_MAP[franc(text, { minLength: 20 })] || 'general';
}

export function extractTags(content, extraContext = '') {
  const combined = `${content} ${extraContext}`.toLowerCase();
  const matched = new Set();
  for (const rule of TAG_RULES) {
    if (rule.patterns.some(p => p.test(combined))) {
      rule.tags.forEach(t => matched.add(t));
    }
  }
  return Array.from(matched);
}

export function buildMetadata({ content, filename = '', sectionName = '' }) {
  return {
    language: detectLanguage(content),
    tags: extractTags(content, `${filename} ${sectionName}`),
    section_name: sectionName || null,
  };
}
