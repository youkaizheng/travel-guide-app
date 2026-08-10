import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, Send } from 'lucide-react';
import { apiUrl } from '../../api/config';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [previewUrl, setPreviewUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setMessage('');
    setPreviewUrl('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('请输入有效的注册邮箱');
      return;
    }
    setLoading(true);
    try {
      const response = await fetch(apiUrl('/auth/forgot-password'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || '申请失败，请稍后重试');
      setMessage(payload.message || '如果该邮箱已注册，密码重置链接将发送到你的邮箱。');
      setPreviewUrl(payload.previewUrl || '');
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : '申请失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative z-10 flex min-h-screen items-center justify-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-black/45 p-6 shadow-2xl backdrop-blur-xl">
        <Link to="/auth" className="mb-6 inline-flex items-center gap-1 text-sm text-white/50 hover:text-white">
          <ArrowLeft size={16} />返回登录
        </Link>
        <h1 className="text-2xl font-bold text-white">忘记密码</h1>
        <p className="mt-2 text-sm text-white/50">输入注册邮箱，我们会发送一个 30 分钟内有效的一次性重置链接。</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <label className="relative block">
            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-white/35" size={18} />
            <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="注册邮箱" className="w-full rounded-xl border border-white/10 bg-white/5 py-3.5 pl-12 pr-4 text-white outline-none focus:border-purple-400/60" />
          </label>
          {error && <p className="rounded-xl border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}
          {message && <p className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">{message}</p>}
          {previewUrl && <a href={previewUrl} className="block rounded-xl border border-cyan-400/20 bg-cyan-500/10 px-4 py-3 text-sm text-cyan-200 underline">本地预览：打开密码重置链接</a>}
          <button disabled={loading} className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-500 to-cyan-500 py-3.5 font-medium text-white disabled:opacity-50">
            <Send size={17} />{loading ? '正在提交…' : '发送重置链接'}
          </button>
        </form>
      </div>
    </div>
  );
};
