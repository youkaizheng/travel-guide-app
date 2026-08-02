# 旅行攻略

面向手机和桌面浏览器的旅行攻略应用，包含城市与地点搜索、行程生成、跨设备行程同步、完成进度、足迹统计、收藏、头像、游客图片和地点评论。

## 本地运行

需要 Node.js 20 或更高版本。

```bash
npm ci
npm run dev
```

前端默认运行在 `http://localhost:5173`，数据服务默认运行在 `http://localhost:3001`。

## 生产运行

```bash
npm ci
npm run build
npm start
```

生产服务使用同一域名提供网页和 `/api` 接口，默认监听环境变量 `PORT` 指定的端口。

数据库首次启动时由 `server/db.seed.json` 初始化。实际运行数据写入 `server/db.json`，该文件包含账号和用户内容，已被 Git 忽略。正式部署时应把 `DB_FILE` 指向持久化磁盘，例如 `/data/db.json`。

## 环境变量

- `PORT`：生产服务端口。
- `API_HOST`：监听地址，默认 `0.0.0.0`。
- `DB_FILE`：运行数据库文件的绝对路径。
- `APP_SECRET`：生产环境会话签名密钥，应设置为至少 32 字节的随机值。
- `VITE_API_BASE_URL`：前后端同域时留空；分开部署时填写公网 API 地址。
- `VITE_AMAP_KEY`、`VITE_AMAP_SECURITY_CODE`：可选的高德地图配置。

## 数据安全

仓库只包含清理后的公开种子数据。用户、密码、头像、个人行程、收藏、游客图片和评论不会提交到 GitHub。

账号密码使用 `scrypt` 哈希保存，登录状态使用 HttpOnly 签名 Cookie。用户资料、行程与收藏接口按当前登录账号隔离，公开地点数据禁止通过通用接口写入。

当前 JSON 文件数据库适合小规模使用。访问量增长后应迁移到 PostgreSQL，并为游客图片增加对象存储、内容审核和请求限流。
