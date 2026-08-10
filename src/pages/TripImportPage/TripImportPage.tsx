import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, LoaderCircle, MapPin, Sparkles } from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';
import { Button } from '../../components/ui/Button';
import { fetchAllPOIs } from '../../api/server';
import { generateGuide } from '../../api/mock/guideGenerator';
import { useGuideStore } from '../../stores/useGuideStore';
import type { POI } from '../../types/poi';

type Candidate = { poi: POI; selected: boolean };

const normalize = (value: string) => value.normalize('NFKC').replace(/[\s·•・，。、“”‘’：:（）()\[\]]/g, '').toLocaleLowerCase('zh-CN');

export const TripImportPage: React.FC = () => {
  const navigate = useNavigate();
  const [source, setSource] = useState('');
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [title, setTitle] = useState('导入的旅行攻略');
  const [days, setDays] = useState(3);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);

  const grouped = useMemo(() => ({
    spot: candidates.filter((item) => item.poi.type === 'spot'),
    restaurant: candidates.filter((item) => item.poi.type === 'restaurant'),
    hotel: candidates.filter((item) => item.poi.type === 'hotel'),
  }), [candidates]);

  const parseCandidates = async (text: string) => {
    const all = await fetchAllPOIs();
    const normalizedText = normalize(text);
    const matches = all.filter((poi) => poi.name.length >= 2 && normalizedText.includes(normalize(poi.name)));
    const unique = [...new Map(matches.map((poi) => [poi.id, poi])).values()].slice(0, 80);
    setCandidates(unique.map((poi) => ({ poi, selected: true })));
    const dayMatch = text.match(/(\d{1,2})\s*天(?:\s*(\d{1,2})\s*夜)?/);
    if (dayMatch) setDays(Math.max(1, Math.min(14, Number(dayMatch[1]))));
    if (!unique.length) setWarnings((current) => [...current, '没有匹配到站内地点。请补充更完整的地点名称，或先前往探索页选择地点。']);
  };

  const analyze = async () => {
    setBusy(true); setWarnings([]); setProgress('正在读取攻略…');
    try {
      const text = source.trim();
      if (!text.trim()) throw new Error('没有读取到可识别的攻略文字');
      setProgress('正在匹配景点、餐馆和住宿…');
      await parseCandidates(text);
    } catch (error) {
      setWarnings([error instanceof Error ? error.message : '攻略识别失败', '请粘贴包含完整地点名称、城市和每天安排的攻略文字。']);
    } finally { setBusy(false); setProgress(''); }
  };

  const createTrip = async () => {
    const selected = candidates.filter((item) => item.selected).map((item) => item.poi);
    if (!selected.length) return;
    const cityCounts = new Map<string, number>();
    selected.forEach((poi) => cityCounts.set(poi.cityId, (cityCounts.get(poi.cityId) || 0) + 1));
    const cityId = [...cityCounts.entries()].sort((a, b) => b[1] - a[1])[0][0];
    setBusy(true); setProgress('正在生成合理的每日路线…');
    try {
      const guide = await generateGuide({ cityId, days, budgetLevel: 'economy', interests: [], selectedPoiIds: selected.filter((poi) => poi.cityId === cityId).map((poi) => poi.id) });
      guide.title = title.trim() || `${guide.cityName}${days}天行程`;
      guide.version = 1;
      guide.updatedAt = new Date().toISOString();
      useGuideStore.getState().setGeneratedGuide(guide);
      useGuideStore.getState().saveCurrentGuide();
      navigate(`/trips/${guide.id}`);
    } finally { setBusy(false); setProgress(''); }
  };

  return <PageContainer><Header showBack title="智能导入攻略" /><div className="pt-20 pb-24">
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl">
      <div className="flex items-center gap-2 text-sm font-semibold text-white"><span className="grid h-9 w-9 place-items-center rounded-xl bg-primary text-white"><FileText size={17} /></span>粘贴攻略文字</div>
      <textarea value={source} onChange={(event) => setSource(event.target.value)} rows={8} placeholder="粘贴行程攻略、地点清单或每天安排…" className="mt-4 w-full resize-none rounded-xl border border-white/10 bg-black/25 p-3 text-sm text-white outline-none placeholder:text-white/30" />
      <Button className="mt-4 w-full" onClick={analyze} disabled={busy || !source.trim()}>{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} />}{progress || '开始识别'}</Button>
      {warnings.map((warning) => <p key={warning} className="mt-2 text-xs text-amber-200">{warning}</p>)}
    </div>

    {candidates.length === 0 && <section className="mt-5 rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xl">
      <div>
        <h2 className="font-bold text-white">如何使用</h2>
        <p className="mt-1 text-xs leading-5 text-white/45">选择一种导入方式，识别后先核对地点，再生成可编辑的每日行程。</p>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        {[
          { title: '1. 复制攻略', description: '复制包含城市、地点名称、每天安排和行程天数的攻略文字。' },
          { title: '2. 粘贴并识别', description: '将文字粘贴到上方输入框，然后点击“开始识别”。' },
          { title: '3. 核对后生成', description: '取消错误地点，调整行程名称和天数，再生成每日路线。' },
        ].map((item) => <div key={item.title} className="rounded-xl border border-white/10 bg-black/15 p-4">
          <p className="text-sm font-semibold text-white">{item.title}</p>
          <p className="mt-2 text-xs leading-5 text-white/45">{item.description}</p>
        </div>)}
      </div>
      <div className="mt-4 rounded-xl border border-cyan-300/15 bg-cyan-300/[0.06] px-4 py-3 text-xs leading-5 text-cyan-100/70">
        识别完成后可以取消错误地点、调整行程名称和天数。生成后的景点、三餐与住宿仍可在行程详情中继续编辑。
      </div>
    </section>}

    {candidates.length > 0 && <div className="mt-5 space-y-4">
      <div className="rounded-2xl border border-white/10 bg-white/5 p-4"><label className="text-xs text-white/45">行程名称</label><input value={title} onChange={(event) => setTitle(event.target.value)} className="mt-1 w-full bg-transparent font-bold text-white outline-none" /><div className="mt-3 flex items-center gap-3"><label className="text-xs text-white/45">天数</label><input type="number" min={1} max={14} value={days} onChange={(event) => setDays(Math.max(1, Math.min(14, Number(event.target.value))))} className="w-20 rounded-lg bg-white/10 px-2 py-1 text-white outline-none" /><span className="text-xs text-white/35">已识别 {candidates.length} 个地点</span></div></div>
      {(['spot', 'restaurant', 'hotel'] as const).map((type) => grouped[type].length > 0 && <section key={type}><h2 className="mb-2 font-bold text-white">{{ spot: '景点', restaurant: '餐饮', hotel: '酒店/民宿' }[type]} · {grouped[type].length}</h2><div className="space-y-2">{grouped[type].map((item) => <label key={item.poi.id} className={`flex cursor-pointer items-center gap-3 rounded-xl border p-3 ${item.selected ? 'border-primary/40 bg-primary/10' : 'border-white/10 bg-white/5 opacity-60'}`}><input type="checkbox" checked={item.selected} onChange={() => setCandidates((current) => current.map((candidate) => candidate.poi.id === item.poi.id ? { ...candidate, selected: !candidate.selected } : candidate))} /><MapPin size={16} className="text-cyan-300" /><span className="min-w-0 flex-1 truncate text-sm text-white">{item.poi.name}</span><span className="text-xs text-white/35">{item.poi.address}</span></label>)}</div></section>)}
      <Button className="w-full" onClick={createTrip} disabled={busy || !candidates.some((item) => item.selected)}>{busy ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} />}{progress || '确认地点并生成行程'}</Button>
    </div>}
  </div></PageContainer>;
};
