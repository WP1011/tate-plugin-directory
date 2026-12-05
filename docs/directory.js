const searchControls = document.querySelector('#search-controls');
const form = document.querySelector('#search-form');
const search = document.querySelector('#plugin-search');
const filters = [...document.querySelectorAll('[data-filter]')];
const typeFilters = [...document.querySelectorAll('[data-type]')];
const groups = [...document.querySelectorAll('.plugin-group')];
const resultCount = document.querySelector('#result-count');
const empty = document.querySelector('#empty');
const detail = document.querySelector('#plugin-detail');
const installGuide = document.querySelector('#install-guide');
const showInstall = document.querySelector('#show-install');
const copyStatus = document.querySelector('#copy-status');
const status = document.querySelector('#signature-status');
let currentFilter = 'all';
let currentType = 'all';
let activePlugin;
let signedEntries = new Map();

const cards = groups.flatMap(group => [...group.querySelectorAll('[data-plugin]')].map(element => ({
  element,
  group,
  link: element.querySelector('.plugin-link'),
  id: element.dataset.plugin,
  download: element.dataset.download,
  name: element.querySelector('h3').textContent.trim(),
  description: element.querySelector('p').textContent.trim(),
  category: group.querySelector('h2').textContent.trim(),
  example: element.dataset.example,
  tool: element.dataset.tool ?? '',
  endpoint: element.dataset.endpoint ?? '',
})));
const byId = new Map(cards.map(card => [card.id, card]));
const normalize = value => value.normalize('NFKC').toLocaleLowerCase().trim();

function filterDirectory() {
  const terms = normalize(search.value).split(/\s+/).filter(Boolean);
  let visible = 0;
  let visibleGroups = 0;
  for (const group of groups) {
    const inCategory = currentFilter === 'all' || currentFilter === group.dataset.category;
    let count = 0;
    for (const card of cards.filter(candidate => candidate.group === group)) {
      const searchable = normalize([card.name, card.category, card.description, card.id, card.tool].join(' '));
      const isType = currentType === 'all' || (card.tool ? currentType === 'mcp' : currentType === 'skill');
      const matches = inCategory && isType && terms.every(term => searchable.includes(term));
      card.element.hidden = !matches;
      if (matches) count += 1;
    }
    group.hidden = count === 0;
    if (count) visibleGroups += 1;
    visible += count;
  }
  resultCount.textContent = `${visible} 个插件 · ${visibleGroups} 个分类`;
  empty.hidden = visible > 0;
}

function selectFilter(filter) {
  currentFilter = filter;
  for (const button of filters) button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
  filterDirectory();
}

function selectType(type) {
  currentType = type;
  for (const button of typeFilters) button.setAttribute('aria-pressed', String(button.dataset.type === type));
  filterDirectory();
}

const setText = (selector, text) => { document.querySelector(selector).textContent = text; };

function renderRelease() {
  const release = signedEntries.get(activePlugin.id);
  const download = document.querySelector('#detail-download');
  download.href = release?.packageUrl ?? activePlugin.download;
  setText('#detail-version', release?.version ?? activePlugin.element.dataset.version);
}

function showDetail(card) {
  activePlugin = card;
  setText('#detail-title', card.name);
  setText('#detail-category', card.category);
  setText('#detail-description', card.description);
  setText('#example-text', card.example);
  setText('#install-plugin-name', card.name);
  setText('#detail-content', card.tool ? '1 项 Skill · 1 项 MCP 工具' : '1 项 Skill');
  setText('#detail-account', card.endpoint ? '公开服务 · 无需账号 · 需要工具许可' : '包内无外部账号连接');
  setText('#detail-tool', card.tool);
  setText('#detail-endpoint-url', card.endpoint);
  setText('#detail-mcp-help', card.endpoint
    ? '你允许的查询参数会发送到下方服务，调用前由 Tate 核对工具许可。'
    : '读取插件包内的核对清单，无需外部服务地址。');
  document.querySelector('#mcp-detail').hidden = !card.tool;
  document.querySelector('#detail-endpoint').hidden = !card.endpoint;
  document.querySelector('#install-mcp').hidden = !card.endpoint;
  renderRelease();
  copyStatus.textContent = '';
  installGuide.hidden = true;
  showInstall.setAttribute('aria-expanded', 'false');
  if (!detail.open) detail.showModal();
}

function syncDetail() {
  const id = new URL(location.href).searchParams.get('plugin');
  const card = byId.get(id);
  if (card) showDetail(card);
  else if (detail.open) detail.close();
}

searchControls.hidden = false;
document.querySelector('#type-filters').hidden = false;
form.addEventListener('submit', event => event.preventDefault());
search.addEventListener('input', filterDirectory);
for (const button of filters) {
  button.addEventListener('click', () => selectFilter(button.dataset.filter));
}
for (const button of typeFilters) {
  button.addEventListener('click', () => selectType(button.dataset.type));
}
document.querySelector('#clear-filters').addEventListener('click', () => {
  search.value = '';
  selectFilter('all');
  selectType('all');
  search.focus();
});
document.addEventListener('keydown', event => {
  if (event.key !== '/' || event.altKey || event.ctrlKey || event.metaKey || detail.open
      || event.target instanceof Element && event.target.closest('input, textarea, [contenteditable="true"]')) return;
  event.preventDefault();
  search.focus();
});
for (const card of cards) {
  card.link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState(null, '', card.link.href);
    showDetail(card);
  });
}
window.addEventListener('popstate', syncDetail);
detail.addEventListener('close', () => {
  const url = new URL(location.href);
  if (url.searchParams.has('plugin')) {
    url.searchParams.delete('plugin');
    history.replaceState(null, '', url);
  }
  if (activePlugin && !activePlugin.element.hidden && !activePlugin.group.hidden) activePlugin.link.focus();
  else search.focus();
  activePlugin = undefined;
});
showInstall.addEventListener('click', () => {
  const expand = installGuide.hidden;
  installGuide.hidden = !expand;
  showInstall.setAttribute('aria-expanded', String(expand));
  if (expand) installGuide.scrollIntoView({ block: 'nearest' });
});
detail.querySelectorAll('[data-copy]').forEach(button => {
  button.addEventListener('click', async () => {
    const kind = button.dataset.copy;
    const value = { link: location.href, example: activePlugin.example, endpoint: activePlugin.endpoint }[kind];
    const label = { link: '详情链接', example: '任务示例', endpoint: 'HTTPS 地址' }[kind];
    try {
      await navigator.clipboard.writeText(value);
      copyStatus.textContent = `已复制${label}。`;
    } catch {
      copyStatus.textContent = kind === 'link' ? '复制失败，可从浏览器地址栏复制链接。' : `复制失败，可手动选中${label}并复制。`;
    }
  });
});

const decode = value => Uint8Array.from(atob(value), character => character.charCodeAt(0));
const hex = bytes => Array.from(new Uint8Array(bytes), number => number.toString(16).padStart(2, '0')).join('');

async function readJson(url) {
  const response = await fetch(url, { redirect: 'error', cache: 'no-cache' });
  if (!response.ok) throw new Error('Directory resource unavailable');
  return response.json();
}

async function verifyCatalog() {
  try {
    const [trust, envelope] = await Promise.all([
      readJson('trust-descriptor.json'),
      readJson('catalog/tate-index.json'),
    ]);
    if (trust.schemaVersion !== 1 || envelope.schemaVersion !== 1) throw new Error('Unexpected directory version');
    const rawKey = decode(trust.publicKeyBase64);
    const fingerprint = hex(await crypto.subtle.digest('SHA-256', rawKey));
    if (fingerprint !== document.querySelector('.fingerprint code').textContent.trim()) throw new Error('Key changed');
    const key = await crypto.subtle.importKey('raw', rawKey, 'Ed25519', false, ['verify']);
    const bytes = decode(envelope.payloadBase64);
    if (!await crypto.subtle.verify('Ed25519', key, decode(envelope.signatureBase64), bytes)) {
      throw new Error('Index signature invalid');
    }
    const payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (payload.schemaVersion !== 1 || payload.catalogId !== trust.catalogId
        || !Number.isSafeInteger(payload.generation) || payload.generation < 1
        || !Number.isSafeInteger(payload.generatedAtMs) || !Number.isSafeInteger(payload.expiresAtMs)
        || payload.generatedAtMs > Date.now() + 300000 || payload.expiresAtMs <= payload.generatedAtMs
        || payload.expiresAtMs - payload.generatedAtMs > 30 * 86400000
        || payload.plugins.length !== cards.length) throw new Error('Catalog metadata invalid');
    const origin = new URL(trust.indexUrl).origin;
    const entries = new Map();
    for (const item of payload.plugins) {
      const card = byId.get(item.id);
      const url = new URL(item.packageUrl);
      if (!card || entries.has(item.id) || card.name !== item.name || card.description !== item.description
          || item.version !== card.element.dataset.version || item.kind !== 'skill'
          || item.capabilities.join(',') !== (card.endpoint ? 'agent_instructions,mcp_tools' : card.tool ? 'agent_instructions,mcp_tools,references' : 'agent_instructions')
          || url.protocol !== 'https:' || url.origin !== origin || url.username || url.password || url.search || url.hash
          || !url.pathname.endsWith(`/${item.id}-${item.version}.zip`)) throw new Error('Catalog item invalid');
      entries.set(item.id, item);
    }
    const expires = new Intl.DateTimeFormat('zh-CN', {
      timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short',
    }).format(payload.expiresAtMs);
    if (payload.expiresAtMs <= Date.now()) {
      status.textContent = `签名已过期（北京时间 ${expires}），续签后可在 Tate 安装。`;
      return;
    }
    signedEntries = entries;
    status.textContent = `索引签名有效 · 北京时间 ${expires} 到期`;
    if (activePlugin) renderRelease();
  } catch {
    status.textContent = '网页暂无法核验签名。导入时由 Tate 客户端核对。';
  }
}

syncDetail();
void verifyCatalog();
