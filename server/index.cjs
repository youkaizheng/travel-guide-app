const fs = require('fs');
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

const router = jsonServer.router(databaseFile);
if (!Array.isArray(router.db.get('visitorPhotos').value())) {
  router.db.set('visitorPhotos', []).write();
}
if (!Array.isArray(router.db.get('placeComments').value())) {
  router.db.set('placeComments', []).write();
}
const middlewares = jsonServer.defaults({
  logger: true,
  static: fs.existsSync(distDirectory) ? distDirectory : undefined,
});

const port = Number(process.env.PORT || process.env.API_PORT || 3001);
const host = process.env.API_HOST || '0.0.0.0';
const eventClients = new Map();

const toUserId = (value) => {
  const userId = Number(value);
  return Number.isInteger(userId) && userId > 0 ? userId : null;
};

const publicGuide = (record) => ({
  guide: record.guide,
  poiStatuses: record.poiStatuses || {},
  poiReviews: record.poiReviews || {},
  tripReview: record.tripReview ?? null,
  savedAt: record.savedAt,
  updatedAt: record.updatedAt || record.savedAt,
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

server.use((req, _res, next) => {
  if (req.url === '/api') req.url = '/';
  else if (req.url.startsWith('/api/')) req.url = req.url.slice(4);
  next();
});

server.use(middlewares);
server.use(jsonServer.bodyParser);

server.get('/health', (_req, res) => {
  res.json({ ok: true, database: path.basename(databaseFile), time: new Date().toISOString() });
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
    .value();
  res.json(photos);
});

server.post('/visitor-photos', (req, res) => {
  const userId = toUserId(req.body?.userId);
  const poiId = String(req.body?.poiId || '').trim();
  const imageData = String(req.body?.imageData || '');
  const username = String(req.body?.username || '').trim().slice(0, 40);
  const validImage = /^data:image\/(?:jpeg|png|webp);base64,/i.test(imageData);
  if (!userId || !poiId || !username || !validImage) {
    return res.status(400).json({ error: '上传内容不完整或图片格式不受支持' });
  }
  if (imageData.length > 1_500_000) {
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
    createdAt,
  };
  collection.push(photo).write();
  broadcast(userId, 'visitorPhotos');
  res.status(201).json(photo);
});

server.delete('/visitor-photos/:photoId', (req, res) => {
  const userId = toUserId(req.query.userId);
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
    .value();
  res.json(comments);
});

server.post('/place-comments', (req, res) => {
  const userId = toUserId(req.body?.userId);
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
  const comment = {
    id: `place-comment-${userId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    poiId,
    userId,
    username: user.username || '游客',
    userAvatar: rawAvatar.length <= 100 ? rawAvatar : '',
    rating,
    content,
    createdAt: new Date().toISOString(),
  };
  collection.push(comment).write();
  broadcast(userId, 'placeComments');
  res.status(201).json(comment);
});

server.delete('/place-comments/:commentId', (req, res) => {
  const userId = toUserId(req.query.userId);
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

server.get('/events', (req, res) => {
  const userId = toUserId(req.query.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });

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

server.get('/sync/users/:userId/guides', (req, res) => {
  const userId = toUserId(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const records = router.db.get('userGuides').filter({ userId }).value();
  res.json(records.map(publicGuide));
});

server.put('/sync/users/:userId/guides/:guideId', (req, res) => {
  const userId = toUserId(req.params.userId);
  const guideId = decodeURIComponent(req.params.guideId);
  const savedGuide = req.body;
  if (!userId || !savedGuide?.guide || savedGuide.guide.id !== guideId) {
    return res.status(400).json({ error: 'Invalid guide payload' });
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

server.patch('/sync/users/:userId/guides/:guideId', (req, res) => {
  const userId = toUserId(req.params.userId);
  const guideId = decodeURIComponent(req.params.guideId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const existing = findGuide(userId, guideId);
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
  broadcast(userId, 'guides');
  res.json(publicGuide(updated));
});

server.delete('/sync/users/:userId/guides/:guideId', (req, res) => {
  const userId = toUserId(req.params.userId);
  const guideId = decodeURIComponent(req.params.guideId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  router.db
    .get('userGuides')
    .remove((record) => record.userId === userId && record.guide?.id === guideId)
    .write();
  broadcast(userId, 'guides');
  res.status(204).end();
});

server.get('/sync/users/:userId/favorites', (req, res) => {
  const userId = toUserId(req.params.userId);
  if (!userId) return res.status(400).json({ error: 'Invalid userId' });
  const record = router.db.get('userFavorites').find({ userId }).value();
  res.json(record?.favorites || []);
});

server.post('/sync/users/:userId/favorites', (req, res) => {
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

server.delete('/sync/users/:userId/favorites/:poiId', (req, res) => {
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
  if (req.method !== 'GET' && /^\/users\/\d+/.test(req.path)) {
    const userId = toUserId(req.path.split('/')[2]);
    res.on('finish', () => {
      if (userId && res.statusCode < 400) broadcast(userId, 'profile');
    });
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
