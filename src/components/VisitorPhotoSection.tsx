import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, ImagePlus, LoaderCircle, MessageCircle, Send, Star, Trash2, X } from 'lucide-react';
import { fetchVisitorPhotos, uploadVisitorPhoto, deleteVisitorPhoto } from '../api/visitorPhotos';
import { createPlaceComment, deletePlaceComment, fetchPlaceComments } from '../api/placeComments';
import { useAuthStore } from '../stores/useAuthStore';
import { compressVisitorImage } from '../utils/imageUpload';
import type { POI } from '../types/poi';

interface VisitorPhotoSectionProps {
  poi: POI;
  compact?: boolean;
}

const placeTypeLabel: Record<POI['type'], string> = {
  spot: '景点',
  restaurant: '餐厅',
  hotel: '酒店',
};

const formatUploadDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' });
};

export const VisitorPhotoSection: React.FC<VisitorPhotoSectionProps> = ({ poi, compact = false }) => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string>('');
  const [preview, setPreview] = useState<string | null>(null);
  const [showReviewForm, setShowReviewForm] = useState(!compact);
  const [rating, setRating] = useState(5);
  const [content, setContent] = useState('');
  const [commentMessage, setCommentMessage] = useState('');
  const { isLoggedIn, userId, currentUser, avatar } = useAuthStore();
  const queryKey = ['visitorPhotos', poi.id];
  const commentQueryKey = ['placeComments', poi.id];
  const { data: photos = [], isLoading } = useQuery({
    queryKey,
    queryFn: () => fetchVisitorPhotos(poi.id),
    enabled: Boolean(poi.id),
    staleTime: 30_000,
  });
  const { data: comments = [], isLoading: commentsLoading } = useQuery({
    queryKey: commentQueryKey,
    queryFn: () => fetchPlaceComments(poi.id),
    enabled: Boolean(poi.id),
    staleTime: 30_000,
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      if (!userId) throw new Error('请先登录后再上传');
      const imageData = await compressVisitorImage(file);
      return uploadVisitorPhoto({
        poiId: poi.id,
        userId,
        username: currentUser,
        userAvatar: avatar,
        imageData,
      });
    },
    onSuccess: () => {
      setMessage('照片上传成功');
      queryClient.invalidateQueries({ queryKey });
    },
    onError: (error) => setMessage(error instanceof Error ? error.message : '上传失败'),
  });

  const deleteMutation = useMutation({
    mutationFn: (photoId: string) => deleteVisitorPhoto(photoId, userId!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey }),
    onError: (error) => setMessage(error instanceof Error ? error.message : '删除失败'),
  });

  const commentMutation = useMutation({
    mutationFn: () => {
      if (!userId) throw new Error('请先登录后再发表评论');
      return createPlaceComment({ poiId: poi.id, userId, rating, content });
    },
    onSuccess: () => {
      setContent('');
      setRating(5);
      setCommentMessage('评价发布成功');
      if (compact) setShowReviewForm(false);
      queryClient.invalidateQueries({ queryKey: commentQueryKey });
    },
    onError: (error) => setCommentMessage(error instanceof Error ? error.message : '评价发布失败'),
  });

  const deleteCommentMutation = useMutation({
    mutationFn: (commentId: string) => deletePlaceComment(commentId, userId!),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: commentQueryKey }),
    onError: (error) => setCommentMessage(error instanceof Error ? error.message : '删除评论失败'),
  });

  const handleChoosePhoto = () => {
    setMessage('');
    if (!isLoggedIn || !userId) {
      window.alert('请先登录后再上传游客照片');
      navigate('/auth');
      return;
    }
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) uploadMutation.mutate(file);
  };

  const visiblePhotos = compact ? photos.slice(0, 4) : photos;
  const visibleComments = compact ? comments.slice(0, 2) : comments;
  const typeLabel = placeTypeLabel[poi.type];
  const averageRating = useMemo(
    () => comments.length > 0
      ? comments.reduce((sum, comment) => sum + comment.rating, 0) / comments.length
      : 0,
    [comments]
  );

  const handleOpenReview = () => {
    setCommentMessage('');
    if (!isLoggedIn || !userId) {
      window.alert('请先登录后再发表评论');
      navigate('/auth');
      return;
    }
    setShowReviewForm((value) => !value);
  };

  const handleSubmitReview = () => {
    if (!isLoggedIn || !userId) {
      navigate('/auth');
      return;
    }
    commentMutation.mutate();
  };

  return (
    <div className={compact ? 'border-t border-white/5 px-4 py-3' : 'rounded-2xl border border-white/10 bg-white/5 p-4'}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <Camera size={compact ? 15 : 18} className="text-primary flex-shrink-0" />
          <div>
            <div className={`${compact ? 'text-xs' : 'text-sm'} font-bold text-text-primary`}>游客照片与评论</div>
            {!compact && (
              <div className="text-xs text-text-muted">
                {photos.length} 张实拍 · {comments.length} 条评价
                {comments.length > 0 ? ` · ${averageRating.toFixed(1)} 星` : ''}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleOpenReview}
            className="flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-medium text-text-secondary hover:bg-white/15"
          >
            <MessageCircle size={14} /> 写评价
          </button>
          <button
            type="button"
            onClick={handleChoosePhoto}
            disabled={uploadMutation.isPending}
            className="flex items-center gap-1.5 rounded-xl bg-primary/15 px-3 py-2 text-xs font-medium text-primary hover:bg-primary/25 disabled:opacity-50"
          >
            {uploadMutation.isPending ? <LoaderCircle size={14} className="animate-spin" /> : <ImagePlus size={14} />}
            {uploadMutation.isPending ? '处理中' : '上传照片'}
          </button>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={handleFileChange}
        />
      </div>

      {message && (
        <div className={`mt-2 text-xs ${message.includes('成功') ? 'text-green-400' : 'text-red-400'}`}>
          {message}
        </div>
      )}

      {isLoading ? (
        <div className="mt-3 flex items-center gap-2 text-xs text-text-muted"><LoaderCircle size={14} className="animate-spin" />读取游客照片</div>
      ) : visiblePhotos.length > 0 ? (
        <div className={`mt-3 grid ${compact ? 'grid-cols-4' : 'grid-cols-2 md:grid-cols-3'} gap-2`}>
          {visiblePhotos.map((photo) => (
            <div key={photo.id} className="group relative overflow-hidden rounded-xl bg-black/20">
              <button type="button" className="block w-full" onClick={() => setPreview(photo.imageData)}>
                <img
                  src={photo.imageData}
                  alt={`${poi.name}${typeLabel}游客实拍`}
                  className={`${compact ? 'h-16' : 'h-32'} w-full object-cover`}
                  loading="lazy"
                />
              </button>
              {!compact && (
                <div className="px-2 py-1.5 text-[10px] text-text-muted truncate">
                  {photo.username} · {formatUploadDate(photo.createdAt)}
                </div>
              )}
              {photo.userId === userId && (
                <button
                  type="button"
                  onClick={() => deleteMutation.mutate(photo.id)}
                  disabled={deleteMutation.isPending}
                  className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1.5 text-white/80 hover:text-red-400"
                  aria-label="删除照片"
                >
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      ) : (
        !compact && <div className="mt-3 rounded-xl border border-dashed border-white/10 py-5 text-center text-xs text-text-muted">还没有游客上传照片，成为第一个分享的人</div>
      )}

      {compact && photos.length > 4 && (
        <button type="button" onClick={() => navigate(`/poi/${poi.id}`)} className="mt-2 text-xs text-primary">
          查看全部 {photos.length} 张游客照片
        </button>
      )}

      {showReviewForm && (
        <div className="mt-3 rounded-xl border border-white/10 bg-black/10 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium text-text-primary">为这家{typeLabel}评分</span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button key={star} type="button" onClick={() => setRating(star)} aria-label={`${star}星`}>
                  <Star size={18} className={star <= rating ? 'fill-yellow-400 text-yellow-400' : 'text-white/20'} />
                </button>
              ))}
            </div>
          </div>
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value.slice(0, 500))}
            placeholder="分享你的真实体验、环境、服务或游玩建议…"
            className="mt-3 min-h-20 w-full resize-none rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-text-primary outline-none placeholder:text-text-muted focus:border-primary/50"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10px] text-text-muted">{content.length}/500</span>
            <button
              type="button"
              onClick={handleSubmitReview}
              disabled={commentMutation.isPending || content.trim().length < 2}
              className="flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-medium text-white disabled:opacity-40"
            >
              {commentMutation.isPending ? <LoaderCircle size={13} className="animate-spin" /> : <Send size={13} />}
              发布评价
            </button>
          </div>
        </div>
      )}

      {commentMessage && (
        <div className={`mt-2 text-xs ${commentMessage.includes('成功') ? 'text-green-400' : 'text-red-400'}`}>
          {commentMessage}
        </div>
      )}

      <div className="mt-3 border-t border-white/5 pt-3">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-bold text-text-primary">评论区</span>
          <span className="text-[10px] text-text-muted">{comments.length} 条</span>
        </div>
        {commentsLoading ? (
          <div className="flex items-center gap-2 text-xs text-text-muted"><LoaderCircle size={13} className="animate-spin" />读取评价</div>
        ) : visibleComments.length > 0 ? (
          <div className="space-y-2">
            {visibleComments.map((comment) => (
              <div key={comment.id} className="relative rounded-xl bg-white/5 px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-purple-500/40 to-cyan-400/40 text-xs">
                    {comment.userAvatar || comment.username.slice(0, 1)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-text-primary">{comment.username}</div>
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }, (_, index) => (
                        <Star key={index} size={10} className={index < comment.rating ? 'fill-yellow-400 text-yellow-400' : 'text-white/15'} />
                      ))}
                      <span className="ml-1 text-[9px] text-text-muted">{formatUploadDate(comment.createdAt)}</span>
                    </div>
                  </div>
                  {comment.userId === userId && (
                    <button
                      type="button"
                      onClick={() => deleteCommentMutation.mutate(comment.id)}
                      className="rounded-lg p-1.5 text-text-muted hover:bg-white/10 hover:text-red-400"
                      aria-label="删除评论"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
                <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-text-secondary">{comment.content}</p>
              </div>
            ))}
          </div>
        ) : (
          <div className="rounded-xl border border-dashed border-white/10 py-4 text-center text-xs text-text-muted">还没有评价，欢迎分享真实体验</div>
        )}
        {compact && comments.length > 2 && (
          <button type="button" onClick={() => navigate(`/poi/${poi.id}`)} className="mt-2 text-xs text-primary">
            查看全部 {comments.length} 条评价
          </button>
        )}
      </div>

      {preview && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4" onClick={() => setPreview(null)}>
          <img src={preview} alt={`${poi.name}${typeLabel}游客实拍大图`} className="max-h-[90vh] max-w-full rounded-2xl object-contain" />
          <button type="button" className="absolute right-5 top-5 rounded-full bg-white/10 p-2 text-white" onClick={() => setPreview(null)}>
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
};
