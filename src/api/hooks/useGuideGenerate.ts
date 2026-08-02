import { useMutation } from '@tanstack/react-query';
import type { GuidePreferences, Guide } from '../../types/guide';
import { generateGuide } from '../mock/guideGenerator';

export const useGuideGenerate = () => {
  return useMutation<Guide, Error, GuidePreferences>({
    mutationFn: generateGuide,
  });
};
