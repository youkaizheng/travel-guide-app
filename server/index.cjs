const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const jsonServer = require('json-server');

const server = jsonServer.create();
const databaseFile = process.env.DB_FILE
  ? path.resolve(process.env.DB_FILE)
  : path.join(__dirname, 'db.json');
const seedDatabaseFile = path.join(__dirname, 'db.seed.json');
const distDirectory = path.resolve(__dirname, '..', 'dist');

if (!fs.existsSync(databaseFile)) {
  fs.mkdirSync(path.dirname(databaseFile), { recursive: true });
  fs.copyFileSync(seedDatabaseFile, databaseFile);
}

const publicSourceCatalog = [
  {
    id: 'openstreetmap',
    name: 'OpenStreetMap',
    license: 'ODbL 1.0',
    url: 'https://www.openstreetmap.org/copyright',
    usage: '地点名称、分类、坐标、地址与开放时间',
  },
  {
    id: 'wikidata',
    name: 'Wikidata',
    license: 'CC0 1.0',
    url: 'https://www.wikidata.org/wiki/Wikidata:Licensing',
    usage: '地点实体关联与结构化说明',
  },
  {
    id: 'wikimedia-commons',
    name: 'Wikimedia Commons',
    license: '按文件页面标注',
    url: 'https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia',
    usage: '可追溯的地点实景图片',
  },
  {
    id: 'editorial',
    name: '站内编辑数据',
    license: '站内维护',
    url: '',
    usage: '人工整理的基础介绍与行程估算',
  },
  {
    id: 'community',
    name: '游客贡献',
    license: '用户授权展示',
    url: '',
    usage: '游客上传的图片和评价',
  },
];

const migratePublicDatabase = () => {
  const database = JSON.parse(fs.readFileSync(databaseFile, 'utf8').replace(/^\uFEFF/, ''));
  const now = new Date().toISOString();
  const publicCollections = ['spots', 'hotels', 'restaurants'];
  const renamedPoiIds = new Map();
  const renamedCityIds = new Map();
  let changed = false;

  const cityRecords = Array.isArray(database.cities) ? database.cities : [];
  const cityUsageCount = (cityId) => publicCollections.reduce((total, collectionName) =>
    total + (database[collectionName] || []).filter((record) => record.cityId === cityId).length, 0
  );
  const cityNameGroups = new Map();
  for (const city of cityRecords) {
    const normalizedName = String(city.name || '').normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('zh-CN');
    if (!cityNameGroups.has(normalizedName)) cityNameGroups.set(normalizedName, []);
    cityNameGroups.get(normalizedName).push(city);
  }
  const removedCityIds = new Set();
  for (const duplicates of cityNameGroups.values()) {
    if (duplicates.length < 2) continue;
    const canonical = [...duplicates].sort((left, right) => cityUsageCount(right.id) - cityUsageCount(left.id))[0];
    canonical.aliases = [...new Set([...(canonical.aliases || []), ...duplicates.filter((city) => city.id !== canonical.id).map((city) => city.id)])];
    for (const duplicate of duplicates) {
      if (duplicate.id === canonical.id) continue;
      renamedCityIds.set(duplicate.id, canonical.id);
      removedCityIds.add(duplicate.id);
    }
    changed = true;
  }
  if (removedCityIds.size > 0) {
    database.cities = cityRecords.filter((city) => !removedCityIds.has(city.id));
    for (const collectionName of publicCollections) {
      for (const record of database[collectionName] || []) {
        if (renamedCityIds.has(record.cityId)) record.cityId = renamedCityIds.get(record.cityId);
      }
    }
  }

  for (const collectionName of publicCollections) {
    const originalRecords = Array.isArray(database[collectionName]) ? database[collectionName] : [];
    const seenRecords = new Set();
    const records = originalRecords.filter((record) => {
      const identity = `${record.cityId}:${record.id}:${String(record.name || '').normalize('NFKC').replace(/\s+/g, '').toLocaleLowerCase('zh-CN')}`;
      if (seenRecords.has(identity)) {
        changed = true;
        return false;
      }
      seenRecords.add(identity);
      return true;
    });
    if (records.length !== originalRecords.length) database[collectionName] = records;
    const idGroups = new Map();
    for (const record of records) {
      const id = String(record.id || '');
      if (!idGroups.has(id)) idGroups.set(id, []);
      idGroups.get(id).push(record);
    }
    for (const [oldId, duplicates] of idGroups.entries()) {
      if (!oldId || duplicates.length < 2) continue;
      for (const record of duplicates) {
        const newId = `${record.cityId}-${oldId}`;
        renamedPoiIds.set(`${record.type}:${record.cityId}:${oldId}`, newId);
        if (record.id !== newId) {
          record.id = newId;
          changed = true;
        }
      }
    }
  }

  let seedDatabase = null;
  if (path.resolve(databaseFile) !== path.resolve(seedDatabaseFile) && fs.existsSync(seedDatabaseFile)) {
    seedDatabase = JSON.parse(fs.readFileSync(seedDatabaseFile, 'utf8').replace(/^\uFEFF/, ''));
    const mergeCollection = (collectionName) => {
      const targetRecords = Array.isArray(database[collectionName]) ? database[collectionName] : [];
      const seedRecords = Array.isArray(seedDatabase[collectionName]) ? seedDatabase[collectionName] : [];
      const targetById = new Map(targetRecords.map((record) => [String(record.id), record]));
      for (const seedRecord of seedRecords) {
        const existing = targetById.get(String(seedRecord.id));
        if (existing) {
          if (JSON.stringify(existing) !== JSON.stringify(seedRecord)) {
            Object.assign(existing, seedRecord);
            changed = true;
          }
        } else {
          const imported = structuredClone(seedRecord);
          targetRecords.push(imported);
          targetById.set(String(imported.id), imported);
          changed = true;
        }
      }
      database[collectionName] = targetRecords;
    };
    mergeCollection('cities');
    for (const collectionName of publicCollections) mergeCollection(collectionName);
    for (const collectionName of ['travelGuides', 'guideKnowledge', 'guideSources']) mergeCollection(collectionName);
  }

  const migrateEmbeddedPoiReferences = (value) => {
    if (!value || typeof value !== 'object') return;
    if (!Array.isArray(value) && value.cityId && renamedCityIds.has(value.cityId)) {
      value.cityId = renamedCityIds.get(value.cityId);
      changed = true;
    }
    if (!Array.isArray(value) && value.id && value.province && value.pinyin && renamedCityIds.has(value.id)) {
      value.id = renamedCityIds.get(value.id);
      changed = true;
    }
    if (!Array.isArray(value) && value.id && value.cityId && value.type) {
      const replacement = renamedPoiIds.get(`${value.type}:${value.cityId}:${value.id}`);
      if (replacement) {
        value.id = replacement;
        changed = true;
      }
    }
    for (const nested of Object.values(value)) migrateEmbeddedPoiReferences(nested);
  };

  migrateEmbeddedPoiReferences(database.userGuides);
  migrateEmbeddedPoiReferences(database.userFavorites);

  for (const collectionName of publicCollections) {
    for (const poi of database[collectionName] || []) {
      const sourceNames = Array.isArray(poi.dataSources) ? poi.dataSources : [];
      const sourceIds = [];
      if (poi.osmId || sourceNames.some((name) => String(name).includes('OpenStreetMap'))) sourceIds.push('openstreetmap');
      if (poi.wikidataId || sourceNames.some((name) => String(name).includes('Wikidata'))) sourceIds.push('wikidata');
      if (sourceNames.some((name) => String(name).includes('Wikimedia')) ||
          (poi.images || []).some((image) => String(image).includes('wikimedia.org'))) {
        sourceIds.push('wikimedia-commons');
      }
      if (sourceIds.length === 0) sourceIds.push('editorial');

      if (!Array.isArray(poi.sourceRefs) || poi.sourceRefs.length === 0) {
        poi.sourceRefs = [...new Set(sourceIds)].map((sourceId) => ({
          sourceId,
          externalId: sourceId === 'openstreetmap' ? poi.osmId :
            sourceId === 'wikidata' ? poi.wikidataId : undefined,
          importedAt: database.dataMetadata?.lastOpenDataEnrichment || now,
        }));
        changed = true;
      }

      if (!poi.verificationStatus) {
        poi.verificationStatus = sourceIds.includes('openstreetmap') ? 'open-data' : 'needs-review';
        changed = true;
      }
      if (!poi.priceStatus) {
        poi.priceStatus = poi.priceUnknown ? 'unknown' : poi.priceEstimated ? 'estimated' : 'reference';
        changed = true;
      }
      if (!poi.imageStatus) {
        poi.imageStatus = poi.imageVerified ? 'verified' : 'placeholder';
        changed = true;
      }

      const hasPlatformEvidence = poi.sourceRefs.some((reference) =>
        ['xiaohongshu', 'douyin', 'dianping'].includes(reference.sourceId) && reference.url
      );
      if (!hasPlatformEvidence && Array.isArray(poi.platformTags)) {
        const cleanedTags = poi.platformTags.map((tag) =>
          /小红书|抖音|大众点评/.test(String(tag)) ? '网络热度待核验' : tag
        );
        poi.platformTags = [...new Set(cleanedTags)];
        changed = true;
      }

      if (Array.isArray(poi.reviews)) {
        for (const review of poi.reviews) {
          if (!review.userId && !review.sourceUrl && review.isSynthetic !== true) {
            review.isSynthetic = true;
            changed = true;
          }
        }
      }
    }
  }

  for (const review of database.reviews || []) {
    if (!review.userId && !review.sourceUrl && review.isSynthetic !== true) {
      review.isSynthetic = true;
      changed = true;
    }
  }

  if (JSON.stringify(database.dataSources || []) !== JSON.stringify(publicSourceCatalog)) {
    database.dataSources = publicSourceCatalog;
    changed = true;
  }
  database.dataMetadata = {
    ...(database.dataMetadata || {}),
    schemaVersion: Math.max(3, Number(database.dataMetadata?.schemaVersion || 1)),
    sourcePolicy: '仅持久化开放许可、站内编辑、用户授权或商业授权的数据；地图商业 API 结果不直接入库。',
    publicSeedUpdatedAt: seedDatabase?.dataMetadata?.lastOpenDataEnrichment ||
      database.dataMetadata?.publicSeedUpdatedAt,
    lastSchemaMigration: database.dataMetadata?.schemaVersion === 2
      ? database.dataMetadata?.lastSchemaMigration
      : now,
  };

  if (changed) fs.writeFileSync(databaseFile, `${JSON.stringify(database, null, 2)}\n`, 'utf8');
};

migratePublicDatabase();

const router = jsonServer.router(databaseFile);
const configuredAdminEmails = new Set(
  String(process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean)
);
if (!Array.isArray(router.db.get('visitorPhotos').value())) {
  router.db.set('visitorPhotos', []).write();
}
if (!Array.isArray(router.db.get('placeComments').value())) {
  router.db.set('placeComments', []).write();
}
if (!Array.isArray(router.db.get('tripShares').value())) router.db.set('tripShares', []).write();
if (!Array.isArray(router.db.get('tripMembers').value())) router.db.set('tripMembers', []).write();
if (!Array.isArray(router.db.get('passwordResetTokens').value())) router.db.set('passwordResetTokens', []).write();
if (!Array.isArray(router.db.get('travelGuides').value())) router.db.set('travelGuides', []).write();
if (!Array.isArray(router.db.get('guideKnowledge').value())) router.db.set('guideKnowledge', []).write();
if (!Array.isArray(router.db.get('guideSources').value())) router.db.set('guideSources', []).write();
if (!Array.isArray(router.db.get('guideCrawlRuns').value())) router.db.set('guideCrawlRuns', []).write();
if (!router.db.get('systemSettings').value()) {
  router.db.set('systemSettings', {
    siteName: '旅行攻略',
    siteAnnouncement: '',
    registrationEnabled: true,
    maintenanceMode: false,
    autoApproveSafeComments: true,
    requirePhotoReview: true,
    maxUploadSizeMb: 5,
    defaultRecommendedDays: 3,
    defaultBudgetLevel: 'economy',
    updatedAt: new Date().toISOString(),
  }).write();
}
router.db.get('users').value().forEach((user) => {
  const changes = {};
  if (!user.role || configuredAdminEmails.has(String(user.email || '').toLowerCase())) {
    changes.role = String(user.username || '').toLowerCase() === 'admin' || configuredAdminEmails.has(String(user.email || '').toLowerCase()) ? 'admin' : 'user';
  }
  if (!user.status) changes.status = 'active';
  if (Object.keys(changes).length > 0) router.db.get('users').find({ id: user.id }).assign(changes).write();
});
const middlewares = jsonServer.defaults({
  logger: true,
  static: fs.existsSync(distDirectory) ? distDirectory : undefined,
});

const port = Number(process.env.PORT || process.env.API_PORT || 3001);
const host = process.env.API_HOST || '0.0.0.0';
const appSecret = process.env.APP_SECRET || crypto.randomBytes(32).toString('hex');
const sessionMaxAgeSeconds = 60 * 60 * 24 * 30;
const passwordResetMaxAgeMs = 30 * 60 * 1000;
const passwordResetRequests = new Map();
const eventClients = new Map();

if (process.env.NODE_ENV === 'production' && !process.env.APP_SECRET) {
  console.warn('[sync-server] APP_SECRET is missing; sessions will reset after every restart.');
}

const toUserId = (value) => {
  const userId = Number(value);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
};

const publicUser = (user) => ({
  id: user.id,
  username: user.username,
  email: user.email,
  avatar: user.avatar || '🐼',
  role: user.role || (String(user.username || '').toLowerCase() === 'admin' ? 'admin' : 'user'),
  status: user.status || 'active',
});

const hashPassword = (password, salt = crypto.randomBytes(16).toString('hex')) => ({
  passwordSalt: salt,
  passwordHash: crypto.scryptSync(password, salt, 64).toString('hex'),
});

const bootstrapAdminCredentials = () => {
  const username = String(process.env.ADMIN_BOOTSTRAP_USERNAME || '').trim();
  const password = String(process.env.ADMIN_BOOTSTRAP_PASSWORD || '');
  if (!username || password.length < 8) return;
  const users = router.db.get('users');
  const existing = users.find((user) => user.role === 'admin') ||
    users.find((user) => String(user.username || '').toLowerCase() === username.toLowerCase());
  if (!existing.value()) {
    const ids = users.value().map((user) => Number(user.id)).filter(Number.isInteger);
    users.push({
      id: ids.length ? Math.max(...ids) + 1 : 1,
      username,
      email: `${username}@admin.local`,
      avatar: '🛡️',
      role: 'admin',
      status: 'active',
      createdAt: new Date().toISOString(),
      credentialsUpdatedAt: new Date().toISOString(),
      ...hashPassword(password),
    }).write();
    console.log(`[sync-server] Bootstrapped new administrator account: ${username}`);
    return;
  }
  existing.assign({
    username,
    role: 'admin',
    status: 'active',
    ...hashPassword(password),
    credentialsUpdatedAt: new Date().toISOString(),
  }).unset('password').write();
  console.log(`[sync-server] Bootstrapped administrator account: ${username}`);
};

bootstrapAdminCredentials();

const verifyPassword = (user, password) => {
  if (user.passwordHash && user.passwordSalt) {
    const expected = Buffer.from(user.passwordHash, 'hex');
    const actual = crypto.scryptSync(password, user.passwordSalt, expected.length);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }
  return typeof user.password === 'string' && user.password === password;
};

const hashResetToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

const assessCommentRisk = (content) => {
  const text = String(content || '').normalize('NFKC');
  const reasons = [];
  let score = 0;
  const addRisk = (points, reason) => {
    score += points;
    if (!reasons.includes(reason)) reasons.push(reason);
  };

  if (/(?:https?:\/\/|www\.|[a-z0-9-]+\.(?:com|cn|net|org)\b)/i.test(text)) addRisk(45, '包含外部链接');
  if (/(?:微信|vx|v信|加我|联系我|私聊|qq|群号|手机号|电话)\s*[:：]?\s*[a-z0-9_-]{4,}/i.test(text)) addRisk(45, '疑似联系方式或引流');
  if (/(?:代购|返现|刷单|博彩|赌博|办证|贷款|裸聊|色情|约炮|毒品|枪支|发票)/i.test(text)) addRisk(60, '命中高风险词');
  if (/([!?！？。，\w\u4e00-\u9fff])\1{5,}/u.test(text)) addRisk(25, '存在重复刷屏字符');
  if (/(.{2,12})(?:\1){3,}/u.test(text)) addRisk(30, '存在重复刷屏内容');
  const symbols = [...text].filter((character) => !/[\p{L}\p{N}\s]/u.test(character)).length;
  if (text.length >= 8 && symbols / text.length > 0.45) addRisk(25, '符号占比异常');
  if (text.length < 6) addRisk(18, '内容过短，语义难以判断');
  if (!/[\p{Script=Han}A-Za-z]/u.test(text)) addRisk(25, '缺少可识别文字');

  const moderationStatus = reasons.length === 0 && score === 0 ? 'approved' : 'pending';
  return {
    moderationStatus,
    moderationMethod: moderationStatus === 'approved' ? 'automatic' : 'manual-review',
    riskScore: Math.min(100, score),
    riskLevel: score >= 60 ? 'high' : score >= 30 ? 'medium' : score > 0 ? 'uncertain' : 'low',
    moderationReasons: reasons,
    moderatedAt: moderationStatus === 'approved' ? new Date().toISOString() : null,
  };
};

const migratePendingCommentModeration = () => {
  const comments = router.db.get('placeComments').value() || [];
  let changed = false;
  comments.forEach((comment) => {
    if (comment.moderationMethod || !['pending', undefined, null].includes(comment.moderationStatus)) return;
    Object.assign(comment, assessCommentRisk(comment.content));
    changed = true;
  });
  if (changed) router.db.set('placeComments', comments).write();
};

migratePendingCommentModeration();

const canCreatePasswordReset = (key) => {
  const now = Date.now();
  const recent = (passwordResetRequests.get(key) || []).filter((time) => now - time < 15 * 60 * 1000);
  if (recent.length >= 5) return false;
  recent.push(now);
  passwordResetRequests.set(key, recent);
  return true;
};

const sendPasswordResetEmail = async (email, resetUrl) => {
  const apiKey = String(process.env.RESEND_API_KEY || '').trim();
  if (!apiKey) return false;
  const from = String(process.env.PASSWORD_RESET_FROM || '旅行攻略 <onboarding@resend.dev>').trim();
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [email],
      subject: '重置你的旅行攻略账号密码',
      html: `<p>你申请了重置旅行攻略账号密码。</p><p><a href="${resetUrl}">点击这里设置新密码</a></p><p>链接将在 30 分钟后失效，且只能使用一次。如果不是你本人操作，请忽略此邮件。</p>`,
    }),
  });
  return response.ok;
};

const encodeSession = (userId) => {
  const payload = Buffer.from(
    JSON.stringify({ userId, expiresAt: Date.now() + sessionMaxAgeSeconds * 1000 })
  ).toString('base64url');
  const signature = crypto.createHmac('sha256', appSecret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
};

const decodeSession = (token) => {
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  const expected = crypto.createHmac('sha256', appSecret).update(payload).digest('base64url');
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (
    providedBuffer.length !== expectedBuffer.length ||
    !crypto.timingSafeEqual(providedBuffer, expectedBuffer)
  ) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data.expiresAt > Date.now() ? toUserId(data.userId) : null;
  } catch {
    return null;
  }
};

const sessionUserId = (req) => {
  const cookies = String(req.headers.cookie || '')
    .split(';')
    .map((item) => item.trim().split('='))
    .reduce((result, [key, ...value]) => {
      if (key) result[key] = decodeURIComponent(value.join('='));
      return result;
    }, {});
  return decodeSession(cookies.travel_session);
};

const requireAuth = (req, res, next) => {
  const userId = sessionUserId(req);
  const user = userId ? router.db.get('users').find({ id: userId }).value() : null;
  if (!user) return res.status(401).json({ error: '登录状态已失效，请重新登录' });
  req.authUserId = userId;
  req.authUser = user;
  next();
};

const requireOwnedUser = (req, res, next) => {
  if (req.authUserId !== toUserId(req.params.userId)) {
    return res.status(403).json({ error: '无权访问其他用户的数据' });
  }
  next();
};

const requireAdmin = (req, res, next) => {
  if (req.authUser?.role !== 'admin' && String(req.authUser?.username || '').toLowerCase() !== 'admin') {
    return res.status(403).json({ error: '需要管理员权限' });
  }
  next();
};

const setSessionCookie = (res, userId) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `travel_session=${encodeURIComponent(encodeSession(userId))}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${sessionMaxAgeSeconds}${secure}`
  );
};

const clearSessionCookie = (res) => {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  res.setHeader(
    'Set-Cookie',
    `travel_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`
  );
};

const publicGuide = (record, collaboration) => ({
  guide: record.guide,
  poiStatuses: record.poiStatuses || {},
  poiReviews: record.poiReviews || {},
  tripReview: record.tripReview ?? null,
  savedAt: record.savedAt,
  pinned: Boolean(record.pinned),
  updatedAt: record.updatedAt || record.savedAt,
  ...(collaboration ? { collaboration } : {}),
});

const broadcast = (userId, type) => {
  const clients = eventClients.get(userId);
  if (!clients) return;
  const payload = `data: ${JSON.stringify({ type, userId, timestamp: new Date().toISOString() })}\n\n`;
  for (const response of clients) response.write(payload);
};

const findGuide = (userId, guideId) =>
  router.db
    .get('userGuides')
    .find((record) => record.userId === userId && record.guide?.id === guideId);

const findMembership = (userId, guideId) => router.db.get('tripMembers').find((member) => member.userId === userId && member.guideId === guideId);
const broadcastTrip = (ownerUserId, guideId, type = 'guides') => {
  broadcast(ownerUserId, type);
  const members = router.db.get('tripMembers').filter({ ownerUserId, guideId }).value() || [];
  members.forEach((member) => broadcast(member.userId, type));
};

server.use((req, _res, next) => {
  if (req.url === '/api') req.url = '/';
  else if (req.url.startsWith('/api/')) req.url = req.url.slice(4);
  next();
});

server.use(middlewares);
server.use(jsonServer.bodyParser);

server.use((req, res, next) => {
  const settings = getSystemSettings();
  if (!settings.maintenanceMode) return next();
  const allowedPath = req.path === '/health' || req.path === '/site-config' || req.path === '/auth/admin-login' || req.path === '/auth/logout' || req.path.startsWith('/admin/');
  if (allowedPath) return next();
  return res.status(503).json({ error: '网站正在维护，请稍后再试', maintenanceMode: true });
});

server.get('/site-config', (_req, res) => {
  const settings = getSystemSettings();
  res.json({
    siteName: settings.siteName || '旅行攻略',
    siteAnnouncement: settings.siteAnnouncement || '',
    registrationEnabled: settings.registrationEnabled !== false,
    maintenanceMode: settings.maintenanceMode === true,
    maxUploadSizeMb: Number(settings.maxUploadSizeMb) || 5,
    defaultRecommendedDays: Number(settings.defaultRecommendedDays) || 3,
    defaultBudgetLevel: settings.defaultBudgetLevel || 'economy',
  });
});

server.get('/health', (_req, res) => {
  res.json({
    ok: true,
    release: 'trip-workflow-v2',
    database: path.basename(databaseFile),
    time: new Date().toISOString(),
  });
});

server.get('/data-status', (_req, res) => {
  const cities = router.db.get('cities').value() || [];
  const spots = router.db.get('spots').value() || [];
  const hotels = router.db.get('hotels').value() || [];
  const restaurants = router.db.get('restaurants').value() || [];
  const travelGuides = router.db.get('travelGuides').value() || [];
  const coverage = (items) => new Set(items.map((item) => item.cityId)).size;
  const completeCityIds = new Set(cities.map((city) => city.id).filter((cityId) =>
    spots.some((item) => item.cityId === cityId) &&
    hotels.some((item) => item.cityId === cityId) &&
    restaurants.some((item) => item.cityId === cityId)
  ));
  res.json({
    schemaVersion: router.db.get('dataMetadata.schemaVersion').value() || 1,
    generatedAt: new Date().toISOString(),
    totals: { cities: cities.length, spots: spots.length, hotels: hotels.length, restaurants: restaurants.length, travelGuides: travelGuides.length },
    coverage: {
      spots: coverage(spots),
      hotels: coverage(hotels),
      restaurants: coverage(restaurants),
      completeCities: completeCityIds.size,
      guideCities: coverage(travelGuides),
    },
    metadata: router.db.get('dataMetadata').value() || {},
  });
});

const getSystemSettings = () => router.db.get('systemSettings').value() || {};

server.get('/travel-content/:cityId', (req, res) => {
  const cityId = String(req.params.cityId || '');
  const city = (router.db.get('cities').value() || []).find((item) => String(item.id) === cityId);
  if (!city) return res.status(404).json({ error: '城市不存在' });

  const guides = (router.db.get('travelGuides').value() || [])
    .filter((guide) => String(guide.cityId) === cityId);
  const knowledge = (router.db.get('guideKnowledge').value() || [])
    .find((item) => String(item.cityId) === cityId) || {};
  const allPois = [
    ...(router.db.get('spots').value() || []),
    ...(router.db.get('hotels').value() || []),
    ...(router.db.get('restaurants').value() || []),
  ].filter((poi) => String(poi.cityId) === cityId);

  const imageSources = allPois.flatMap((poi) => (poi.sourceRefs || [])
    .filter((source) => source.sourceId === 'wikimedia-commons' && source.url)
    .map((source) => ({
      poiId: poi.id,
      poiName: poi.name,
      source: {
        id: 'wikimedia-commons',
        name: 'Wikimedia Commons',
        url: source.url,
        license: source.license,
        attribution: source.attribution,
      },
    })));
  const sourceNames = {
    editorial: '站内编辑资料',
    wikivoyage: 'Wikivoyage',
    'wikimedia-commons': 'Wikimedia Commons',
    zhihu: '知乎开放平台',
    douyin: '抖音开放平台',
    xiaohongshu: '小红书授权数据',
    dianping: '大众点评授权数据',
  };

  res.json({
    cityId,
    cityName: city.name,
    recommendedDays: Math.max(1, Number(knowledge.recommendedDays) || 3),
    recommendations: {
      highlights: Array.isArray(knowledge.highlights) ? knowledge.highlights : [],
      restaurants: Array.isArray(knowledge.restaurants) ? knowledge.restaurants : [],
      stays: Array.isArray(knowledge.stays) ? knowledge.stays : [],
    },
    guides: guides.map((guide) => ({
      id: guide.id,
      title: guide.title,
      summary: guide.summary,
      tags: Array.isArray(guide.tags) ? guide.tags : [],
      placeIds: Array.isArray(guide.places) ? guide.places.map((place) => place.id).filter(Boolean) : [],
      collectedAt: guide.collectedAt,
      source: {
        id: guide.source?.id || 'editorial',
        name: guide.source?.name || sourceNames[guide.source?.id] || '站内编辑资料',
        url: guide.source?.url || '',
        license: guide.source?.license,
        attribution: guide.source?.author,
      },
    })),
    imageSources,
  });
});

server.post('/imports/preview', requireAuth, async (req, res) => {
  const input = String(req.body?.url || '').trim();
  let url;
  try { url = new URL(input); } catch { return res.status(400).json({ error: '链接格式无效' }); }
  if (!['http:', 'https:'].includes(url.protocol)) return res.status(400).json({ error: '仅支持公开的 HTTP/HTTPS 链接' });
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host === '0.0.0.0' || host === '::1' || /^127\.|^10\.|^192\.168\.|^169\.254\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)) return res.status(400).json({ error: '不能读取本地或内网地址' });
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8_000);
    const response = await fetch(url, { signal: controller.signal, redirect: 'error', headers: { 'User-Agent': 'TravelGuideImport/1.0', Accept: 'text/html,text/plain' } });
    clearTimeout(timer);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    if (Number(response.headers.get('content-length') || 0) > 1_500_000) return res.status(413).json({ error: '页面内容过大，请改为粘贴正文或上传截图' });
    const html = (await response.text()).slice(0, 1_500_000);
    const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || '导入的旅行攻略';
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, '\n').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&').replace(/&#39;/g, "'").replace(/&quot;/gi, '"').replace(/\n{3,}/g, '\n\n').trim().slice(0, 120_000);
    if (text.length < 20) return res.status(422).json({ error: '该平台未提供可公开读取的正文，请粘贴文字或上传截图' });
    res.json({ title, text, sourceUrl: url.toString(), warning: '仅提取公开页面内容，请在生成前核对识别结果。' });
  } catch {
    res.status(422).json({ error: '无法读取该公开链接，请粘贴攻略正文或上传截图' });
  }
});

server.get('/trips/:guideId/share', requireAuth, (req, res) => {
  const guideId = decodeURIComponent(req.params.guideId);
  const record = findGuide(req.authUserId, guideId).value();
  if (!record) return res.status(403).json({ error: '只有行程所有者可以查看分享设置' });
  const existing = router.db.get('tripShares')
    .find((item) => item.ownerUserId === req.authUserId && item.guideId === guideId)
    .value();
  if (!existing) return res.json({ token: null, url: null });
  res.json({ token: existing.token, url: `/share/${existing.token}` });
});

server.post('/trips/:guideId/share', requireAuth, (req, res) => {
  const guideId = decodeURIComponent(req.params.guideId);
  const record = findGuide(req.authUserId, guideId).value();
  if (!record) return res.status(404).json({ error: '行程不存在' });
  const collection = router.db.get('tripShares');
  const existing = collection.find((item) => item.ownerUserId === req.authUserId && item.guideId === guideId).value();
  if (existing) return res.json({ token: existing.token, url: `/share/${existing.token}` });
  const token = crypto.randomBytes(18).toString('base64url');
  collection.push({ id: `share-${token}`, token, guideId, ownerUserId: req.authUserId, createdAt: new Date().toISOString() }).write();
  res.status(201).json({ token, url: `/share/${token}` });
});

server.get('/trips/:guideId/members', requireAuth, (req, res) => {
  const guideId = decodeURIComponent(req.params.guideId);
  const owned = findGuide(req.authUserId, guideId).value();
  const membership = findMembership(req.authUserId, guideId).value();
  if (!owned && !membership) return res.status(403).json({ error: '无权查看协作成员' });
  const ownerUserId = owned ? req.authUserId : membership.ownerUserId;
  const members = router.db.get('tripMembers').filter({ ownerUserId, guideId }).value() || [];
  res.json(members.map((member) => ({ ...member, user: publicUser(router.db.get('users').find({ id: member.userId }).value()) })));
});

server.post('/trips/:guideId/members', requireAuth, (req, res) => {
  const guideId = decodeURIComponent(req.params.guideId);
  if (!findGuide(req.authUserId, guideId).value()) return res.status(403).json({ error: '只有行程所有者可以邀请好友' });
  const email = String(req.body?.email || '').trim().toLowerCase();
  const role = req.body?.role === 'viewer' ? 'viewer' : 'editor';
  const user = router.db.get('users').find((item) => String(item.email || '').toLowerCase() === email).value();
  if (!user) return res.status(404).json({ error: '该邮箱尚未注册，请让好友先注册账号' });
  if (user.id === req.authUserId) return res.status(400).json({ error: '不能邀请自己' });
  const collection = router.db.get('tripMembers');
  const existing = collection.find((member) => member.ownerUserId === req.authUserId && member.guideId === guideId && member.userId === user.id);
  const record = { id: `member-${req.authUserId}-${guideId}-${user.id}`, ownerUserId: req.authUserId, guideId, userId: user.id, role, updatedAt: new Date().toISOString() };
  if (existing.value()) existing.assign(record).write(); else collection.push(record).write();
  broadcast(user.id, 'guides');
  res.status(201).json({ ...record, user: publicUser(user) });
});

server.delete('/trips/:guideId/members/:memberUserId', requireAuth, (req, res) => {
  const guideId = decodeURIComponent(req.params.guideId);
  if (!findGuide(req.authUserId, guideId).value()) return res.status(403).json({ error: '只有行程所有者可以移除成员' });
  const memberUserId = toUserId(req.params.memberUserId);
  router.db.get('tripMembers').remove((member) => member.ownerUserId === req.authUserId && member.guideId === guideId && member.userId === memberUserId).write();
  if (memberUserId) broadcast(memberUserId, 'guides');
  res.status(204).end();
});

server.get('/shares/:token', (req, res) => {
  const share = router.db.get('tripShares').find({ token: req.params.token }).value();
  if (!share) return res.status(404).json({ error: '分享已关闭或不存在' });
  const record = findGuide(share.ownerUserId, share.guideId).value();
  if (!record) return res.status(404).json({ error: '行程不存在' });
  const owner = router.db.get('users').find({ id: share.ownerUserId }).value();
  res.json({ ...publicGuide(record), owner: owner ? publicUser(owner) : null, readOnly: true });
});

server.delete('/trips/:guideId/share', requireAuth, (req, res) => {
  const guideId = decodeURIComponent(req.params.guideId);
  router.db.get('tripShares').remove((item) => item.ownerUserId === req.authUserId && item.guideId === guideId).write();
  res.status(204).end();
});

server.post('/auth/forgot-password', async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const genericMessage = '如果该邮箱已注册，密码重置链接将发送到你的邮箱。';
  const requestKey = hashResetToken(`${req.ip || 'unknown'}:${email}`);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !canCreatePasswordReset(requestKey)) {
    return res.json({ message: genericMessage });
  }

  const user = router.db.get('users').find(
    (candidate) => String(candidate.email || '').toLowerCase() === email
  ).value();
  if (!user) return res.json({ message: genericMessage });

  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashResetToken(token);
  const expiresAt = Date.now() + passwordResetMaxAgeMs;
  const collection = router.db.get('passwordResetTokens');
  collection.remove((item) => item.userId === user.id || Number(item.expiresAt) <= Date.now()).write();
  collection.push({
    id: `password-reset-${crypto.randomBytes(12).toString('hex')}`,
    userId: user.id,
    tokenHash,
    expiresAt,
    createdAt: new Date().toISOString(),
  }).write();

  const configuredAppUrl = String(process.env.PUBLIC_APP_URL || '').replace(/\/$/, '');
  const developmentOrigin = process.env.NODE_ENV !== 'production'
    ? String(req.headers.origin || 'http://localhost:5173').replace(/\/$/, '')
    : '';
  const appUrl = configuredAppUrl || developmentOrigin;
  const resetUrl = appUrl ? `${appUrl}/reset-password?token=${encodeURIComponent(token)}` : '';
  if (resetUrl) {
    try {
      await sendPasswordResetEmail(email, resetUrl);
    } catch (error) {
      console.error('[password-reset] Failed to send email:', error instanceof Error ? error.message : error);
    }
  }

  res.json({
    message: genericMessage,
    ...(process.env.NODE_ENV !== 'production' && resetUrl ? { previewUrl: resetUrl } : {}),
  });
});

const adminPlaceCollections = {
  spot: 'spots',
  hotel: 'hotels',
  restaurant: 'restaurants',
};

const resolvePlace = (poiId) => {
  for (const [type, collectionName] of Object.entries(adminPlaceCollections)) {
    const place = router.db.get(collectionName).find({ id: poiId }).value();
    if (place) return { ...place, type };
  }
  return null;
};

const completedFootprints = (record) => {
  const statuses = Object.entries(record?.poiStatuses || {});
  return statuses.filter(([, status]) => status === 'completed').length;
};

server.get('/admin/overview', requireAuth, requireAdmin, (_req, res) => {
  const users = router.db.get('users').value() || [];
  const guides = router.db.get('userGuides').value() || [];
  const cities = router.db.get('cities').value() || [];
  const spots = router.db.get('spots').value() || [];
  const hotels = router.db.get('hotels').value() || [];
  const restaurants = router.db.get('restaurants').value() || [];
  const comments = router.db.get('placeComments').value() || [];
  const photos = router.db.get('visitorPhotos').value() || [];
  const allPlaces = [...spots, ...hotels, ...restaurants];
  const pendingComments = comments.filter((item) => (item.moderationStatus || 'pending') === 'pending');
  const pendingPhotos = photos.filter((item) => (item.moderationStatus || 'pending') === 'pending');
  const missingCoordinates = allPlaces.filter((item) => !Number.isFinite(Number(item.latitude)) || !Number.isFinite(Number(item.longitude))).length;
  const missingImages = allPlaces.filter((item) => !(item.image || item.images?.[0])).length;
  const priceAnomalies = allPlaces.filter((item) => Number(item.price) < 0 || Number(item.price) > 10000).length;
  const syncIssues = guides.filter((item) => Number(item.guide?.version || 0) < 1).length;
  const today = new Date();
  const trend = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(today);
    date.setDate(today.getDate() - (6 - offset));
    const dateKey = date.toISOString().slice(0, 10);
    return {
      date: `${date.getMonth() + 1}/${date.getDate()}`,
      trips: guides.filter((item) => String(item.savedAt || item.updatedAt || '').startsWith(dateKey)).length,
      content: [...comments, ...photos].filter((item) => String(item.createdAt || '').startsWith(dateKey)).length,
    };
  });
  const cityRanking = cities.map((city) => {
    const count = allPlaces.filter((place) => place.cityId === city.id).length;
    return { id: city.id, name: city.name, province: city.province, places: count };
  }).sort((a, b) => b.places - a.places).slice(0, 6);

  res.json({
    metrics: {
      users: users.length,
      trips: guides.length,
      cities: cities.length,
      places: allPlaces.length,
      pending: pendingComments.length + pendingPhotos.length,
      syncIssues,
    },
    trend,
    content: { spots: spots.length, hotels: hotels.length, restaurants: restaurants.length },
    quality: { missingCoordinates, missingImages, priceAnomalies },
    moderation: { comments: pendingComments.length, photos: pendingPhotos.length },
    cityRanking,
    system: [
      { name: '数据库', status: 'normal' },
      { name: '图片数据', status: missingImages > 0 ? 'warning' : 'normal' },
      { name: '地图数据', status: missingCoordinates > 0 ? 'warning' : 'normal' },
      { name: '同步服务', status: syncIssues > 0 ? 'warning' : 'normal' },
    ],  });
});

server.get('/admin/users', requireAuth, requireAdmin, (req, res) => {
  const search = String(req.query.search || '').trim().toLowerCase();
  const status = String(req.query.status || 'all');
  const guides = router.db.get('userGuides').value() || [];
  const comments = router.db.get('placeComments').value() || [];
  const photos = router.db.get('visitorPhotos').value() || [];
  const users = (router.db.get('users').value() || [])
    .filter((user) => !search || String(user.username || '').toLowerCase().includes(search) || String(user.email || '').toLowerCase().includes(search))
    .filter((user) => status === 'all' || (user.status || 'active') === status)
    .map((user) => {
      const userGuides = guides.filter((record) => record.userId === user.id);
      return {
        ...publicUser(user),
        joinedAt: user.createdAt || user.registeredAt || null,
        lastLoginAt: user.lastLoginAt || null,
        tripCount: userGuides.length,
        footprints: userGuides.reduce((sum, record) => sum + completedFootprints(record), 0),
        contributions: comments.filter((item) => item.userId === user.id).length + photos.filter((item) => item.userId === user.id).length,
      };
    });
  res.json({ users, total: users.length });
});

server.patch('/admin/users/:userId', requireAuth, requireAdmin, (req, res) => {
  const userId = toUserId(req.params.userId);
  const nextStatus = String(req.body?.status || '');
  if (!userId || !['active', 'restricted', 'banned'].includes(nextStatus)) {
    return res.status(400).json({ error: '用户状态无效' });
  }
  if (userId === req.authUserId && nextStatus !== 'active') {
    return res.status(400).json({ error: '不能限制当前管理员账号' });
  }
  const userChain = router.db.get('users').find({ id: userId });
  if (!userChain.value()) return res.status(404).json({ error: '用户不存在' });
  userChain.assign({ status: nextStatus, statusUpdatedAt: new Date().toISOString() }).write();
  res.json({ user: publicUser(userChain.value()) });
});

server.get('/admin/settings', requireAuth, requireAdmin, (_req, res) => {
  res.json({ settings: getSystemSettings() });
});

server.patch('/admin/settings', requireAuth, requireAdmin, (req, res) => {
  const current = getSystemSettings();
  const allowedBoolean = ['registrationEnabled', 'maintenanceMode', 'autoApproveSafeComments', 'requirePhotoReview'];
  const next = { ...current };
  if (req.body?.siteName !== undefined) {
    const siteName = String(req.body.siteName).replace(/\s+/g, ' ').trim();
    if (siteName.length < 2 || siteName.length > 40) return res.status(400).json({ error: '站点名称需为 2 至 40 个字符' });
    next.siteName = siteName;
  }
  if (req.body?.siteAnnouncement !== undefined) next.siteAnnouncement = String(req.body.siteAnnouncement).trim().slice(0, 300);
  allowedBoolean.forEach((key) => {
    if (typeof req.body?.[key] === 'boolean') next[key] = req.body[key];
  });
  if (req.body?.maxUploadSizeMb !== undefined) {
    const value = Number(req.body.maxUploadSizeMb);
    if (!Number.isFinite(value) || value < 1 || value > 20) return res.status(400).json({ error: '图片大小限制需为 1 至 20MB' });
    next.maxUploadSizeMb = value;
  }
  if (req.body?.defaultRecommendedDays !== undefined) {
    const value = Number(req.body.defaultRecommendedDays);
    if (!Number.isInteger(value) || value < 1 || value > 15) return res.status(400).json({ error: '默认行程天数需为 1 至 15 天' });
    next.defaultRecommendedDays = value;
  }
  if (req.body?.defaultBudgetLevel !== undefined) {
    const value = String(req.body.defaultBudgetLevel);
    if (!['budget', 'economy', 'premium', 'luxury'].includes(value)) return res.status(400).json({ error: '默认预算类型无效' });
    next.defaultBudgetLevel = value;
  }
  next.updatedAt = new Date().toISOString();
  next.updatedBy = req.authUserId;
  router.db.set('systemSettings', next).write();
  res.json({ settings: next });
});

const validateAdminPlace = (input, rowNumber = 1, adminUserId = null) => {
  const type = String(input?.type || '');
  const cityId = String(input?.cityId || '');
  const name = String(input?.name || '').replace(/\s+/g, ' ').trim();
  const cityExists = (router.db.get('cities').value() || []).some((city) => String(city.id) === cityId);
  const errors = [];
  if (!adminPlaceCollections[type]) errors.push('类型必须为 spot、restaurant 或 hotel');
  if (!cityExists) errors.push('城市不存在');
  if (name.length < 2 || name.length > 100) errors.push('地点名称需为 2 至 100 个字符');
  const latitude = input?.latitude === '' || input?.latitude === undefined ? null : Number(input.latitude);
  const longitude = input?.longitude === '' || input?.longitude === undefined ? null : Number(input.longitude);
  const price = input?.price === '' || input?.price === undefined ? 0 : Number(input.price);
  const rating = input?.rating === '' || input?.rating === undefined ? 0 : Number(input.rating);
  if (latitude !== null && (!Number.isFinite(latitude) || latitude < -90 || latitude > 90)) errors.push('纬度范围应为 -90 至 90');
  if (longitude !== null && (!Number.isFinite(longitude) || longitude < -180 || longitude > 180)) errors.push('经度范围应为 -180 至 180');
  if (!Number.isFinite(price) || price < 0 || price > 10000) errors.push('价格范围应为 0 至 10000');
  if (!Number.isFinite(rating) || rating < 0 || rating > 5) errors.push('评分范围应为 0 至 5');
  const images = Array.isArray(input?.images) ? input.images : String(input?.image || '').trim() ? [String(input.image).trim()] : [];
  if (images.some((url) => !/^https:\/\//i.test(String(url)))) errors.push('图片必须使用 HTTPS 地址');
  if (errors.length) return { error: `第 ${rowNumber} 行：${errors.join('；')}` };
  return {
    place: {
      cityId,
      name,
      type,
      description: String(input?.description || `${name}的地点资料由管理员维护，出行前请再次核验开放时间与价格。`).trim().slice(0, 1000),
      images: images.slice(0, 10),
      rating,
      ratingSource: rating > 0 ? 'editorial' : 'unrated',
      price,
      address: String(input?.address || '').trim().slice(0, 200),
      hours: String(input?.hours || input?.openingHours || '').trim().slice(0, 100),
      phone: String(input?.phone || '').trim().slice(0, 50),
      tags: Array.isArray(input?.tags) ? input.tags.map(String).slice(0, 20) : [],
      platformTags: [],
      latitude: latitude ?? 0,
      longitude: longitude ?? 0,
      sourceRefs: [{ sourceId: 'editorial', importedAt: new Date().toISOString() }],
      verificationStatus: 'needs-review',
      priceStatus: input?.price === '' || input?.price === undefined ? 'unknown' : 'reference',
      imageStatus: images.length ? 'needs-review' : 'placeholder',
      adminStatus: input?.adminStatus === 'offline' ? 'offline' : 'active',
      adminCreatedAt: new Date().toISOString(),
      adminCreatedBy: adminUserId,
      ...(type === 'restaurant' ? { cuisine: String(input?.cuisine || '').trim(), signatureDishes: [] } : {}),
    },
  };
};

server.post('/admin/locations', requireAuth, requireAdmin, (req, res) => {
  const validated = validateAdminPlace(req.body, 1, req.authUserId);
  if (validated.error) return res.status(400).json({ error: validated.error.replace(/^第 1 行：/, '') });
  const place = validated.place;
  const collectionName = adminPlaceCollections[place.type];
  const duplicate = (router.db.get(collectionName).value() || []).find((item) => item.cityId === place.cityId && String(item.name).toLowerCase() === place.name.toLowerCase());
  if (duplicate) return res.status(409).json({ error: '该城市已存在同名同类型地点' });
  place.id = `${place.cityId}-admin-${place.type}-${crypto.randomBytes(6).toString('hex')}`;
  router.db.get(collectionName).push(place).write();
  res.status(201).json({ place });
});

server.post('/admin/locations/bulk', requireAuth, requireAdmin, (req, res) => {
  const rows = Array.isArray(req.body?.items) ? req.body.items : [];
  const mode = req.body?.mode === 'update' ? 'update' : 'skip';
  if (!rows.length) return res.status(400).json({ error: '没有可导入的数据' });
  if (rows.length > 500) return res.status(400).json({ error: '单次最多导入 500 条地点' });
  const errors = [];
  let created = 0;
  let updated = 0;
  let skipped = 0;
  rows.forEach((row, index) => {
    const validated = validateAdminPlace(row, index + 1, req.authUserId);
    if (validated.error) { errors.push(validated.error); return; }
    const place = validated.place;
    const collectionName = adminPlaceCollections[place.type];
    const collection = router.db.get(collectionName);
    const duplicate = (collection.value() || []).find((item) => item.cityId === place.cityId && String(item.name).toLowerCase() === place.name.toLowerCase());
    if (duplicate && mode === 'skip') { skipped += 1; return; }
    if (duplicate) {
      collection.find({ id: duplicate.id }).assign({ ...place, id: duplicate.id, adminUpdatedAt: new Date().toISOString() }).write();
      updated += 1;
    } else {
      place.id = `${place.cityId}-admin-${place.type}-${crypto.randomBytes(6).toString('hex')}`;
      collection.push(place).write();
      created += 1;
    }
  });
  res.json({ created, updated, skipped, failed: errors.length, errors: errors.slice(0, 50) });
});

server.get('/admin/locations', requireAuth, requireAdmin, (req, res) => {
  const cityId = String(req.query.cityId || '');
  const selectedType = String(req.query.type || 'all');
  const search = String(req.query.search || '').trim().toLowerCase();
  const cities = router.db.get('cities').value() || [];
  const comments = router.db.get('placeComments').value() || [];
  const photos = router.db.get('visitorPhotos').value() || [];
  const types = selectedType === 'all' ? Object.keys(adminPlaceCollections) : [selectedType];
  const places = types.flatMap((type) => {
    const collectionName = adminPlaceCollections[type];
    if (!collectionName) return [];
    return (router.db.get(collectionName).value() || []).map((place) => ({ ...place, type }));
  }).filter((place) => !cityId || place.cityId === cityId)
    .filter((place) => !search || String(place.name || '').toLowerCase().includes(search) || String(place.address || '').toLowerCase().includes(search))
    .map((place) => ({
      ...place,
      image: place.image || place.images?.[0] || '',
      commentCount: comments.filter((item) => item.poiId === place.id).length,
      photoCount: photos.filter((item) => item.poiId === place.id).length + (place.images?.length || 0),
      qualityScore: Math.max(0, 100 - (!place.latitude || !place.longitude ? 30 : 0) - (!(place.image || place.images?.[0]) ? 30 : 0) - (place.price === undefined ? 20 : 0) - (!place.address ? 20 : 0)),
      adminStatus: place.adminStatus || 'active',
    }));
  const cityStats = cities.map((city) => ({
    ...city,
    counts: Object.fromEntries(Object.entries(adminPlaceCollections).map(([type, collectionName]) => [type, (router.db.get(collectionName).value() || []).filter((place) => place.cityId === city.id).length])),
  }));
  res.json({ cities: cityStats, places: places.slice(0, 250), total: places.length });
});

server.patch('/admin/locations/:type/:placeId', requireAuth, requireAdmin, (req, res) => {
  const collectionName = adminPlaceCollections[String(req.params.type || '')];
  if (!collectionName) return res.status(400).json({ error: '地点类型无效' });
  const placeId = decodeURIComponent(req.params.placeId);
  const chain = router.db.get(collectionName).find({ id: placeId });
  if (!chain.value()) return res.status(404).json({ error: '地点不存在' });
  const allowed = ['name', 'description', 'address', 'price', 'rating', 'latitude', 'longitude', 'hours', 'openingHours', 'phone', 'images', 'adminStatus', 'imageStatus', 'verificationStatus'];
  const changes = {};
  allowed.forEach((key) => {
    if (req.body?.[key] !== undefined) changes[key] = req.body[key];
  });
  changes.adminUpdatedAt = new Date().toISOString();
  chain.assign(changes).write();
  res.json({ place: { ...chain.value(), type: req.params.type } });
});

server.get('/admin/moderation', requireAuth, requireAdmin, (req, res) => {
  const status = String(req.query.status || 'pending');
  const comments = (router.db.get('placeComments').value() || []).map((item) => ({
    ...item,
    kind: 'comment',
    moderationStatus: item.moderationStatus || 'pending',
    place: resolvePlace(item.poiId),
  }));
  const photos = (router.db.get('visitorPhotos').value() || []).map((item) => ({
    ...item,
    kind: 'photo',
    moderationStatus: item.moderationStatus || 'pending',
    place: resolvePlace(item.poiId),
  }));
  const items = [...comments, ...photos]
    .filter((item) => status === 'all' || item.moderationStatus === status)
    .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  res.json({ items, total: items.length });
});

server.patch('/admin/moderation/:kind/:itemId', requireAuth, requireAdmin, (req, res) => {
  const kind = String(req.params.kind || '');
  const collectionName = kind === 'comment' ? 'placeComments' : kind === 'photo' ? 'visitorPhotos' : null;
  const action = String(req.body?.action || '');
  if (!collectionName || !['approve', 'reject', 'block'].includes(action)) {
    return res.status(400).json({ error: '审核操作无效' });
  }
  const itemId = decodeURIComponent(req.params.itemId);
  const chain = router.db.get(collectionName).find({ id: itemId });
  if (!chain.value()) return res.status(404).json({ error: '审核内容不存在' });
  const moderationStatus = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : 'blocked';
  chain.assign({
    moderationStatus,
    moderationMethod: 'manual',
    moderatedAt: new Date().toISOString(),
    moderatedBy: req.authUserId,
  }).write();
  res.json({ item: { ...chain.value(), kind } });
});

server.post('/auth/reset-password', (req, res) => {
  const token = String(req.body?.token || '');
  const newPassword = String(req.body?.newPassword || '');
  if (newPassword.length < 6 || newPassword.length > 128) {
    return res.status(400).json({ error: '新密码需要 6 至 128 个字符' });
  }
  if (token.length < 32 || token.length > 256) {
    return res.status(400).json({ error: '重置链接无效或已过期，请重新申请' });
  }

  const tokenHash = hashResetToken(token);
  const record = router.db.get('passwordResetTokens').find({ tokenHash }).value();
  if (!record || Number(record.expiresAt) <= Date.now()) {
    if (record) router.db.get('passwordResetTokens').remove({ id: record.id }).write();
    return res.status(400).json({ error: '重置链接无效或已过期，请重新申请' });
  }

  const userChain = router.db.get('users').find({ id: record.userId });
  if (!userChain.value()) {
    router.db.get('passwordResetTokens').remove({ id: record.id }).write();
    return res.status(400).json({ error: '重置链接无效或已过期，请重新申请' });
  }

  userChain.assign(hashPassword(newPassword)).unset('password').write();
  router.db.get('passwordResetTokens').remove((item) => item.userId === record.userId).write();
  clearSessionCookie(res);
  res.json({ message: '密码已重置，请使用新密码登录' });
});

server.post('/auth/register', (req, res) => {
  if (getSystemSettings().registrationEnabled === false) {
    return res.status(403).json({ error: '当前已暂停新用户注册' });
  }
  const username = String(req.body?.username || '').replace(/\s+/g, ' ').trim();
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (username.length < 2 || username.length > 40) {
    return res.status(400).json({ error: '用户名需为 2 至 40 个字符' });
  }
  if (username.toLowerCase() === 'admin') {
    return res.status(400).json({ error: '该用户名为系统保留账号' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: '请输入有效邮箱地址' });
  }
  if (password.length < 6 || password.length > 128) {
    return res.status(400).json({ error: '密码需为 6 至 128 个字符' });
  }

  const users = router.db.get('users');
  const usernameTaken = users.find(
    (user) => String(user.username || '').toLowerCase() === username.toLowerCase()
  ).value();
  if (usernameTaken) return res.status(409).json({ error: '用户名已被注册' });
  const emailTaken = users.find(
    (user) => String(user.email || '').toLowerCase() === email
  ).value();
  if (emailTaken) return res.status(409).json({ error: '该邮箱已被注册' });

  const ids = users.map('id').value().map(Number).filter(Number.isInteger);
  const user = {
    id: (ids.length ? Math.max(...ids) : 0) + 1,
    username,
    email,
    avatar: String(req.body?.avatar || '🐼').slice(0, 100),
    role: configuredAdminEmails.has(email) ? 'admin' : 'user',
    status: 'active',
    createdAt: new Date().toISOString(),
    ...hashPassword(password),
  };
  users.push(user).write();
  setSessionCookie(res, user.id);
  res.status(201).json({ user: publicUser(user) });
});

server.post('/auth/admin-login', (req, res) => {
  const identity = String(req.body?.identity || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const userChain = router.db.get('users').find(
    (candidate) => String(candidate.username || '').toLowerCase() === identity || String(candidate.email || '').toLowerCase() === identity
  );
  const user = userChain.value();
  if (!user || !verifyPassword(user, password)) return res.status(401).json({ error: '管理员账号或密码错误' });
  if (user.role !== 'admin' && String(user.username || '').toLowerCase() !== 'admin') return res.status(403).json({ error: '该账号没有管理员权限' });
  if (user.status === 'banned') return res.status(403).json({ error: '该管理员账号已被停用' });
  if (!user.passwordHash) {
    const migrated = { ...hashPassword(password) };
    userChain.assign(migrated).write();
    Object.assign(user, migrated);
    delete user.password;
  }
  const lastLoginAt = new Date().toISOString();
  userChain.assign({ lastLoginAt }).write();
  setSessionCookie(res, user.id);
  res.json({ user: publicUser({ ...user, lastLoginAt }) });
});

server.post('/auth/login', (req, res) => {
  const identity = String(req.body?.identity || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const userChain = router.db.get('users').find(
    (candidate) =>
      String(candidate.username || '').toLowerCase() === identity ||
      String(candidate.email || '').toLowerCase() === identity
  );
  const user = userChain.value();
  if (!user || !verifyPassword(user, password)) {
    return res.status(401).json({ error: '用户名、邮箱或密码错误' });
  }
  if (user.role === 'admin' || String(user.username || '').toLowerCase() === 'admin') {
    return res.status(403).json({ error: '管理员账号请使用“管理员登录”入口' });
  }
  if (user.status === 'banned') {
    return res.status(403).json({ error: '该账号已被停用，请联系管理员' });
  }

  if (!user.passwordHash) {
    const migrated = { ...hashPassword(password) };
    userChain.assign(migrated).unset('password').write();
    Object.assign(user, migrated);
    delete user.password;
  }
  const lastLoginAt = new Date().toISOString();
  userChain.assign({ lastLoginAt }).write();
  setSessionCookie(res, user.id);
  res.json({ user: publicUser({ ...user, lastLoginAt }) });
});

server.post('/auth/logout', (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

server.get('/auth/me', requireAuth, (req, res) => {
  res.json({ user: publicUser(req.authUser) });
});

server.patch('/auth/profile', requireAuth, (req, res) => {
  const changes = {};
  if (req.body?.username !== undefined) {
    const username = String(req.body.username).replace(/\s+/g, ' ').trim();
    if (username.length < 2 || username.length > 40) {
      return res.status(400).json({ error: '用户名需为 2 至 40 个字符' });
    }
    const duplicate = router.db.get('users').find(
      (user) =>
        user.id !== req.authUserId &&
        String(user.username || '').toLowerCase() === username.toLowerCase()
    ).value();
    if (duplicate) return res.status(409).json({ error: '用户名已被注册' });
    changes.username = username;
  }
  if (req.body?.avatar !== undefined) {
    const avatar = String(req.body.avatar);
    if (avatar.length > 1_500_000) return res.status(413).json({ error: '头像图片过大' });
    changes.avatar = avatar;
  }
  const userChain = router.db.get('users').find({ id: req.authUserId });
  userChain.assign(changes).write();
  const updated = userChain.value();
  broadcast(req.authUserId, 'profile');
  res.json({ user: publicUser(updated) });
});

server.patch('/auth/password', requireAuth, (req, res) => {
  const oldPassword = String(req.body?.oldPassword || '');
  const newPassword = String(req.body?.newPassword || '');
  const minimumLength = req.authUser?.role === 'admin' ? 8 : 6;
  if (!verifyPassword(req.authUser, oldPassword)) {
    return res.status(400).json({ error: '旧密码错误' });
  }
  if (newPassword.length < minimumLength || newPassword.length > 128) {
    return res.status(400).json({ error: `新密码需为 ${minimumLength} 至 128 个字符` });
  }
  if (oldPassword === newPassword) {
    return res.status(400).json({ error: '新密码不能与旧密码相同' });
  }
  router.db
    .get('users')
    .find({ id: req.authUserId })
    .assign(hashPassword(newPassword))
    .unset('password')
    .write();
  setSessionCookie(res, req.authUserId);
  res.status(204).end();
});

server.get('/visitor-photos', (req, res) => {
  const poiId = String(req.query.poiId || '').trim();
  if (!poiId) return res.status(400).json({ error: '缺少景点 ID' });
  const photos = router.db
    .get('visitorPhotos')
    .filter({ poiId })
    .sortBy('createdAt')
    .reverse()
    .take(50)
    .value()
    .filter((photo) => !['rejected', 'blocked'].includes(photo.moderationStatus));
  res.json(photos);
});

server.post('/visitor-photos', requireAuth, (req, res) => {
  const userId = req.authUserId;
  const poiId = String(req.body?.poiId || '').trim();
  const imageData = String(req.body?.imageData || '');
  const username = String(req.body?.username || '').trim().slice(0, 40);
  const validImage = /^data:image\/(?:jpeg|png|webp);base64,/i.test(imageData);
  if (!userId || !poiId || !username || !validImage) {
    return res.status(400).json({ error: '上传内容不完整或图片格式不受支持' });
  }
  const maxUploadBytes = Math.max(1, Number(getSystemSettings().maxUploadSizeMb) || 5) * 1024 * 1024;
  if (imageData.length > Math.ceil(maxUploadBytes * 4 / 3) + 200) {
    return res.status(413).json({ error: '图片过大，请压缩后再上传' });
  }

  const user = router.db.get('users').find({ id: userId }).value();
  const place = ['spots', 'hotels', 'restaurants']
    .map((collectionName) => router.db.get(collectionName).find({ id: poiId }).value())
    .find(Boolean);
  if (!user) return res.status(401).json({ error: '登录状态已失效，请重新登录' });
  if (!place) return res.status(404).json({ error: '仅允许为已有景点、酒店或餐厅上传照片' });

  const collection = router.db.get('visitorPhotos');
  const userPhotoCount = collection.filter({ userId, poiId }).size().value();
  if (userPhotoCount >= 8) {
    return res.status(409).json({ error: '每位游客在同一景点最多上传 8 张照片' });
  }

  const createdAt = new Date().toISOString();
  const rawAvatar = String(user.avatar || req.body?.userAvatar || '');
  const photo = {
    id: `visitor-photo-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    poiId,
    userId,
    username: user.username || username,
    userAvatar: rawAvatar.length <= 100 ? rawAvatar : '',
    imageData,
    moderationStatus: getSystemSettings().requirePhotoReview === false ? 'approved' : 'pending',
    moderationMethod: getSystemSettings().requirePhotoReview === false ? 'automatic' : 'manual-review',
    createdAt,
  };
  collection.push(photo).write();
  broadcast(userId, 'visitorPhotos');
  res.status(201).json(photo);
});

server.delete('/visitor-photos/:photoId', requireAuth, (req, res) => {
  const userId = req.authUserId;
  const photoId = decodeURIComponent(req.params.photoId);
  if (!userId) return res.status(400).json({ error: '缺少用户身份' });
  const collection = router.db.get('visitorPhotos');
  const photo = collection.find({ id: photoId }).value();
  if (!photo) return res.status(404).json({ error: '照片不存在' });
  if (photo.userId !== userId) return res.status(403).json({ error: '只能删除自己上传的照片' });
  collection.remove({ id: photoId }).write();
  broadcast(userId, 'visitorPhotos');
  res.status(204).end();
});

server.get('/place-comments', (req, res) => {
  const poiId = String(req.query.poiId || '').trim();
  if (!poiId) return res.status(400).json({ error: '缺少地点 ID' });
  const comments = router.db
    .get('placeComments')
    .filter({ poiId })
    .sortBy('createdAt')
    .reverse()
    .take(100)
    .value()
    .filter((comment) => (comment.moderationStatus || 'approved') === 'approved');
  res.json(comments);
});

server.post('/place-comments', requireAuth, (req, res) => {
  const userId = req.authUserId;
  const poiId = String(req.body?.poiId || '').trim();
  const rating = Number(req.body?.rating);
  const content = String(req.body?.content || '').replace(/\s+/g, ' ').trim();
  if (!userId || !poiId || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    return res.status(400).json({ error: '请选择 1 至 5 星评分' });
  }
  if (content.length < 2 || content.length > 500) {
    return res.status(400).json({ error: '评论内容需为 2 至 500 个字' });
  }

  const user = router.db.get('users').find({ id: userId }).value();
  const place = ['spots', 'hotels', 'restaurants']
    .map((collectionName) => router.db.get(collectionName).find({ id: poiId }).value())
    .find(Boolean);
  if (!user) return res.status(401).json({ error: '登录状态已失效，请重新登录' });
  if (!place) return res.status(404).json({ error: '地点不存在' });

  const collection = router.db.get('placeComments');
  if (collection.filter({ userId, poiId }).size().value() >= 20) {
    return res.status(409).json({ error: '你在该地点发表的评论已达到上限' });
  }
  const rawAvatar = String(user.avatar || '');
  const moderation = getSystemSettings().autoApproveSafeComments === false
    ? { moderationStatus: 'pending', moderationMethod: 'manual-review', riskScore: 0, riskLevel: 'uncertain', moderationReasons: ['系统设置为全部人工审核'], moderatedAt: null }
    : assessCommentRisk(content);
  const comment = {
    id: `place-comment-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    poiId,
    userId,
    username: user.username || '游客',
    userAvatar: rawAvatar.length <= 100 ? rawAvatar : '',
    rating,
    content,
    ...moderation,
    createdAt: new Date().toISOString(),
  };
  collection.push(comment).write();
  broadcast(userId, 'placeComments');
  res.status(201).json(comment);
});

server.delete('/place-comments/:commentId', requireAuth, (req, res) => {
  const userId = req.authUserId;
  const commentId = decodeURIComponent(req.params.commentId);
  if (!userId) return res.status(400).json({ error: '缺少用户身份' });
  const collection = router.db.get('placeComments');
  const comment = collection.find({ id: commentId }).value();
  if (!comment) return res.status(404).json({ error: '评论不存在' });
  if (comment.userId !== userId) return res.status(403).json({ error: '只能删除自己的评论' });
  collection.remove({ id: commentId }).write();
  broadcast(userId, 'placeComments');
  res.status(204).end();
});

server.get('/events', requireAuth, (req, res) => {
  const userId = toUserId(req.query.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  if (userId !== req.authUserId) return res.status(403).json({ error: '无权订阅其他用户的数据' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  res.write(`data: ${JSON.stringify({ type: 'connected', userId })}\n\n`);

  const clients = eventClients.get(userId) || new Set();
  clients.add(res);
  eventClients.set(userId, clients);

  const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 25_000);
  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(res);
    if (clients.size === 0) eventClients.delete(userId);
  });
});

server.get('/sync/users/:userId/guides', requireAuth, requireOwnedUser, (req, res) => {
  const userId = toUserId(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const records = router.db.get('userGuides').filter({ userId }).value();
  const shared = (router.db.get('tripMembers').filter({ userId }).value() || []).map((member) => {
    const record = findGuide(member.ownerUserId, member.guideId).value();
    return record ? publicGuide(record, { ownerUserId: member.ownerUserId, role: member.role }) : null;
  }).filter(Boolean);
  res.json([...records.map(publicGuide), ...shared]);
});

server.put('/sync/users/:userId/guides/:guideId', requireAuth, requireOwnedUser, (req, res) => {
  const userId = toUserId(req.params.userId);
  const guideId = decodeURIComponent(req.params.guideId);
  const savedGuide = req.body;
  if (!userId || !savedGuide?.guide || savedGuide.guide.id !== guideId) {
    return res.status(400).json({ error: 'Invalid guide payload' });
  }

  const membership = findMembership(userId, guideId).value();
  if (membership) {
    if (membership.role !== 'editor') return res.status(403).json({ error: '你只有查看权限' });
    const ownerRecord = findGuide(membership.ownerUserId, guideId);
    const current = ownerRecord.value();
    if (!current) return res.status(404).json({ error: '行程不存在' });
    const incomingVersion = Number(savedGuide.guide.version || 0);
    const currentVersion = Number(current.guide?.version || 0);
    if (incomingVersion < currentVersion) return res.status(409).json({ error: '行程已被其他成员更新，请同步后重试', current: publicGuide(current) });
    const updatedAt = new Date().toISOString();
    ownerRecord.assign({ ...current, guide: { ...savedGuide.guide, version: Math.max(incomingVersion, currentVersion + 1), updatedAt }, poiStatuses: savedGuide.poiStatuses || current.poiStatuses || {}, poiReviews: savedGuide.poiReviews || current.poiReviews || {}, tripReview: savedGuide.tripReview ?? current.tripReview ?? null, updatedAt }).write();
    broadcastTrip(membership.ownerUserId, guideId);
    return res.json(publicGuide(ownerRecord.value(), { ownerUserId: membership.ownerUserId, role: membership.role }));
  }
  const now = new Date().toISOString();
  const record = {
    id: `guide-user-${userId}-${guideId}`,
    userId,
    guide: savedGuide.guide,
    poiStatuses: savedGuide.poiStatuses || {},
    poiReviews: savedGuide.poiReviews || {},
    tripReview: savedGuide.tripReview ?? null,
    savedAt: savedGuide.savedAt || now,
    pinned: Boolean(savedGuide.pinned),
    updatedAt: now,
  };
  const existing = findGuide(userId, guideId);
  if (existing.value()) {
    const existingId = existing.value().id;
    existing.assign({ ...record, id: existingId }).write();
  } else {
    router.db.get('userGuides').push(record).write();
  }
  broadcast(userId, 'guides');
  res.json(publicGuide(findGuide(userId, guideId).value()));
});

server.patch('/sync/users/:userId/guides/:guideId', requireAuth, requireOwnedUser, (req, res) => {
  const userId = toUserId(req.params.userId);
  const guideId = decodeURIComponent(req.params.guideId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const membership = findMembership(userId, guideId).value();
  if (membership?.role === 'viewer') return res.status(403).json({ error: '你只有查看权限' });
  const ownerUserId = membership?.ownerUserId || userId;
  const existing = findGuide(ownerUserId, guideId);
  const current = existing.value();
  if (!current) return res.status(404).json({ error: 'Guide not found' });

  const changes = req.body || {};
  const updated = {
    ...current,
    ...(changes.tripReview !== undefined ? { tripReview: changes.tripReview } : {}),
    poiStatuses: { ...(current.poiStatuses || {}), ...(changes.poiStatuses || {}) },
    poiReviews: { ...(current.poiReviews || {}), ...(changes.poiReviews || {}) },
    updatedAt: new Date().toISOString(),
  };
  existing.assign(updated).write();
  broadcastTrip(ownerUserId, guideId);
  res.json(publicGuide(updated, membership ? { ownerUserId, role: membership.role } : undefined));
});

server.delete('/sync/users/:userId/guides/:guideId', requireAuth, requireOwnedUser, (req, res) => {
  const userId = toUserId(req.params.userId);
  const guideId = decodeURIComponent(req.params.guideId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const membership = findMembership(userId, guideId).value();
  if (membership) {
    router.db.get('tripMembers').remove((member) => member.userId === userId && member.guideId === guideId).write();
    broadcast(userId, 'guides');
    return res.status(204).end();
  }
  router.db
    .get('userGuides')
    .remove((record) => record.userId === userId && record.guide?.id === guideId)
    .write();
  router.db.get('tripMembers').remove((member) => member.ownerUserId === userId && member.guideId === guideId).write();
  broadcastTrip(userId, guideId);
  res.status(204).end();
});

server.get('/sync/users/:userId/favorites', requireAuth, requireOwnedUser, (req, res) => {
  const userId = toUserId(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const record = router.db.get('userFavorites').find({ userId }).value();
  res.json(record?.favorites || []);
});

server.post('/sync/users/:userId/favorites', requireAuth, requireOwnedUser, (req, res) => {
  const userId = toUserId(req.params.userId);
  const poi = req.body?.poi;
  if (!userId || !poi?.id) return res.status(400).json({ error: 'Invalid favorite payload' });

  const collection = router.db.get('userFavorites');
  const existing = collection.find({ userId });
  const record = existing.value();
  const favorites = [...(record?.favorites || [])];
  if (!favorites.some((item) => item.id === poi.id)) favorites.push(poi);
  const updatedAt = new Date().toISOString();
  if (record) {
    existing.assign({ favorites, updatedAt }).write();
  } else {
    collection.push({ id: `fav-user-${userId}`, userId, favorites, updatedAt }).write();
  }
  broadcast(userId, 'favorites');
  res.status(201).json(poi);
});

server.delete('/sync/users/:userId/favorites/:poiId', requireAuth, requireOwnedUser, (req, res) => {
  const userId = toUserId(req.params.userId);
  const poiId = decodeURIComponent(req.params.poiId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const existing = router.db.get('userFavorites').find({ userId });
  const record = existing.value();
  if (record) {
    existing
      .assign({
        favorites: (record.favorites || []).filter((item) => item.id !== poiId),
        updatedAt: new Date().toISOString(),
      })
      .write();
  }
  broadcast(userId, 'favorites');
  res.status(204).end();
});

server.use((req, res, next) => {
  if (/^\/(?:users|userGuides|userFavorites)(?:\/|$)/.test(req.path)) {
    return res.status(404).json({ error: '接口不存在' });
  }
  if (req.method !== 'GET') {
    return res.status(405).json({ error: '公开数据仅允许读取' });
  }
  next();
});

if (fs.existsSync(distDirectory)) {
  server.get('*', (req, res, next) => {
    const acceptsHtml = String(req.headers.accept || '').includes('text/html');
    if (acceptsHtml && !path.extname(req.path)) {
      return res.sendFile(path.join(distDirectory, 'index.html'));
    }
    next();
  });
}

server.use(router);

server.listen(port, host, () => {
  console.log(`[sync-server] API listening on http://${host}:${port}`);
  console.log(`[sync-server] Database: ${databaseFile}`);
});
