import { useQuery } from '@tanstack/react-query';
import { Activity, Building2, CircleAlert, Download, Images, MapPinned, RefreshCw, Route, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { adminApi } from '../api';
import { AdminPageHeader, MetricCard, MiniLineChart, Panel, QueryState } from '../components';

export function OverviewPage() {
  const navigate = useNavigate();
  const query = useQuery({ queryKey: ['admin', 'overview'], queryFn: adminApi.overview, refetchInterval: 60_000 });
  const data = query.data;

  const exportReport = () => {
    if (!data) return;
    const rows = [['指标', '数值'], ['用户', data.metrics.users], ['行程', data.metrics.trips], ['城市', data.metrics.cities], ['地点', data.metrics.places], ['待审核', data.metrics.pending]];
    const csv = `\uFEFF${rows.map((row) => row.join(',')).join('\n')}`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    link.download = `运营总览-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <QueryState loading={query.isLoading} error={query.error as Error | null} onRetry={() => void query.refetch()}>
      {data && <>
        <AdminPageHeader
          eyebrow="OPERATIONS OVERVIEW"
          title="运营总览"
          description={`数据最近更新于 ${new Date().toLocaleString('zh-CN', { hour12: false })}`}
          actions={<><button className="admin-button secondary" onClick={exportReport}><Download size={16} />导出报告</button><button className="admin-button primary" onClick={() => void query.refetch()}><RefreshCw size={16} />刷新数据</button></>}
        />

        <div className="admin-metrics-grid">
          <MetricCard label="注册用户" value={data.metrics.users.toLocaleString()} note="平台累计账号" icon={Users} tone="cyan" />
          <MetricCard label="用户行程" value={data.metrics.trips.toLocaleString()} note="已保存与协作行程" icon={Route} tone="green" />
          <MetricCard label="覆盖城市" value={data.metrics.cities.toLocaleString()} note={`${data.metrics.places.toLocaleString()} 个地点`} icon={Building2} tone="purple" />
          <MetricCard label="待审核内容" value={data.metrics.pending.toLocaleString()} note="评论与游客图片" icon={CircleAlert} tone="orange" />
          <MetricCard label="同步异常" value={data.metrics.syncIssues.toLocaleString()} note="需要检查的数据" icon={Activity} tone={data.metrics.syncIssues ? 'red' : 'green'} />
        </div>

        <div className="admin-dashboard-grid">
          <Panel title="平台趋势" subtitle="最近 7 天行程与用户内容变化" className="admin-trend-panel" action={<div className="admin-chart-legend"><span className="cyan">行程</span><span className="orange">内容</span></div>}>
            <MiniLineChart values={data.trend.map((item) => item.trips)} secondary={data.trend.map((item) => item.content)} />
            <div className="admin-chart-labels">{data.trend.map((item) => <span key={item.date}>{item.date}</span>)}</div>
          </Panel>

          <Panel title="内容结构" subtitle="地点数据库构成">
            <div className="admin-donut-wrap">
              <div className="admin-donut" style={{ background: `conic-gradient(#06b6d4 0 ${data.content.spots / Math.max(1, data.metrics.places) * 100}%, #ff6b35 0 ${(data.content.spots + data.content.restaurants) / Math.max(1, data.metrics.places) * 100}%, #7c3aed 0)` }}><span><b>{data.metrics.places}</b>地点</span></div>
              <div className="admin-donut-legend"><span><i className="cyan" />景点 {data.content.spots}</span><span><i className="orange" />餐厅 {data.content.restaurants}</span><span><i className="purple" />住宿 {data.content.hotels}</span></div>
            </div>
          </Panel>

          <Panel title="待办审核" subtitle="优先处理游客贡献内容" action={<button className="admin-text-button" onClick={() => navigate('/admin/moderation')}>查看全部</button>}>
            <div className="admin-audit-summary">
              <button onClick={() => navigate('/admin/moderation')}><Images size={20} /><span><b>{data.moderation.photos}</b> 张游客图片</span><em>待审核</em></button>
              <button onClick={() => navigate('/admin/moderation')}><CircleAlert size={20} /><span><b>{data.moderation.comments}</b> 条游客评论</span><em>待审核</em></button>
            </div>
          </Panel>

          <Panel title="系统健康度" subtitle="关键服务状态">
            <div className="admin-health-list">{data.system.map((item) => <div key={item.name}><span>{item.name}</span><em className={item.status}>{item.status === 'normal' ? '运行正常' : item.status === 'warning' ? '需要关注' : '服务异常'}</em></div>)}</div>
          </Panel>
        </div>

        <div className="admin-bottom-grid">
          <Panel title="热门城市数据量" subtitle="按地点覆盖数量排序">
            <div className="admin-ranking">{data.cityRanking.map((city, index) => <div key={city.id}><b>{String(index + 1).padStart(2, '0')}</b><span><strong>{city.name}</strong><small>{city.province || '中国'}</small></span><div><i style={{ width: `${Math.max(8, city.places / Math.max(1, data.cityRanking[0]?.places || 1) * 100)}%` }} /></div><em>{city.places}</em></div>)}</div>
          </Panel>
          <Panel title="数据质量提醒" subtitle="直接进入地点库定位问题">
            <div className="admin-quality-list">
              <button onClick={() => navigate('/admin/locations')}><MapPinned size={18} /><span>缺少坐标</span><b>{data.quality.missingCoordinates}</b></button>
              <button onClick={() => navigate('/admin/locations')}><Images size={18} /><span>缺少地点图片</span><b>{data.quality.missingImages}</b></button>
              <button onClick={() => navigate('/admin/locations')}><CircleAlert size={18} /><span>价格异常</span><b>{data.quality.priceAnomalies}</b></button>
            </div>
          </Panel>
        </div>
      </>}
    </QueryState>
  );
}
