export type FieldSource = 'stated' | 'inferred' | 'ai';
export type BrewMode = 'lazy' | 'pro';

export interface SourcedField<T> {
  value: T;
  source: FieldSource;
}

export interface Bean {
  id: string;
  name: string;
  country: string;
  /** 处理法：日晒 / 水洗 / 蜜处理 等 */
  process?: string;
  /** 区域 / 产区（国家之下的细分） */
  region?: string;
  /** 庄园 / 处理站 */
  estate?: string;
  /** 豆种：铁皮卡 / 波旁 / 瑰夏 等 */
  variety?: string;
  /** 海拔，例如 "1800-2000m" */
  altitude?: string;
  /** 烘焙商 */
  roaster?: string;
  /** 烘焙度：浅烘 / 中烘 / 深烘 等 */
  roastLevel?: string;
  /** 用户标注的风味标签 */
  flavorNotes?: string[];
  roastDate?: string;
  purchaseDate?: string;
  price?: number;
  purchaseWeightG?: number;
  /** @deprecated 已被「派生剩余 + adjustmentG 校准」取代，仅在迁移/导入旧数据时读取。 */
  remainingG?: number;
  /** 称重校准偏移（g）：实际剩余 −（购入量 − 记录粉量之和）。详情页称重校准时写入。 */
  adjustmentG?: number;
  /** 建议养豆天数（默认） */
  restDays?: number;
  /** 是否启用自订养豆期 */
  customRestDays?: boolean;
  shop?: string;
  photoBlob?: Blob;
  createdAt: string;
}

/** 分段注水的一段：该段注水量（g）与用时（秒）。 */
export interface PourStage {
  waterG: number;
  timeSec: number;
}

export interface BrewRecord {
  id: string;
  beanId?: string;
  beanName?: SourcedField<string>;
  mode: BrewMode;
  rawText: string;
  doseG?: SourcedField<number>;
  waterG?: SourcedField<number>;
  ratio?: SourcedField<string>;
  tempC?: SourcedField<number>;
  method?: SourcedField<string>;
  flavor?: SourcedField<string>;
  /** 研磨度（专业模式），如「中细」 */
  grindSize?: SourcedField<string>;
  /** 总时长（专业模式），如「2:30」 */
  brewTime?: SourcedField<string>;
  /** 分段注水方案（专业模式），每段 {水量g, 时间秒} */
  pourStages?: PourStage[];
  createdAt: string;
}

export interface AppSettings {
  key: string;
  lastBeanId?: string;
}
