import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, Check, ChevronRight, Clock3, Image, MapPin, MessageSquareText, ShieldCheck, ShieldX, Sparkles, Star, UserRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { adminApi } from '../api';
import { AdminPageHeader, EmptyState, QueryState } from '../components';
import type { ModerationItem } from '../types';

const statusText = { pending: '待审核', approved: '已通过', rejected: '已拒绝', blocked: '已屏蔽' } as const;

export function ModerationPage() {
  const client = useQueryClient();
  const [status, setStatus] = useState('pending');
  const [selected, setSelected] = useState<ModerationItem | null>(null);
  const query = useQuery({ queryKey: ['admin', 'moderation', status], queryFn: () => adminApi.moderation(status) });
  useEffect(() => {
    if (!selected || !query.data?.items.some((item) => item.id === selected.id)) setSelected(query.data?.items[0] || null);
  }, [query.data?.items, selected]);
  const mutation = useMutation({
    mutationFn: ({ item, action }: { item: ModerationItem; action: 'approve' | 'reject' | 'block' }) => adminApi.moderate(item, action),
    onSuccess: () => {
      setSelected(null);
      void client.invalidateQueries({ queryKey: ['admin', 'moderation'] });
      void client.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
  const items = query.data?.items || [];
  const confidence = selected ? Math.max(0, 100 - Number(selected.riskScore || 0)) : 0;
  const decisionText = selected?.kind === 'comment'
    ? selected.moderationReasons?.length
      ? `转人工原因：${selected.moderationReasons.join('、')}。`
      : selected.moderationStatus === 'approved' && selected.moderationMethod === 'automatic'
        ? '系统未发现敏感词、外链、联系方式或异常刷屏，已自动通过。'
        : '未发现明显风险，请结合语义进行人工确认。'
    : '图片需要人工确认其与地点的相关性和内容安全。';

  return (
    <QueryState loading={query.isLoading} error={query.error as Error | null} onRetry={() => void query.refetch()}>
      <AdminPageHeader eyebrow="CONTENT AUDIT" title="评论与图片审核" description="核验游客评价、地点图片和风险内容" actions={<div className="admin-live-badge"><i />实时审核队列</div>} />
      <div className="admin-moderation-stats"><div><Clock3 size={18} /><span>待审核</span><b>{status === 'pending' ? query.data?.total || 0 : '—'}</b></div><div><MessageSquareText size={18} /><span>当前类型</span><b>{selected?.kind === 'comment' ? '评论' : selected?.kind === 'photo' ? '图片' : '—'}</b></div><div><Sparkles size={18} /><span>辅助判断</span><b>已开启</b></div></div>
      <div className="admin-moderation-layout">
        <aside className="admin-review-queue">
          <div className="admin-review-tabs">{(['pending', 'approved', 'rejected', 'all'] as const).map((item) => <button key={item} className={status === item ? 'active' : ''} onClick={() => { setStatus(item); setSelected(null); }}>{item === 'all' ? '全部' : statusText[item]}</button>)}</div>
          <div className="admin-review-list">{items.length === 0 ? <EmptyState title="队列为空" description="当前没有需要处理的内容" /> : items.map((item) => <button key={`${item.kind}-${item.id}`} className={selected?.id === item.id ? 'active' : ''} onClick={() => setSelected(item)}><span className="admin-review-avatar">{item.userAvatar || '🧭'}</span><div><strong>@{item.username}</strong><small>{item.place?.name || '未知地点'} · {new Date(item.createdAt).toLocaleDateString('zh-CN')}</small><p>{item.kind === 'comment' ? item.content : '游客上传了一张地点图片'}</p><em className={`admin-badge ${item.kind === 'photo' ? 'purple' : 'orange'}`}>{item.kind === 'photo' ? '图片' : '评论'}</em></div><ChevronRight size={15} /></button>)}</div>
        </aside>

        <section className="admin-review-preview">
          {!selected ? <EmptyState title="选择一条审核内容" description="从左侧队列中选择评论或图片" /> : <>
            <header><div className="admin-review-author"><span>{selected.userAvatar || '🧭'}</span><div><strong>@{selected.username}</strong><small>用户 ID：{selected.userId}</small></div></div><span className={`admin-status ${selected.moderationStatus === 'approved' ? 'active' : selected.moderationStatus === 'pending' ? 'restricted' : 'banned'}`}>{statusText[selected.moderationStatus]}</span></header>
            <div className="admin-review-content">
              {selected.imageData && <div className="admin-review-image"><img src={selected.imageData} alt={`${selected.place?.name || '地点'}的游客上传图片`} /><span><Image size={15} />游客原图</span></div>}
              {selected.content && <div className="admin-review-text"><div>{Array.from({ length: selected.rating || 0 }, (_, index) => <Star key={index} size={16} fill="currentColor" />)}</div><p>“{selected.content}”</p></div>}
              <div className="admin-review-meta"><span><MapPin size={15} />{selected.place?.name || '地点信息缺失'}</span><span><Clock3 size={15} />{new Date(selected.createdAt).toLocaleString('zh-CN')}</span></div>
            </div>
            {mutation.error && <div className="admin-inline-error">{(mutation.error as Error).message}</div>}
            <footer><button disabled={mutation.isPending} onClick={() => mutation.mutate({ item: selected, action: 'block' })} className="admin-button secondary"><Ban size={16} />屏蔽</button><button disabled={mutation.isPending} onClick={() => mutation.mutate({ item: selected, action: 'reject' })} className="admin-button danger"><ShieldX size={16} />拒绝</button><button disabled={mutation.isPending} onClick={() => mutation.mutate({ item: selected, action: 'approve' })} className="admin-button success"><Check size={17} />通过审核</button></footer>
          </>}
        </section>

        <aside className="admin-review-context">
          <section><h3><Sparkles size={16} />智能辅助判断</h3><div className="admin-confidence"><span>内容可信度</span><b>{confidence}%</b><i><em style={{ width: `${confidence}%` }} /></i></div><p>{selected ? decisionText : '选择内容后显示辅助判断。'}</p>{selected?.moderationMethod === 'automatic' && <span className="admin-auto-approved"><Check size={13} />规则自动通过</span>}</section>
          <section><h3><UserRound size={16} />用户信任信息</h3><dl><div><dt>用户</dt><dd>{selected?.username || '—'}</dd></div><div><dt>贡献类型</dt><dd>{selected?.kind === 'photo' ? '游客图片' : selected?.kind === 'comment' ? '地点评论' : '—'}</dd></div><div><dt>风险等级</dt><dd><span className="admin-status active">低风险</span></dd></div></dl></section>
          <section><h3><MapPin size={16} />地点上下文</h3><strong>{selected?.place?.name || '暂无地点'}</strong><p>{selected?.place?.address || '地址信息待补充'}</p><button className="admin-button secondary"><MapPin size={15} />查看地点资料</button></section>
          <section className="admin-rules-card"><ShieldCheck size={18} /><div><strong>自动审核规则已启用</strong><p>低风险评论自动通过；疑难评论进入人工队列；拒绝与屏蔽内容不会在前台显示。</p></div></section>
        </aside>
      </div>
    </QueryState>
  );
}
