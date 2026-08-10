import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Bell,
  CheckCircle2,
  Star,
  MapPin,
  Calendar,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';
import { useGuideStore, type SavedGuide } from '../../stores/useGuideStore';
import { Header } from '../../components/layout/Header';
import { PageContainer } from '../../components/layout/PageContainer';

type NotificationType =
  | 'welcome'
  | 'trip-completed'
  | 'trip-progress'
  | 'review-reminder';

interface NotificationItem {
  id: string;
  type: NotificationType;
  icon: LucideIcon;
  iconBg: string;
  iconColor: string;
  title: string;
  content: string;
  time: string;
  /** 点击是否跳转到行程页 */
  actionable: boolean;
}

/** 将 ISO 时间格式化为相对时间描述 */
const formatTime = (iso: string): string => {
  const now = Date.now();
  const then = new Date(iso).getTime();
  const diff = now - then;
  if (diff < 0) return '刚刚';
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}小时前`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}天前`;
  const d = new Date(iso);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
};

export const NotificationsPage: React.FC = () => {
  const navigate = useNavigate();
  const savedGuides = useGuideStore((s) => s.savedGuides);
  const generatedGuide = useGuideStore((s) => s.generatedGuide);
  const poiStatuses = useGuideStore((s) => s.poiStatuses);
  const poiReviews = useGuideStore((s) => s.poiReviews);
  const tripReview = useGuideStore((s) => s.tripReview);

  const notifications = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];

    // 1. 行程完成通知：savedGuides 中每条已保存行程
    savedGuides.forEach((sg: SavedGuide) => {
      items.push({
        id: `trip-completed-${sg.guide.id}`,
        type: 'trip-completed',
        icon: CheckCircle2,
        iconBg: 'bg-emerald-500/20',
        iconColor: 'text-emerald-400',
        title: '行程已完成',
        content: `你的「${sg.guide.cityName}」${sg.guide.days}天行程已成功保存，点击查看详情。`,
        time: sg.savedAt,
        actionable: true,
      });
    });

    // 2. 行程进度 & 评价提醒：基于当前攻略
    if (generatedGuide) {
      const allPoiIds = new Set<string>();
      generatedGuide.dayPlans.forEach((d) =>
        d.slots.forEach((s) => allPoiIds.add(s.poi.id))
      );
      const poiIdList = Array.from(allPoiIds);
      const total = poiIdList.length;
      const completed = poiIdList.filter(
        (id) => poiStatuses[id] === 'completed'
      ).length;
      const skipped = poiIdList.filter(
        (id) => poiStatuses[id] === 'skipped'
      ).length;
      const finished = completed + skipped;
      const progress = total > 0 ? Math.round((finished / total) * 100) : 0;

      // 行程进度：仅在行程进行中（非 0 且非 100%）时展示，100% 由完成通知覆盖
      if (progress > 0 && progress < 100) {
        items.push({
          id: `trip-progress-${generatedGuide.id}`,
          type: 'trip-progress',
          icon: Calendar,
          iconBg: 'bg-cyan-500/20',
          iconColor: 'text-cyan-400',
          title: '行程进度更新',
          content: `「${generatedGuide.cityName}」行程进度 ${progress}%，已完成 ${completed}/${total} 个地点。`,
          time: generatedGuide.createdAt,
          actionable: true,
        });
      }

      // 评价提醒：已完成但未评价的 POI
      const unreviewedCompleted = poiIdList.filter(
        (id) => poiStatuses[id] === 'completed' && !poiReviews[id]
      );
      if (unreviewedCompleted.length > 0) {
        items.push({
          id: `review-poi-${generatedGuide.id}`,
          type: 'review-reminder',
          icon: Star,
          iconBg: 'bg-amber-500/20',
          iconColor: 'text-amber-400',
          title: '评价提醒',
          content: `你有 ${unreviewedCompleted.length} 个已完成的地点还未评价，快来分享你的体验吧。`,
          time: generatedGuide.createdAt,
          actionable: true,
        });
      }

      // 行程评价提醒：行程全部完成但未做整体评价
      if (progress === 100 && !tripReview) {
        items.push({
          id: `review-trip-${generatedGuide.id}`,
          type: 'review-reminder',
          icon: MapPin,
          iconBg: 'bg-purple-500/20',
          iconColor: 'text-purple-400',
          title: '行程评价提醒',
          content: `「${generatedGuide.cityName}」行程已结束，快来为整趟旅行打分吧。`,
          time: generatedGuide.createdAt,
          actionable: true,
        });
      }
    }

    // 3. 欢迎通知：始终存在，时间早于其它通知
    const referenceMs =
      items.length > 0
        ? Math.min(...items.map((it) => new Date(it.time).getTime()))
        : Date.now();
    const welcomeTime = new Date(referenceMs - 60 * 60 * 1000).toISOString();
    items.push({
      id: 'welcome',
      type: 'welcome',
      icon: Sparkles,
      iconBg: 'bg-orange-500/20',
      iconColor: 'text-orange-400',
      title: '欢迎来到旅行攻略',
      content: '在这里发现精彩目的地，定制专属行程，开启你的下一段旅程。',
      time: welcomeTime,
      actionable: false,
    });

    // 按时间倒序排列（最新在前）
    items.sort(
      (a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()
    );

    return items;
  }, [savedGuides, generatedGuide, poiStatuses, poiReviews, tripReview]);

  const handleClick = (item: NotificationItem) => {
    if (item.actionable) {
      navigate(generatedGuide ? `/trips/${generatedGuide.id}` : '/trips');
    }
  };

  return (
    <PageContainer>
      <Header showBack title="消息通知" />

      <div className="pt-16 pb-24">
        {notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Bell size={48} className="text-text-muted mb-4" />
            <p className="text-text-muted">暂无通知</p>
          </div>
        ) : (
          <div className="space-y-3">
            {notifications.map((item, i) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: i * 0.05 }}
                  onClick={() => handleClick(item)}
                  className={`bg-white/5 border border-white/10 backdrop-blur-xl rounded-2xl p-4 flex gap-3 ${
                    item.actionable
                      ? 'cursor-pointer hover:bg-white/10 transition-colors'
                      : ''
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${item.iconBg}`}
                  >
                    <Icon size={20} className={item.iconColor} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-bold text-text-primary">
                        {item.title}
                      </h3>
                      <span className="text-xs text-text-muted flex-shrink-0 whitespace-nowrap">
                        {formatTime(item.time)}
                      </span>
                    </div>
                    <p className="text-sm text-text-secondary mt-1 leading-relaxed">
                      {item.content}
                    </p>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </PageContainer>
  );
};

export default NotificationsPage;
