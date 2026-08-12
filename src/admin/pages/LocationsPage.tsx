import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Building2, CircleDollarSign, Download, FileJson, Hotel, ImageOff, MapPin, Plus, Search, Upload, Utensils } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { adminApi } from '../api';
import { AdminPageHeader, EmptyState, QueryState } from '../components';
import type { AdminPlace, AdminPlaceType, BulkImportResult } from '../types';

const typeText: Record<AdminPlaceType, string> = { spot: '景点', restaurant: '餐饮', hotel: '住宿' };
const typeIcon = { spot: MapPin, restaurant: Utensils, hotel: Hotel };
const emptyPlace = (cityId = ''): Partial<AdminPlace> => ({ cityId, type: 'spot', name: '', address: '', description: '', price: 0, rating: 0, latitude: undefined, longitude: undefined, hours: '', image: '', adminStatus: 'active' });

const parseCsvLine = (line: string) => {
  const values: string[] = [];
  let current = '';
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const character = line[index];
    if (character === '"' && line[index + 1] === '"') { current += '"'; index += 1; }
    else if (character === '"') quoted = !quoted;
    else if (character === ',' && !quoted) { values.push(current.trim()); current = ''; }
    else current += character;
  }
  values.push(current.trim());
  return values;
};

const parseImportFile = async (file: File): Promise<Array<Record<string, unknown>>> => {
  const text = (await file.text()).replace(/^\uFEFF/, '').trim();
  if (!text) throw new Error('文件内容为空');
  if (file.name.toLowerCase().endsWith('.json')) {
    const parsed = JSON.parse(text);
    const rows = Array.isArray(parsed) ? parsed : parsed.items;
    if (!Array.isArray(rows)) throw new Error('JSON 应为数组，或包含 items 数组');
    return rows;
  }
  const lines = text.split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) throw new Error('CSV 至少需要表头和一行数据');
  const headers = parseCsvLine(lines[0]);
  const required = ['cityId', 'type', 'name'];
  if (required.some((key) => !headers.includes(key))) throw new Error('CSV 表头必须包含 cityId、type、name');
  return lines.slice(1).map((line) => Object.fromEntries(headers.map((header, index) => [header, parseCsvLine(line)[index] || ''])));
};

export function LocationsPage() {
  const client = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [cityId, setCityId] = useState('');
  const [type, setType] = useState<'all' | AdminPlaceType>('all');
  const [search, setSearch] = useState('');
  const [citySearch, setCitySearch] = useState('');
  const [selected, setSelected] = useState<AdminPlace | null>(null);
  const [drawerMode, setDrawerMode] = useState<'edit' | 'create' | null>(null);
  const [draft, setDraft] = useState<Partial<AdminPlace>>(emptyPlace());
  const [importRows, setImportRows] = useState<Array<Record<string, unknown>>>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState('');
  const [importMode, setImportMode] = useState<'skip' | 'update'>('skip');
  const [importOpen, setImportOpen] = useState(false);
  const [importResult, setImportResult] = useState<BulkImportResult | null>(null);
  const query = useQuery({ queryKey: ['admin', 'locations', cityId, type, search], queryFn: () => adminApi.locations(cityId, type, search) });
  useEffect(() => { if (!cityId && query.data?.cities[0]) setCityId(query.data.cities[0].id); }, [cityId, query.data?.cities]);
  const invalidate = () => Promise.all([client.invalidateQueries({ queryKey: ['admin', 'locations'] }), client.invalidateQueries({ queryKey: ['admin', 'overview'] })]);
  const updateMutation = useMutation({ mutationFn: () => adminApi.updatePlace(selected!.type, selected!.id, draft), onSuccess: async () => { await invalidate(); setDrawerMode(null); setSelected(null); } });
  const createMutation = useMutation({ mutationFn: () => adminApi.createPlace(draft as Partial<AdminPlace> & Pick<AdminPlace, 'cityId' | 'name' | 'type'>), onSuccess: async () => { await invalidate(); setDrawerMode(null); } });
  const importMutation = useMutation({ mutationFn: () => adminApi.bulkImportPlaces(importRows, importMode), onSuccess: async (result) => { setImportResult(result); await invalidate(); } });
  const cities = query.data?.cities || [];
  const filteredCities = cities.filter((city) => !citySearch.trim() || `${city.name}${city.province || ''}${city.id}`.toLowerCase().includes(citySearch.trim().toLowerCase()));
  const places = query.data?.places || [];
  const selectedCity = cities.find((city) => city.id === cityId);
  const quality = useMemo(() => ({ images: places.filter((item) => !item.image).length, coordinates: places.filter((item) => !item.latitude || !item.longitude).length, price: places.filter((item) => Number(item.price) < 0 || Number(item.price) > 10000).length }), [places]);
  const openCreate = () => { setSelected(null); setDraft(emptyPlace(cityId)); setDrawerMode('create'); };
  const openEdit = (place: AdminPlace) => { setSelected(place); setDraft({ ...place, image: place.image || place.images?.[0] || '', hours: place.hours || place.openingHours || '' }); setDrawerMode('edit'); };
  const downloadTemplate = () => {
    const content = 'cityId,type,name,address,description,price,rating,latitude,longitude,hours,image\nbeijing,spot,示例景点,北京市示例地址,地点简介,0,0,39.9,116.4,09:00-18:00,https://example.com/image.jpg\n';
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8-sig' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = '地点批量导入模板.csv'; anchor.click(); URL.revokeObjectURL(url);
  };
  const chooseFile = async (file?: File) => {
    if (!file) return;
    setImportError(''); setImportResult(null);
    try { const rows = await parseImportFile(file); if (rows.length > 500) throw new Error('单次最多导入 500 条'); setImportRows(rows); setImportFileName(file.name); }
    catch (error) { setImportRows([]); setImportFileName(file.name); setImportError(error instanceof Error ? error.message : '文件解析失败'); }
  };

  return <QueryState loading={query.isLoading && !query.data} error={query.error as Error | null} onRetry={() => void query.refetch()}>
    <AdminPageHeader eyebrow="CITIES & LOCATIONS" title="城市与地点管理" description="维护全国景点、餐厅、酒店和民宿的数据质量" actions={<><button className="admin-button secondary" onClick={() => { setImportOpen(true); setImportResult(null); }}><Download size={16} />批量导入</button><button className="admin-button primary" onClick={openCreate}><Plus size={16} />新增地点</button></>} />
    <div className="admin-quality-banner"><AlertTriangle size={18} /><strong>数据质量提醒</strong><button><ImageOff size={15} />缺少图片 {quality.images}</button><button><MapPin size={15} />缺少坐标 {quality.coordinates}</button><button><CircleDollarSign size={15} />价格异常 {quality.price}</button></div>
    <div className="admin-location-layout">
      <aside className="admin-city-panel"><label className="admin-search-field"><Search size={15} /><input value={citySearch} onChange={(event) => setCitySearch(event.target.value)} placeholder="搜索城市" /></label><div className="admin-city-list">{filteredCities.map((city) => { const total = city.counts.spot + city.counts.restaurant + city.counts.hotel; return <button key={city.id} className={city.id === cityId ? 'active' : ''} onClick={() => setCityId(city.id)}><div><strong>{city.name}</strong><span>{city.province || '中国'}</span></div><em>{total}</em><i style={{ width: `${Math.min(100, total / 12)}%` }} /></button>; })}</div></aside>
      <section className="admin-panel admin-location-content"><div className="admin-location-title"><div><h2>{selectedCity?.name || '全部城市'}</h2><p>{selectedCity ? `${selectedCity.counts.spot} 个景点 · ${selectedCity.counts.restaurant} 家餐厅 · ${selectedCity.counts.hotel} 个住宿` : '地点数据库'}</p></div></div><div className="admin-filterbar"><label className="admin-search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索地点名称或地址" /></label><select value={type} onChange={(event) => setType(event.target.value as 'all' | AdminPlaceType)}><option value="all">全部类型</option><option value="spot">景点</option><option value="restaurant">餐饮</option><option value="hotel">住宿</option></select><span className="admin-result-count">共 {query.data?.total || 0} 个地点</span></div>
        {places.length === 0 ? <EmptyState title="当前城市暂无地点" description="可以新增地点或切换其他城市" /> : <div className="admin-table-wrap"><table className="admin-table locations"><thead><tr><th>地点</th><th>类型</th><th>评分/价格</th><th>坐标</th><th>图库/评论</th><th>质量分</th><th>状态</th><th /></tr></thead><tbody>{places.map((place) => { const Icon = typeIcon[place.type]; return <tr key={`${place.type}-${place.id}`} onClick={() => openEdit(place)}><td><div className="admin-place-cell">{place.image ? <img src={place.image} alt="" /> : <span><ImageOff size={17} /></span>}<div><strong>{place.name}</strong><small>{place.address || '地址待补充'}</small></div></div></td><td><span className={`admin-badge ${place.type}`}><Icon size={13} />{typeText[place.type]}</span></td><td><strong>{place.rating ? `★ ${place.rating}` : '暂无评分'}</strong><small className="admin-cell-sub">¥{place.price ?? 0}</small></td><td>{place.latitude && place.longitude ? <span className="admin-status active">完整</span> : <span className="admin-status restricted">缺失</span>}</td><td>{place.photoCount} / {place.commentCount}</td><td><span className={`admin-quality-score ${place.qualityScore >= 80 ? 'good' : place.qualityScore >= 60 ? 'medium' : 'bad'}`}>{place.qualityScore}</span></td><td><span className={`admin-status ${place.adminStatus === 'active' ? 'active' : 'banned'}`}>{place.adminStatus === 'active' ? '上线' : '下线'}</span></td><td><button className="admin-text-button">编辑</button></td></tr>; })}</tbody></table></div>}
      </section>
    </div>

    {drawerMode && <div className="admin-drawer-backdrop" onClick={() => setDrawerMode(null)}><aside className="admin-drawer wide" onClick={(event) => event.stopPropagation()}><button className="admin-drawer-close" onClick={() => setDrawerMode(null)}>×</button><div className="admin-drawer-heading"><span><Building2 size={21} /></span><div><h2>{drawerMode === 'create' ? '新增地点' : '编辑地点'}</h2><p>{drawerMode === 'create' ? '补充完整信息后保存到地点数据库' : `${selected ? typeText[selected.type] : ''} · ${selected?.id}`}</p></div></div>
      <div className="admin-form-grid"><label><span>所属城市 *</span><select disabled={drawerMode === 'edit'} value={draft.cityId || ''} onChange={(event) => setDraft({ ...draft, cityId: event.target.value })}>{cities.map((city) => <option key={city.id} value={city.id}>{city.name} · {city.province}</option>)}</select></label><label><span>地点类型 *</span><select disabled={drawerMode === 'edit'} value={draft.type || 'spot'} onChange={(event) => setDraft({ ...draft, type: event.target.value as AdminPlaceType })}><option value="spot">景点</option><option value="restaurant">餐饮</option><option value="hotel">住宿</option></select></label><label className="full"><span>地点名称 *</span><input value={draft.name || ''} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></label><label><span>参考价格</span><input type="number" min={0} max={10000} value={draft.price ?? 0} onChange={(event) => setDraft({ ...draft, price: Number(event.target.value) })} /></label><label><span>评分</span><input type="number" min={0} max={5} step="0.1" value={draft.rating ?? 0} onChange={(event) => setDraft({ ...draft, rating: Number(event.target.value) })} /></label><label className="full"><span>详细地址</span><input value={draft.address || ''} onChange={(event) => setDraft({ ...draft, address: event.target.value })} /></label><label className="full"><span>地点介绍</span><textarea value={draft.description || ''} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label><label><span>纬度</span><input type="number" step="any" value={draft.latitude ?? ''} onChange={(event) => setDraft({ ...draft, latitude: event.target.value === '' ? undefined : Number(event.target.value) })} /></label><label><span>经度</span><input type="number" step="any" value={draft.longitude ?? ''} onChange={(event) => setDraft({ ...draft, longitude: event.target.value === '' ? undefined : Number(event.target.value) })} /></label><label className="full"><span>营业时间</span><input value={draft.hours || ''} onChange={(event) => setDraft({ ...draft, hours: event.target.value, openingHours: event.target.value })} placeholder="例如 09:00–18:00" /></label><label className="full"><span>HTTPS 图片地址</span><input value={draft.image || ''} onChange={(event) => setDraft({ ...draft, image: event.target.value, images: event.target.value ? [event.target.value] : [] })} /></label><label><span>上线状态</span><select value={draft.adminStatus || 'active'} onChange={(event) => setDraft({ ...draft, adminStatus: event.target.value as 'active' | 'offline' })}><option value="active">正常上线</option><option value="offline">暂时下线</option></select></label></div>
      {(updateMutation.error || createMutation.error) && <div className="admin-inline-error">{((updateMutation.error || createMutation.error) as Error).message}</div>}<div className="admin-drawer-actions"><button className="admin-button secondary" onClick={() => setDrawerMode(null)}>取消</button><button className="admin-button primary" disabled={!draft.cityId || !draft.name?.trim() || updateMutation.isPending || createMutation.isPending} onClick={() => drawerMode === 'create' ? createMutation.mutate() : updateMutation.mutate()}>{updateMutation.isPending || createMutation.isPending ? '正在保存…' : '保存地点'}</button></div></aside></div>}

    {importOpen && <div className="admin-modal-backdrop" onClick={() => setImportOpen(false)}><div className="admin-import-modal" onClick={(event) => event.stopPropagation()}><header><span><FileJson size={22} /></span><div><h2>批量导入地点</h2><p>支持 CSV 和 JSON，单次最多 500 条</p></div><button onClick={() => setImportOpen(false)}>×</button></header><section><div className="admin-import-help"><b>必填字段</b><code>cityId, type, name</code><span>类型只支持 spot、restaurant、hotel；坐标、价格、评分和图片地址会在导入前校验。</span></div><div className="admin-import-actions"><button className="admin-button secondary" onClick={downloadTemplate}><Download size={15} />下载 CSV 模板</button><input ref={fileRef} type="file" hidden accept=".csv,.json,text/csv,application/json" onChange={(event) => void chooseFile(event.target.files?.[0])} /><button className="admin-button primary" onClick={() => fileRef.current?.click()}><Upload size={15} />选择文件</button></div>{importFileName && <div className="admin-import-file"><strong>{importFileName}</strong><span>{importRows.length ? `已解析 ${importRows.length} 条数据` : '未发现可导入数据'}</span></div>}<label className="admin-import-mode"><span>遇到同城市、同类型、同名称的地点</span><select value={importMode} onChange={(event) => setImportMode(event.target.value as 'skip' | 'update')}><option value="skip">跳过重复地点</option><option value="update">使用导入数据更新</option></select></label>{importError && <div className="admin-inline-error">{importError}</div>}{importMutation.error && <div className="admin-inline-error">{(importMutation.error as Error).message}</div>}{importResult && <div className="admin-import-result"><b>导入完成</b><span>新增 {importResult.created} · 更新 {importResult.updated} · 跳过 {importResult.skipped} · 失败 {importResult.failed}</span>{importResult.errors.length > 0 && <ul>{importResult.errors.map((error) => <li key={error}>{error}</li>)}</ul>}</div>}</section><footer><button className="admin-button secondary" onClick={() => setImportOpen(false)}>关闭</button><button className="admin-button primary" disabled={!importRows.length || importMutation.isPending} onClick={() => importMutation.mutate()}>{importMutation.isPending ? '正在导入…' : `确认导入 ${importRows.length || 0} 条`}</button></footer></div></div>}
  </QueryState>;
}
