import type { CityStop, GeoPoint, PhotoMeta } from './types.js';

export interface OfflineCity {
  name: string;
  country: string;
  lat: number;
  lng: number;
}

/**
 * 100% 离线精选城市坐标表（190+ 中国核心城市/热门旅行目的地 + 全球重点城市）
 * 零网络依赖，保护用户足迹隐私
 */
export const OFFLINE_CITIES: readonly OfflineCity[] = [
  // 直辖市与华北
  { name: '北京', country: 'CN', lat: 39.9042, lng: 116.4074 },
  { name: '天津', country: 'CN', lat: 39.3434, lng: 117.3616 },
  { name: '石家庄', country: 'CN', lat: 38.0428, lng: 114.5149 },
  { name: '秦皇岛', country: 'CN', lat: 39.9354, lng: 119.6005 },
  { name: '阿那亚', country: 'CN', lat: 39.7712, lng: 119.3547 },
  { name: '承德', country: 'CN', lat: 40.9515, lng: 117.9634 },
  { name: '保定', country: 'CN', lat: 38.8739, lng: 115.4648 },
  { name: '太原', country: 'CN', lat: 37.8706, lng: 112.5489 },
  { name: '大同', country: 'CN', lat: 40.0768, lng: 113.3001 },
  { name: '平遥', country: 'CN', lat: 37.2044, lng: 112.1763 },
  { name: '呼和浩特', country: 'CN', lat: 40.8424, lng: 111.7492 },
  { name: '呼伦贝尔', country: 'CN', lat: 49.2116, lng: 119.7657 },
  { name: '鄂尔多斯', country: 'CN', lat: 39.6083, lng: 109.7813 },
  { name: '阿尔山', country: 'CN', lat: 47.1773, lng: 119.9436 },
  { name: '乌兰察布', country: 'CN', lat: 40.9948, lng: 113.1326 },
  // 东北
  { name: '哈尔滨', country: 'CN', lat: 45.8038, lng: 126.535 },
  { name: '雪乡', country: 'CN', lat: 44.4962, lng: 128.2504 },
  { name: '长春', country: 'CN', lat: 43.8171, lng: 125.3235 },
  { name: '长白山', country: 'CN', lat: 42.0056, lng: 128.0558 },
  { name: '延吉', country: 'CN', lat: 42.9048, lng: 129.5089 },
  { name: '沈阳', country: 'CN', lat: 41.8057, lng: 123.4315 },
  { name: '大连', country: 'CN', lat: 38.914, lng: 121.6147 },
  { name: '丹东', country: 'CN', lat: 40.1243, lng: 124.3849 },
  { name: '漠河', country: 'CN', lat: 52.9718, lng: 122.5396 },
  // 华东
  { name: '上海', country: 'CN', lat: 31.2304, lng: 121.4737 },
  { name: '南京', country: 'CN', lat: 32.0603, lng: 118.7969 },
  { name: '苏州', country: 'CN', lat: 31.2989, lng: 120.5853 },
  { name: '无锡', country: 'CN', lat: 31.4912, lng: 120.3119 },
  { name: '常州', country: 'CN', lat: 31.8112, lng: 119.9741 },
  { name: '扬州', country: 'CN', lat: 32.3942, lng: 119.4129 },
  { name: '南通', country: 'CN', lat: 31.9802, lng: 120.8943 },
  { name: '徐州', country: 'CN', lat: 34.2044, lng: 117.2841 },
  { name: '连云港', country: 'CN', lat: 34.5965, lng: 119.2216 },
  { name: '杭州', country: 'CN', lat: 30.2741, lng: 120.1551 },
  { name: '宁波', country: 'CN', lat: 29.8683, lng: 121.544 },
  { name: '温州', country: 'CN', lat: 28.0006, lng: 120.6994 },
  { name: '舟山', country: 'CN', lat: 30.016, lng: 122.1068 },
  { name: '绍兴', country: 'CN', lat: 30.0024, lng: 120.5802 },
  { name: '嘉兴', country: 'CN', lat: 30.7461, lng: 120.7555 },
  { name: '湖州', country: 'CN', lat: 30.8943, lng: 120.0868 },
  { name: '金华', country: 'CN', lat: 29.079, lng: 119.6474 },
  { name: '台州', country: 'CN', lat: 28.6564, lng: 121.4208 },
  { name: '丽水', country: 'CN', lat: 28.4676, lng: 119.9228 },
  { name: '合肥', country: 'CN', lat: 31.8206, lng: 117.2272 },
  { name: '黄山', country: 'CN', lat: 29.7147, lng: 118.3375 },
  { name: '芜湖', country: 'CN', lat: 31.3529, lng: 118.433 },
  { name: '福州', country: 'CN', lat: 26.0745, lng: 119.2965 },
  { name: '厦门', country: 'CN', lat: 24.4798, lng: 118.0894 },
  { name: '泉州', country: 'CN', lat: 24.8741, lng: 118.6757 },
  { name: '平潭', country: 'CN', lat: 25.5037, lng: 119.7912 },
  { name: '武夷山', country: 'CN', lat: 27.756, lng: 118.0353 },
  { name: '南昌', country: 'CN', lat: 28.6829, lng: 115.8582 },
  { name: '景德镇', country: 'CN', lat: 29.2688, lng: 117.1784 },
  { name: '婺源', country: 'CN', lat: 29.2484, lng: 117.8617 },
  { name: '九江', country: 'CN', lat: 29.7051, lng: 116.0019 },
  { name: '济南', country: 'CN', lat: 36.6512, lng: 117.1201 },
  { name: '青岛', country: 'CN', lat: 36.0671, lng: 120.3826 },
  { name: '威海', country: 'CN', lat: 37.5131, lng: 122.1204 },
  { name: '烟台', country: 'CN', lat: 37.4638, lng: 121.4479 },
  { name: '泰安', country: 'CN', lat: 36.2, lng: 117.0876 },
  { name: '曲阜', country: 'CN', lat: 35.581, lng: 116.9866 },
  // 华中与华南
  { name: '郑州', country: 'CN', lat: 34.7466, lng: 113.6253 },
  { name: '洛阳', country: 'CN', lat: 34.6197, lng: 112.454 },
  { name: '开封', country: 'CN', lat: 34.7972, lng: 114.3076 },
  { name: '武汉', country: 'CN', lat: 30.5928, lng: 114.3055 },
  { name: '宜昌', country: 'CN', lat: 30.6919, lng: 111.2865 },
  { name: '恩施', country: 'CN', lat: 30.2722, lng: 109.4882 },
  { name: '神农架', country: 'CN', lat: 31.7444, lng: 110.6759 },
  { name: '长沙', country: 'CN', lat: 28.2282, lng: 112.9388 },
  { name: '张家界', country: 'CN', lat: 29.1171, lng: 110.4792 },
  { name: '凤凰古城', country: 'CN', lat: 27.948, lng: 109.5992 },
  { name: '广州', country: 'CN', lat: 23.1291, lng: 113.2644 },
  { name: '深圳', country: 'CN', lat: 22.5431, lng: 114.0579 },
  { name: '珠海', country: 'CN', lat: 22.271, lng: 113.5767 },
  { name: '佛山', country: 'CN', lat: 23.0215, lng: 113.1214 },
  { name: '东莞', country: 'CN', lat: 23.0207, lng: 113.7518 },
  { name: '惠州', country: 'CN', lat: 23.1118, lng: 114.4162 },
  { name: '汕头', country: 'CN', lat: 23.3541, lng: 116.682 },
  { name: '潮州', country: 'CN', lat: 23.657, lng: 116.6226 },
  { name: '南宁', country: 'CN', lat: 22.817, lng: 108.3665 },
  { name: '桂林', country: 'CN', lat: 25.274, lng: 110.29 },
  { name: '阳朔', country: 'CN', lat: 24.7785, lng: 110.4966 },
  { name: '北海', country: 'CN', lat: 21.4813, lng: 109.1199 },
  { name: '海口', country: 'CN', lat: 20.044, lng: 110.1999 },
  { name: '三亚', country: 'CN', lat: 18.2528, lng: 109.5119 },
  { name: '万宁', country: 'CN', lat: 18.7953, lng: 110.3898 },
  { name: '陵水', country: 'CN', lat: 18.5059, lng: 110.0372 },
  // 西南
  { name: '成都', country: 'CN', lat: 30.5728, lng: 104.0668 },
  { name: '重庆', country: 'CN', lat: 29.563, lng: 106.5516 },
  { name: '九寨沟', country: 'CN', lat: 33.26, lng: 103.918 },
  { name: '康定', country: 'CN', lat: 30.0499, lng: 101.9571 },
  { name: '理塘', country: 'CN', lat: 29.9963, lng: 100.27 },
  { name: '稻城亚丁', country: 'CN', lat: 28.46, lng: 100.34 },
  { name: '四姑娘山', country: 'CN', lat: 31.02, lng: 102.83 },
  { name: '乐山', country: 'CN', lat: 29.5521, lng: 103.7656 },
  { name: '昆明', country: 'CN', lat: 24.8801, lng: 102.8329 },
  { name: '大理', country: 'CN', lat: 25.6065, lng: 100.2676 },
  { name: '丽江', country: 'CN', lat: 26.8721, lng: 100.233 },
  { name: '香格里拉', country: 'CN', lat: 27.8268, lng: 99.707 },
  { name: '西双版纳', country: 'CN', lat: 22.0085, lng: 100.7972 },
  { name: '腾冲', country: 'CN', lat: 25.0211, lng: 98.4906 },
  { name: '芒市', country: 'CN', lat: 24.4337, lng: 98.5849 },
  { name: '贵阳', country: 'CN', lat: 26.647, lng: 106.6302 },
  { name: '荔波', country: 'CN', lat: 25.4126, lng: 107.8856 },
  { name: '拉萨', country: 'CN', lat: 29.6525, lng: 91.1721 },
  { name: '林芝', country: 'CN', lat: 29.6491, lng: 94.3615 },
  { name: '日喀则', country: 'CN', lat: 29.2675, lng: 88.8811 },
  { name: '纳木错', country: 'CN', lat: 30.74, lng: 90.96 },
  // 西北
  { name: '西安', country: 'CN', lat: 34.3416, lng: 108.9398 },
  { name: '兰州', country: 'CN', lat: 36.0611, lng: 103.8343 },
  { name: '敦煌', country: 'CN', lat: 40.1421, lng: 94.6618 },
  { name: '张掖', country: 'CN', lat: 38.9259, lng: 100.4498 },
  { name: '甘南', country: 'CN', lat: 34.9833, lng: 102.9114 },
  { name: '西宁', country: 'CN', lat: 36.6171, lng: 101.7782 },
  { name: '青海湖', country: 'CN', lat: 36.89, lng: 100.19 },
  { name: '茶卡盐湖', country: 'CN', lat: 36.73, lng: 99.09 },
  { name: '银川', country: 'CN', lat: 38.4872, lng: 106.2309 },
  { name: '中卫', country: 'CN', lat: 37.5008, lng: 105.1968 },
  { name: '乌鲁木齐', country: 'CN', lat: 43.8256, lng: 87.6168 },
  { name: '阿勒泰', country: 'CN', lat: 47.8449, lng: 88.1412 },
  { name: '喀纳斯', country: 'CN', lat: 48.71, lng: 87.02 },
  { name: '伊犁', country: 'CN', lat: 43.9169, lng: 81.3242 },
  { name: '赛里木湖', country: 'CN', lat: 44.6, lng: 81.18 },
  { name: '喀什', country: 'CN', lat: 39.4677, lng: 75.9898 },
  // 港澳台
  { name: '香港', country: 'HK', lat: 22.3193, lng: 114.1694 },
  { name: '澳门', country: 'MO', lat: 22.1987, lng: 113.5439 },
  { name: '台北', country: 'TW', lat: 25.033, lng: 121.5654 },
  { name: '高雄', country: 'TW', lat: 22.6273, lng: 120.3014 },
  { name: '花莲', country: 'TW', lat: 23.9872, lng: 121.6015 },
  { name: '垦丁', country: 'TW', lat: 21.9467, lng: 120.7991 },
  // 亚洲热门
  { name: '东京', country: 'JP', lat: 35.6762, lng: 139.6503 },
  { name: '京都', country: 'JP', lat: 35.0116, lng: 135.7681 },
  { name: '大阪', country: 'JP', lat: 34.6937, lng: 135.5023 },
  { name: '奈良', country: 'JP', lat: 34.6851, lng: 135.8048 },
  { name: '札幌', country: 'JP', lat: 43.0618, lng: 141.3545 },
  { name: '小樽', country: 'JP', lat: 43.1907, lng: 140.9947 },
  { name: '冲绳', country: 'JP', lat: 26.2124, lng: 127.6809 },
  { name: '镰仓', country: 'JP', lat: 35.3192, lng: 139.5467 },
  { name: '福冈', country: 'JP', lat: 33.5902, lng: 130.4017 },
  { name: '河口湖', country: 'JP', lat: 35.5171, lng: 138.7518 },
  { name: '首尔', country: 'KR', lat: 37.5665, lng: 126.978 },
  { name: '釜山', country: 'KR', lat: 35.1796, lng: 129.0756 },
  { name: '济州岛', country: 'KR', lat: 33.4996, lng: 126.5312 },
  { name: '新加坡', country: 'SG', lat: 1.3521, lng: 103.8198 },
  { name: '吉隆坡', country: 'MY', lat: 3.139, lng: 101.6869 },
  { name: '槟城', country: 'MY', lat: 5.4164, lng: 100.3327 },
  { name: '仙本那', country: 'MY', lat: 4.4818, lng: 118.6112 },
  { name: '曼谷', country: 'TH', lat: 13.7563, lng: 100.5018 },
  { name: '清迈', country: 'TH', lat: 18.7883, lng: 98.9853 },
  { name: '普吉岛', country: 'TH', lat: 7.8804, lng: 98.3923 },
  { name: '巴厘岛', country: 'ID', lat: -8.3405, lng: 115.092 },
  { name: '河内', country: 'VN', lat: 21.0278, lng: 105.8342 },
  { name: '胡志明市', country: 'VN', lat: 10.8231, lng: 106.6297 },
  { name: '迪拜', country: 'AE', lat: 25.2048, lng: 55.2708 },
  { name: '伊斯坦布尔', country: 'TR', lat: 41.0082, lng: 28.9784 },
  { name: '卡帕多奇亚', country: 'TR', lat: 38.6431, lng: 34.8289 },
  // 欧洲
  { name: '伦敦', country: 'GB', lat: 51.5072, lng: -0.1276 },
  { name: '爱丁堡', country: 'GB', lat: 55.9533, lng: -3.1883 },
  { name: '巴黎', country: 'FR', lat: 48.8566, lng: 2.3522 },
  { name: '尼斯', country: 'FR', lat: 43.7102, lng: 7.262 },
  { name: '苏黎世', country: 'CH', lat: 47.3769, lng: 8.5417 },
  { name: '因特拉肯', country: 'CH', lat: 46.6863, lng: 7.8632 },
  { name: '罗马', country: 'IT', lat: 41.9028, lng: 12.4964 },
  { name: '佛罗伦萨', country: 'IT', lat: 43.7696, lng: 11.2558 },
  { name: '威尼斯', country: 'IT', lat: 45.4408, lng: 12.3155 },
  { name: '米兰', country: 'IT', lat: 45.4642, lng: 9.19 },
  { name: '巴塞罗那', country: 'ES', lat: 41.3874, lng: 2.1686 },
  { name: '马德里', country: 'ES', lat: 40.4168, lng: -3.7038 },
  { name: '里斯本', country: 'PT', lat: 38.7223, lng: -9.1393 },
  { name: '阿姆斯特丹', country: 'NL', lat: 52.3676, lng: 4.9041 },
  { name: '柏林', country: 'DE', lat: 52.52, lng: 13.405 },
  { name: '慕尼黑', country: 'DE', lat: 48.1351, lng: 11.582 },
  { name: '维也纳', country: 'AT', lat: 48.2082, lng: 16.3738 },
  { name: '布拉格', country: 'CZ', lat: 50.0755, lng: 14.4378 },
  { name: '布达佩斯', country: 'HU', lat: 47.4979, lng: 19.0402 },
  { name: '哥本哈根', country: 'DK', lat: 55.6761, lng: 12.5683 },
  { name: '斯德哥尔摩', country: 'SE', lat: 59.3293, lng: 18.0686 },
  { name: '奥斯陆', country: 'NO', lat: 59.9139, lng: 10.7522 },
  { name: '特罗姆瑟', country: 'NO', lat: 69.6492, lng: 18.9553 },
  { name: '雷克雅未克', country: 'IS', lat: 64.1466, lng: -21.9426 },
  { name: '赫尔辛基', country: 'FI', lat: 60.1699, lng: 24.9384 },
  { name: '雅典', country: 'GR', lat: 37.9838, lng: 23.7275 },
  { name: '圣托里尼', country: 'GR', lat: 36.3932, lng: 25.4615 },
  // 美洲与大洋洲
  { name: '纽约', country: 'US', lat: 40.7128, lng: -74.006 },
  { name: '旧金山', country: 'US', lat: 37.7749, lng: -122.4194 },
  { name: '洛杉矶', country: 'US', lat: 34.0522, lng: -118.2437 },
  { name: '西雅图', country: 'US', lat: 47.6062, lng: -122.3321 },
  { name: '波士顿', country: 'US', lat: 42.3601, lng: -71.0589 },
  { name: '芝加哥', country: 'US', lat: 41.8781, lng: -87.6298 },
  { name: '温哥华', country: 'CA', lat: 49.2827, lng: -123.1207 },
  { name: '多伦多', country: 'CA', lat: 43.6532, lng: -79.3832 },
  { name: '班夫', country: 'CA', lat: 51.1784, lng: -115.5708 },
  { name: '悉尼', country: 'AU', lat: -33.8688, lng: 151.2093 },
  { name: '墨尔本', country: 'AU', lat: -37.8136, lng: 144.9631 },
  { name: '奥克兰', country: 'NZ', lat: -36.8485, lng: 174.7633 },
  { name: '皇后镇', country: 'NZ', lat: -45.0312, lng: 168.6626 },
  { name: '开罗', country: 'EG', lat: 30.0444, lng: 31.2357 },
  { name: '开普敦', country: 'ZA', lat: -33.9249, lng: 18.4241 },
];

const EARTH_RADIUS_KM = 6371;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Haversine 球面距离（km） */
export function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 离线逆地理匹配最近城市（默认阈值 120km，避免误配远海坐标） */
export function resolveCityOffline(
  point: GeoPoint,
  maxDistanceKm = 120
): { city: string; country: string } | undefined {
  let best: OfflineCity | undefined;
  let bestDist = Infinity;

  for (const c of OFFLINE_CITIES) {
    const d = haversineKm(point, c);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }

  if (!best || bestDist > maxDistanceKm) return undefined;
  return { city: best.name, country: best.country };
}

/** 汇总年度足迹城市站点、时间线航线里程与最远跨越 */
export function buildTravelAtlas(photos: PhotoMeta[]): {
  hasGps: boolean;
  cities: CityStop[];
  totalDistanceKm: number;
  farthestLeg?: { from: string; to: string; distanceKm: number };
} {
  const withLoc = photos
    .filter((p) => p.gps && p.city)
    .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt));

  if (withLoc.length === 0) {
    return { hasGps: false, cities: [], totalDistanceKm: 0 };
  }

  const cityMap = new Map<
    string,
    {
      name: string;
      country: string;
      lat: number;
      lng: number;
      count: number;
      firstDate: string;
      lastDate: string;
      bestPhoto: PhotoMeta;
    }
  >();

  let totalDistanceKm = 0;
  let farthestLeg:
    | { from: string; to: string; distanceKm: number }
    | undefined;
  let prev: PhotoMeta | undefined;

  for (const p of withLoc) {
    const cityName = p.city!;
    const existing = cityMap.get(cityName);
    if (!existing) {
      cityMap.set(cityName, {
        name: cityName,
        country: p.country ?? 'CN',
        lat: p.gps!.lat,
        lng: p.gps!.lng,
        count: 1,
        firstDate: p.capturedAt,
        lastDate: p.capturedAt,
        bestPhoto: p,
      });
    } else {
      existing.count += 1;
      existing.lastDate = p.capturedAt;
      if (p.aestheticScore > existing.bestPhoto.aestheticScore) {
        existing.bestPhoto = p;
      }
    }

    if (prev && prev.city !== p.city) {
      const dist = haversineKm(prev.gps!, p.gps!);
      if (dist > 30) {
        totalDistanceKm += dist;
        if (!farthestLeg || dist > farthestLeg.distanceKm) {
          farthestLeg = {
            from: prev.city!,
            to: p.city!,
            distanceKm: Math.round(dist),
          };
        }
      }
    }
    prev = p;
  }

  const cities: CityStop[] = Array.from(cityMap.values())
    .sort((a, b) => a.firstDate.localeCompare(b.firstDate))
    .map((c) => ({
      name: c.name,
      country: c.country,
      lat: c.lat,
      lng: c.lng,
      count: c.count,
      firstDate: c.firstDate,
      lastDate: c.lastDate,
      coverPhotoId: c.bestPhoto.id,
      coverThumb: c.bestPhoto.thumbDataUrl,
      coverHex: c.bestPhoto.dominantHex,
    }));

  return {
    hasGps: true,
    cities,
    totalDistanceKm: Math.round(totalDistanceKm),
    farthestLeg,
  };
}
