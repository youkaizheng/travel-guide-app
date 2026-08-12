import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ban, CalendarDays, Download, Footprints, Search, ShieldAlert, UserCheck, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { adminApi } from '../api';
import { AdminPageHeader, EmptyState, MetricCard, QueryState } from '../components';
import type { AdminUser, AdminUserStatus } from '../types';

const statusText: Record<AdminUserStatus, string> = { active: '正常', restricted: '受限', banned: '已封禁' };

export function UsersPage() {
  const client = useQueryClient();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [pendingStatus, setPendingStatus] = useState<AdminUserStatus | null>(null);
  const query = useQuery({ queryKey: ['admin', 'users', search, status], queryFn: () => adminApi.users(search, status) });
  const mutation = useMutation({
    mutationFn: ({ userId, nextStatus }: { userId: number; nextStatus: AdminUserStatus }) => adminApi.updateUser(userId, nextStatus),
    onSuccess: ({ user }) => {
      setSelected((current) => current ? { ...current, ...user } : null);
      setPendingStatus(null);
      void client.invalidateQueries({ queryKey: ['admin', 'users'] });
      void client.invalidateQueries({ queryKey: ['admin', 'overview'] });
    },
  });
  const users = query.data?.users || [];
  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter((item) => item.status === 'active').length,
    restricted: users.filter((item) => item.status === 'restricted').length,
    banned: users.filter((item) => item.status === 'banned').length,
  }), [users]);

  const exportUsers = () => {
    const header = ['ID', '用户名', '邮箱', '状态', '行程', '足迹', '贡献'];
    const rows = users.map((item) => [item.id, item.username, item.email, statusText[item.status], item.tripCount, item.footprints, item.contributions]);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([`\uFEFF${[header, ...rows].map((row) => row.join(',')).join('\n')}`], { type: 'text/csv;charset=utf-8' }));
    link.download = '用户数据.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return (
    <QueryState loading={query.isLoading} error={query.error as Error | null} onRetry={() => void query.refetch()}>
      <AdminPageHeader eyebrow="USER MANAGEMENT" title="用户管理" description="管理账号状态、同步数据和用户贡献" actions={<button className="admin-button secondary" onClick={exportUsers}><Download size={16} />导出用户</button>} />
      <div className="admin-metrics-grid four">
        <MetricCard label="用户总数" value={stats.total} note="当前筛选结果" icon={Users} tone="cyan" />
        <MetricCard label="正常账号" value={stats.active} note="可以正常使用" icon={UserCheck} tone="green" />
        <MetricCard label="受限账号" value={stats.restricted} note="需要人工复核" icon={ShieldAlert} tone="orange" />
        <MetricCard label="已封禁" value={stats.banned} note="禁止登录平台" icon={Ban} tone="red" />
      </div>

      <section className="admin-panel admin-table-panel">
        <div className="admin-filterbar">
          <label className="admin-search-field"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="搜索用户名或邮箱" /></label>
          <select value={status} onChange={(event) => setStatus(event.target.value)} aria-label="用户状态"><option value="all">全部状态</option><option value="active">正常</option><option value="restricted">受限</option><option value="banned">已封禁</option></select>
          <span className="admin-result-count">共 {query.data?.total || 0} 位用户</span>
        </div>
        {users.length === 0 ? <EmptyState title="没有找到用户" description="调整关键词或状态筛选后重试" /> : <div className="admin-table-wrap"><table className="admin-table">
          <thead><tr><th>用户</th><th>角色</th><th>加入时间</th><th>行程</th><th>足迹</th><th>贡献</th><th>状态</th><th><span className="sr-only">操作</span></th></tr></thead>
          <tbody>{users.map((user) => <tr key={user.id} onClick={() => setSelected(user)} className={selected?.id === user.id ? 'selected' : ''}>
            <td><div className="admin-user-cell"><span>{user.avatar}</span><div><strong>{user.username}</strong><small>{user.email}</small></div></div></td>
            <td><span className={`admin-badge ${user.role === 'admin' ? 'purple' : 'neutral'}`}>{user.role === 'admin' ? '管理员' : '旅行者'}</span></td>
            <td>{user.joinedAt ? new Date(user.joinedAt).toLocaleDateString('zh-CN') : '—'}</td>
            <td>{user.tripCount}</td><td>{user.footprints}</td><td>{user.contributions}</td>
            <td><span className={`admin-status ${user.status}`}>{statusText[user.status]}</span></td>
            <td><button className="admin-text-button" onClick={(event) => { event.stopPropagation(); setSelected(user); }}>查看</button></td>
          </tr>)}</tbody>
        </table></div>}
      </section>

      {selected && <div className="admin-drawer-backdrop" onClick={() => setSelected(null)}><aside className="admin-drawer" onClick={(event) => event.stopPropagation()} aria-label="用户详情">
        <button className="admin-drawer-close" onClick={() => setSelected(null)} aria-label="关闭">×</button>
        <div className="admin-drawer-user"><span>{selected.avatar}</span><div><h2>{selected.username}</h2><p>用户 ID：{selected.id}</p></div></div>
        <div className="admin-detail-tabs"><button className="active">资料</button><button>安全</button><button>同步记录</button></div>
        <dl className="admin-detail-list"><div><dt>邮箱</dt><dd>{selected.email}</dd></div><div><dt>账号角色</dt><dd>{selected.role === 'admin' ? '管理员' : '旅行者'}</dd></div><div><dt>注册时间</dt><dd>{selected.joinedAt ? new Date(selected.joinedAt).toLocaleString('zh-CN') : '暂无记录'}</dd></div><div><dt>最后登录</dt><dd>{selected.lastLoginAt ? new Date(selected.lastLoginAt).toLocaleString('zh-CN') : '暂无记录'}</dd></div></dl>
        <div className="admin-user-stat-grid"><div><CalendarDays size={17} /><b>{selected.tripCount}</b><span>行程</span></div><div><Footprints size={17} /><b>{selected.footprints}</b><span>足迹</span></div><div><Users size={17} /><b>{selected.contributions}</b><span>内容贡献</span></div></div>
        <div className="admin-risk-box"><h3>账号状态</h3><p>当前状态：<span className={`admin-status ${selected.status}`}>{statusText[selected.status]}</span></p><small>限制账号仍可登录，但不能继续贡献内容；封禁后将无法登录。</small></div>
        <div className="admin-drawer-actions"><button onClick={() => setPendingStatus('active')} className="admin-button secondary">恢复正常</button><button onClick={() => setPendingStatus('restricted')} className="admin-button warning">限制账号</button><button onClick={() => setPendingStatus('banned')} className="admin-button danger">封禁账号</button></div>
      </aside></div>}

      {selected && pendingStatus && <div className="admin-modal-backdrop"><div className="admin-confirm-modal" role="dialog" aria-modal="true"><ShieldAlert size={30} /><h2>确认修改账号状态？</h2><p>将“{selected.username}”设置为“{statusText[pendingStatus]}”。该操作会立即保存到服务器。</p>{mutation.error && <div className="admin-inline-error">{(mutation.error as Error).message}</div>}<div><button className="admin-button secondary" onClick={() => setPendingStatus(null)}>取消</button><button disabled={mutation.isPending} className={`admin-button ${pendingStatus === 'banned' ? 'danger' : 'primary'}`} onClick={() => mutation.mutate({ userId: selected.id, nextStatus: pendingStatus })}>{mutation.isPending ? '正在保存…' : '确认修改'}</button></div></div></div>}
    </QueryState>
  );
}
