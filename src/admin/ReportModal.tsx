import { useQuery } from '@tanstack/react-query';
import { Check, Download, FileBarChart, LoaderCircle, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { adminApi } from './api';

type ReportRange = 'today' | '7days' | '30days';

export function ReportModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState(`旅行攻略运营报告-${new Date().toLocaleDateString('zh-CN')}`);
  const [range, setRange] = useState<ReportRange>('7days');
  const [sections, setSections] = useState({ overview: true, quality: true, moderation: true, cities: true });
  const [downloaded, setDownloaded] = useState(false);
  const query = useQuery({ queryKey: ['admin', 'overview', 'report'], queryFn: adminApi.overview });
  const data = query.data;
  const rangeText = { today: '今日', '7days': '最近 7 天', '30days': '最近 30 天' }[range];
  const selectedCount = Object.values(sections).filter(Boolean).length;

  const report = useMemo(() => {
    if (!data) return '';
    const lines = [name, `生成时间：${new Date().toLocaleString('zh-CN')}`, `统计周期：${rangeText}`, ''];
    if (sections.overview) lines.push('【核心指标】', `注册用户：${data.metrics.users}`, `用户行程：${data.metrics.trips}`, `覆盖城市：${data.metrics.cities}`, `地点总数：${data.metrics.places}`, '');
    if (sections.quality) lines.push('【数据质量】', `缺少坐标：${data.quality.missingCoordinates}`, `缺少图片：${data.quality.missingImages}`, `价格异常：${data.quality.priceAnomalies}`, '');
    if (sections.moderation) lines.push('【内容审核】', `待审核评论：${data.moderation.comments}`, `待审核图片：${data.moderation.photos}`, '');
    if (sections.cities) lines.push('【热门城市】', ...data.cityRanking.map((city, index) => `${index + 1}. ${city.name}：${city.places} 个地点`), '');
    lines.push('本报告由旅迹管理台根据当前数据库实时生成。');
    return lines.join('\n');
  }, [data, name, rangeText, sections]);

  const toggleSection = (key: keyof typeof sections) => setSections((current) => ({ ...current, [key]: !current[key] }));
  const download = () => {
    if (!report) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\uFEFF${report}`], { type: 'text/plain;charset=utf-8' }));
    link.download = `${name.replace(/[\\/:*?"<>|]/g, '-')}.txt`;
    link.click();
    URL.revokeObjectURL(link.href);
    setDownloaded(true);
  };

  return <div className="admin-modal-backdrop" onClick={onClose}>
    <div className="admin-report-modal" role="dialog" aria-modal="true" aria-labelledby="report-title" onClick={(event) => event.stopPropagation()}>
      <header><div><span><FileBarChart size={21} /></span><div><h2 id="report-title">新建运营报告</h2><p>选择报告范围并生成当前平台运营快照</p></div></div><button onClick={onClose} aria-label="关闭"><X size={19} /></button></header>
      {query.isLoading ? <div className="admin-report-loading"><LoaderCircle size={26} /><p>正在读取实时运营数据…</p></div> : query.error ? <div className="admin-inline-error">{(query.error as Error).message}</div> : <div className="admin-report-body">
        <section className="admin-report-settings">
          <label><span>报告名称</span><input value={name} onChange={(event) => setName(event.target.value)} maxLength={80} /></label>
          <fieldset><legend>统计周期</legend><div className="admin-report-range">{([['today', '今日'], ['7days', '最近 7 天'], ['30days', '最近 30 天']] as const).map(([value, label]) => <button type="button" key={value} className={range === value ? 'active' : ''} onClick={() => setRange(value)}>{label}</button>)}</div></fieldset>
          <fieldset><legend>包含内容</legend><div className="admin-report-options"><label><input type="checkbox" checked={sections.overview} onChange={() => toggleSection('overview')} /><span><b>核心指标</b><small>用户、行程、城市和地点</small></span></label><label><input type="checkbox" checked={sections.quality} onChange={() => toggleSection('quality')} /><span><b>数据质量</b><small>坐标、图片和价格异常</small></span></label><label><input type="checkbox" checked={sections.moderation} onChange={() => toggleSection('moderation')} /><span><b>内容审核</b><small>评论与游客图片待办</small></span></label><label><input type="checkbox" checked={sections.cities} onChange={() => toggleSection('cities')} /><span><b>热门城市</b><small>地点覆盖量排行榜</small></span></label></div></fieldset>
        </section>
        <section className="admin-report-preview"><div><h3>报告预览</h3><span>{rangeText} · {selectedCount} 个模块</span></div><pre>{report || '请至少选择一个报告模块'}</pre></section>
      </div>}
      <footer><span>{downloaded ? <><Check size={15} />报告已下载</> : '报告根据当前数据库实时生成'}</span><div><button className="admin-button secondary" onClick={onClose}>取消</button><button className="admin-button primary" disabled={!report || !name.trim() || selectedCount === 0} onClick={download}><Download size={16} />生成并下载</button></div></footer>
    </div>
  </div>;
}
