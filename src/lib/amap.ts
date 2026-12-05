import AMapLoader from '@amap/amap-jsapi-loader';

declare global {
  interface Window {
    _AMapSecurityConfig?: { securityJsCode: string };
  }
}

export interface DistrictFeature {
  SOC?: string;
  NAME_CHN?: string;
  NAME_ENG?: string;
}

const COUNTRY_CODES: Record<string, string> = {
  埃塞俄比亚: 'ETH',
  肯尼亚: 'KEN',
  哥伦比亚: 'COL',
  巴西: 'BRA',
  危地马拉: 'GTM',
  巴拿马: 'PAN',
  哥斯达黎加: 'CRI',
  秘鲁: 'PER',
  印度尼西亚: 'IDN',
  印尼: 'IDN',
  越南: 'VNM',
  中国: 'CHN',
  洪都拉斯: 'HND',
  墨西哥: 'MEX',
  萨尔瓦多: 'SLV',
  尼加拉瓜: 'NIC',
  厄瓜多尔: 'ECU',
  玻利维亚: 'BOL',
  卢旺达: 'RWA',
  布隆迪: 'BDI',
  乌干达: 'UGA',
  坦桑尼亚: 'TZA',
  也门: 'YEM',
  印度: 'IND',
  泰国: 'THA',
  老挝: 'LAO',
  巴布亚新几内亚: 'PNG',
  牙买加: 'JAM',
  古巴: 'CUB',
  多米尼加: 'DOM',
  多米尼加共和国: 'DOM',
  海地: 'HTI',
  东帝汶: 'TMP',
  菲律宾: 'PHL',
  马来西亚: 'MYS',
  委内瑞拉: 'VEN',
  美国: 'USA',
  澳大利亚: 'AUS',
};

export function normalizeCountryName(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/[\s·._-]/g, '');
}

export function countryCodeOf(name: string): string {
  return COUNTRY_CODES[normalizeCountryName(name)] ?? '';
}

let amapPromise: Promise<unknown> | null = null;

export function loadAmap(): Promise<unknown> {
  const key = import.meta.env.VITE_AMAP_KEY as string | undefined;
  const securityJsCode = import.meta.env.VITE_AMAP_SECURITY_CODE as string | undefined;
  if (!key || key.startsWith('请') || !securityJsCode || securityJsCode.startsWith('请')) {
    throw new Error('请先在 .env 中配置 VITE_AMAP_KEY 和 VITE_AMAP_SECURITY_CODE（高德 JS API key 与安全密钥）');
  }
  if (!amapPromise) {
    window._AMapSecurityConfig = { securityJsCode };
    amapPromise = AMapLoader.load({ key, version: '2.0', plugins: ['AMap.DistrictLayer'] }).catch((error) => {
      amapPromise = null;
      throw error;
    });
  }
  return amapPromise;
}
