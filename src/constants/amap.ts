export const AMAP_CONFIG = {
  key: import.meta.env.VITE_AMAP_KEY || '6a1fcfbab54733a2f8ffcdb738358f5b',
  securityConfig: {
    securityJsCode: import.meta.env.VITE_AMAP_SECURITY_CODE || '9f5174f094bb7147c012d90cbdcd8420',
  },
};

export const POI_TYPES = {
  spot: '110000|110100|110200|110300',
  hotel: '100100|100103|100105|100200|100203',
  restaurant: '050000|050100|050300|050500',
} as const;

export const POI_TYPE_NAMES: Record<string, string> = {
  '110000': '风景名胜',
  '110100': '人文景观',
  '110200': '自然景观',
  '110300': '公园广场',
  '100100': '宾馆酒店',
  '100103': '快捷酒店',
  '100105': '星级酒店',
  '100200': '旅馆招待所',
  '100203': '民宿',
  '050000': '餐饮服务',
  '050100': '中餐厅',
  '050300': '外国餐厅',
  '050500': '快餐厅',
};
