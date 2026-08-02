import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  HelpCircle,
  ChevronDown,
  MessageSquare,
  Mail,
  Send,
  CheckCircle2,
} from 'lucide-react';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';

/* ------------------------------------------------------------------ */
/* FAQ data                                                            */
/* ------------------------------------------------------------------ */

interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

const FAQ_LIST: FaqItem[] = [
  {
    id: 'faq-create',
    question: '如何创建一份旅行攻略？',
    answer:
      '在首页点击「生成攻略」或选择目标城市后，依次设置出行天数、预算与兴趣偏好，系统会根据你的偏好智能推荐景点、餐饮与住宿，并自动生成逐日行程安排。',
  },
  {
    id: 'faq-save',
    question: '生成的攻略可以保存吗？',
    answer:
      '可以。在攻略结果页点击右上角的保存按钮，当前行程会被保存到「我的行程」中，你可以在个人中心随时查看已保存的攻略，即使关闭页面也不会丢失。',
  },
  {
    id: 'faq-favorite',
    question: '如何收藏感兴趣的地点？',
    answer:
      '在攻略详情或地点详情页中，点击地点卡片右上角的心形图标即可收藏。所有收藏的地点会汇总在「我的收藏」页面，并按景点、住宿、餐饮分类展示，方便随时查看。',
  },
  {
    id: 'faq-calendar',
    question: '旅行日历有什么用？',
    answer:
      '旅行日历帮助你将已保存的行程按出发日期安排到日历视图中，直观查看未来的出行计划，避免行程冲突，同时便于提前规划交通与住宿预订。',
  },
  {
    id: 'faq-profile',
    question: '如何修改个人信息？',
    answer:
      '进入「我的」页面，点击头像或右上角的编辑按钮，即可修改昵称、更换头像（支持上传图片或选择预设表情）。修改完成后点击保存即可生效。',
  },
  {
    id: 'faq-feedback',
    question: '我提交的反馈会被看到吗？',
    answer:
      '会的。你提交的所有反馈都会被记录并定期查阅，我们会认真倾听每一条建议与问题报告，并据此持续优化产品体验。填写联系方式有助于我们在需要时与你进一步沟通。',
  },
];

/* ------------------------------------------------------------------ */
/* Feedback types                                                     */
/* ------------------------------------------------------------------ */

interface FeedbackType {
  id: string;
  label: string;
  color: string;
}

const FEEDBACK_TYPES: FeedbackType[] = [
  { id: 'feature', label: '功能建议', color: 'from-purple-500 to-indigo-500' },
  { id: 'bug', label: 'Bug反馈', color: 'from-red-500 to-rose-500' },
  { id: 'usage', label: '使用问题', color: 'from-cyan-500 to-blue-500' },
  { id: 'other', label: '其他', color: 'from-amber-500 to-orange-500' },
];

interface FeedbackRecord {
  id: string;
  type: string;
  content: string;
  contact: string;
  createdAt: string;
}

const STORAGE_KEY = 'travel-feedback-list';

/** 开发者联系邮箱 */
const DEVELOPER_EMAIL = 'support@travel-guide.app';

/** 读取已保存的反馈列表，失败时返回空数组 */
const loadFeedback = (): FeedbackRecord[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

/** 追加一条反馈记录到 localStorage */
const saveFeedback = (record: FeedbackRecord): void => {
  try {
    const list = loadFeedback();
    list.push(record);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 忽略写入异常（如隐私模式 / 配额不足）
  }
};

/* ------------------------------------------------------------------ */
/* Component                                                           */
/* ------------------------------------------------------------------ */

export const HelpFeedbackPage: React.FC = () => {
  const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_LIST[0].id);

  const [feedbackType, setFeedbackType] = useState<string>(FEEDBACK_TYPES[0].id);
  const [content, setContent] = useState('');
  const [contact, setContact] = useState('');
  const [showSuccess, setShowSuccess] = useState(false);

  const toggleFaq = (id: string) => {
    setOpenFaqId((prev) => (prev === id ? null : id));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedContent = content.trim();
    if (!trimmedContent) return;

    const record: FeedbackRecord = {
      id: `fb-${Date.now()}`,
      type: feedbackType,
      content: trimmedContent,
      contact: contact.trim(),
      createdAt: new Date().toISOString(),
    };

    saveFeedback(record);

    // 清空表单并显示成功提示
    setContent('');
    setContact('');
    setFeedbackType(FEEDBACK_TYPES[0].id);
    setShowSuccess(true);

    // 3 秒后自动隐藏成功提示
    window.setTimeout(() => setShowSuccess(false), 3000);
  };

  const canSubmit = content.trim().length > 0;

  return (
    <PageContainer>
      <Header showBack title="帮助与反馈" />

      <div className="pt-16 pb-24 space-y-6">
        {/* ---------------- FAQ ---------------- */}
        <section>
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="flex items-center gap-2 mb-3 px-1"
          >
            <HelpCircle size={18} className="text-primary" />
            <h2 className="text-base font-bold text-text-primary">常见问题</h2>
          </motion.div>

          <div className="space-y-2.5">
            {FAQ_LIST.map((faq, i) => {
              const isOpen = openFaqId === faq.id;
              return (
                <motion.div
                  key={faq.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i * 0.05, 0.3) }}
                  className={`bg-white/5 border backdrop-blur-xl rounded-2xl overflow-hidden transition-colors ${
                    isOpen
                      ? 'border-primary/40 shadow-[0_0_24px_rgba(255,107,53,0.12)]'
                      : 'border-white/10'
                  }`}
                >
                  {/* Question row */}
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.99 }}
                    onClick={() => toggleFaq(faq.id)}
                    className="w-full flex items-center justify-between gap-3 px-4 py-3.5 text-left"
                    aria-expanded={isOpen}
                  >
                    <span className="flex-1 text-sm font-medium text-text-primary">
                      {faq.question}
                    </span>
                    <motion.span
                      animate={{ rotate: isOpen ? 180 : 0 }}
                      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                      className="flex-shrink-0"
                    >
                      <ChevronDown
                        size={18}
                        className={isOpen ? 'text-primary' : 'text-text-muted'}
                      />
                    </motion.span>
                  </motion.button>

                  {/* Answer (accordion) */}
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                        className="overflow-hidden"
                      >
                        <p className="px-4 pb-4 text-sm text-text-secondary leading-relaxed">
                          {faq.answer}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </div>
        </section>

        {/* ---------------- Feedback form ---------------- */}
        <section>
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="flex items-center gap-2 mb-3 px-1"
          >
            <MessageSquare size={18} className="text-primary" />
            <h2 className="text-base font-bold text-text-primary">意见反馈</h2>
          </motion.div>

          <motion.form
            onSubmit={handleSubmit}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4 space-y-4"
          >
            {/* Success banner */}
            <AnimatePresence>
              {showSuccess && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                  className="overflow-hidden"
                >
                  <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30">
                    <CheckCircle2 size={18} className="text-emerald-400 flex-shrink-0" />
                    <span className="text-sm text-emerald-300">
                      反馈已提交，感谢你的支持！
                    </span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Type selector */}
            <div>
              <label className="block text-xs font-medium text-text-muted mb-2">
                问题类型
              </label>
              <div className="grid grid-cols-2 gap-2">
                {FEEDBACK_TYPES.map((t) => {
                  const active = feedbackType === t.id;
                  return (
                    <motion.button
                      key={t.id}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setFeedbackType(t.id)}
                      className={`relative py-2.5 rounded-xl text-sm font-medium transition-all overflow-hidden ${
                        active
                          ? 'text-white'
                          : 'bg-white/5 border border-white/10 text-text-secondary hover:bg-white/10'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="feedback-type-active"
                          className={`absolute inset-0 bg-gradient-to-r ${t.color}`}
                          transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
                        />
                      )}
                      <span className="relative z-10">{t.label}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>

            {/* Content textarea */}
            <div>
              <label className="block text-xs font-medium text-text-muted mb-2">
                反馈内容
              </label>
              <textarea
                value={content}
                onChange={(e) => setContent(e.target.value)}
                rows={5}
                maxLength={500}
                placeholder="请详细描述你遇到的问题或建议（最多 500 字）"
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-text-primary placeholder:text-text-muted outline-none focus:border-primary/50 focus:shadow-[0_0_20px_rgba(255,107,53,0.12)] transition-all resize-none"
              />
              <div className="flex justify-end mt-1">
                <span className="text-xs text-text-muted">{content.length}/500</span>
              </div>
            </div>

            {/* Contact input */}
            <div>
              <label className="block text-xs font-medium text-text-muted mb-2">
                联系方式 <span className="text-text-muted/60">（选填）</span>
              </label>
              <input
                type="text"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                maxLength={50}
                placeholder="邮箱或手机号，方便我们回复你"
                className="w-full px-4 py-3 bg-white/5 border border-white/10 rounded-xl text-sm text-text-primary placeholder:text-text-muted outline-none focus:border-primary/50 focus:shadow-[0_0_20px_rgba(255,107,53,0.12)] transition-all"
              />
            </div>

            {/* Submit button */}
            <motion.button
              type="submit"
              whileTap={{ scale: canSubmit ? 0.97 : 1 }}
              disabled={!canSubmit}
              className="w-full py-3.5 bg-gradient-to-r from-primary to-secondary rounded-xl text-white text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed hover:shadow-[0_0_30px_rgba(255,107,53,0.3)] transition-all"
            >
              <Send size={16} />
              提交反馈
            </motion.button>
          </motion.form>
        </section>

        {/* ---------------- Contact ---------------- */}
        <section>
          <motion.div
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
            className="flex items-center gap-2 mb-3 px-1"
          >
            <Mail size={18} className="text-primary" />
            <h2 className="text-base font-bold text-text-primary">联系我们</h2>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4 flex items-center gap-3"
          >
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-purple-500/30 to-cyan-500/30 flex items-center justify-center flex-shrink-0">
              <Mail size={20} className="text-cyan-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-text-muted">开发者邮箱</p>
              <a
                href={`mailto:${DEVELOPER_EMAIL}`}
                className="text-sm font-medium text-text-primary truncate block hover:text-primary transition-colors"
              >
                {DEVELOPER_EMAIL}
              </a>
            </div>
          </motion.div>

          <p className="text-xs text-text-muted text-center mt-6">
            旅行攻略 v1.0.0 · 感谢你的使用
          </p>
        </section>
      </div>
    </PageContainer>
  );
};

export default HelpFeedbackPage;
