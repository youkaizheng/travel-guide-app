import React, { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, KeyRound, Lock } from 'lucide-react';
import { apiUrl } from '../../api/config';

export const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!token) return setError('重置链接缺少验证信息，请重新申请');
    if (password.length < 6) return setError('新密码至少需要 6 个字符');
    if (password !== confirmation) return setError('两次输入的新密码不一致');
    setLoading(true);
    try {
      const response = await fetch(apiUrl('/auth/reset-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, newPassword: password }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || '密码重置失败');
      setSuccess(true);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '密码重置失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-black/45 p-6 shadow-2xl backdrop-blur-xl">
        {success ? (
          <div className="text-center">
            <CheckCircle2 size={48} className="mx-auto text-emerald-300" />
            <h1 className="mt-4 text-2xl font-bold text-white">密码重置成功</h1>
            <p className="mt-2 text-sm text-white/50">旧重置链接已经失效，请使用新密码登录。</p>
            <Link to="/auth" className="mt-6 block rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 py-3.5 font-medium text-white">返回登录</Link>
          </div>
        ) : (
          <>
            <KeyRound size={38} className="text-purple-300" />
            <h1 className="mt-4 text-2xl font-bold text-white">设置新密码</h1>
            <p className="mt-2 text-sm text-white/50">链接只能使用一次，提交成功后请重新登录。</p>
            <form onSubmit={submit} className="mt-6 space-y-4">
              {[{ value: password, set: setPassword, placeholder: '新密码' }, { value: confirmation, set: setConfirmation, placeholder: '确认新密码' }].map((field) => (
                <label key={field.placeholder} className="relative block">
                  <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-white/35" size={18} />
                  <input type="password" value={field.value} onChange={(event) => field.set(event.target.value)} placeholder={field.placeholder} className="w-full rounded-xl border border-white/10 bg-white/5 py-3.5 pl-12 pr-4 text-white outline-none focus:border-purple-400/60" />
                </label>
              ))}
              {error && <p className="rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
              <button disabled={loading} className="w-full rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 py-3.5 font-medium text-white disabled:opacity-50">{loading ? '正在重置…' : '确认重置密码'}</button>
            </form>
          </>
        )}
      </div>
    </div>
  );
};
