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

## 全国旅游数据策略

种子数据库包含 300+ 个城市目录。地点数据只持久化以下来源：

- OpenStreetMap（ODbL）：地点名称、类型、坐标、地址和开放时间。
- Wikidata（CC0）：实体关联和结构化说明。
- Wikimedia Commons（按文件许可）：可追溯到文件页、作者和许可证的地点实景图片。
- 站内编辑数据：人工维护的基础介绍和行程估算。
- 游客贡献：用户主动上传并授权展示的图片与评价。
- 已签署授权的商业数据：取得书面许可后才能导入。

高德地图用于地图、导航和实时搜索展示。根据高德开放平台协议，默认流程不会把高德 API 返回的 POI、评分、价格或图片批量保存到数据库。小红书、抖音、大众点评等内容也不会通过爬虫入库；只有取得官方接口权限或商业授权后才能接入。

数据维护命令：

```bash
# 检查重复 ID、城市覆盖、来源、图片、价格和坐标质量
npm run data:audit

# 每次增量补充少量缺少地点数据的城市，默认 5 个
npm run data:enrich

# 按 OpenStreetMap 使用政策校正指定城市坐标
# TARGET_CITY_IDS=datong,dandong npm run data:repair-cities
```

生产数据更新应采用“小批量、可回滚、先审计后发布”的方式。每条开放数据会保存来源引用、导入时间、价格状态、图片状态和核验状态；未取得可信图片时显示地点专属占位图，不使用其他地点的照片冒充。
# 全国攻略采集

攻略采集器位于 `server/scripts/collect-travel-guides.mjs`。默认不联网，使用现有城市与地点数据为全部城市生成可追溯的基础攻略：

```bash
npm run data:guides
```

配置开放平台密钥或授权数据接口后，可运行开放网络增量采集：

```bash
npm run data:guides:network
```

也可以只更新部分城市或来源：

```bash
node server/scripts/collect-travel-guides.mjs --network --city=beijing,shanghai --providers=wikivoyage,zhihu
```

采集器提供限速、超时重试、内容指纹去重、城市覆盖统计、来源和许可记录，并在每次写入前创建备份。数据保存在 `travelGuides`，提取后的城市知识保存在 `guideKnowledge`，运行记录保存在 `guideCrawlRuns`。

小红书和大众点评只有在 `*_DATA_LICENSE=authorized` 且配置获授权的数据接口后才会启用；知乎和抖音只调用官方开放平台 API。采集器不会读取浏览器 Cookie、绕过登录、验证码、限流或平台风控，也不会把未获授权的文章全文和图片复制进数据库。
