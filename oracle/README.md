# Oracle Cloud Always Free 部署

在 Oracle Cloud Always Free Ubuntu 实例上执行：

```bash
sudo apt update && sudo apt install -y git docker.io docker-compose-plugin nginx
sudo systemctl enable --now docker nginx
sudo usermod -aG docker "$USER"
git clone https://github.com/youkaizheng/travel-guide-app.git
cd travel-guide-app
cp .env.example .env
sed -i "s|^VITE_AMAP_KEY=.*|VITE_AMAP_KEY=|" .env
printf 'APP_SECRET=%s\n' "$(openssl rand -hex 32)" >> .env
printf 'DB_FILE=/data/db.json\n' >> .env
docker compose -f docker-compose.oracle.yml up -d --build
sudo cp oracle/nginx.conf /etc/nginx/sites-available/travel-guide
sudo ln -sf /etc/nginx/sites-available/travel-guide /etc/nginx/sites-enabled/travel-guide
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
curl http://127.0.0.1:3001/health
```

首次上线后，请将现有生产数据库备份导入 Docker volume，再重新启动容器。不要把真实 `.env` 或数据库文件提交到 GitHub。

Oracle 控制台的入站规则需要放行 TCP 80；配置域名和 HTTPS 时，再使用 Certbot：

```bash
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d your-domain.example
```
