# 喝完的豆子仍能记录 — 排查与修复记录

> 记录一个「喝完的豆子还能被记录」的 bug：现象、根因、修复与教训。
> 结论先行：**校验用了组件里缓存的记录数据（旧数据），导致"喝完"判断漏判。改成保存前实时查询最新记录重算剩余量即可。**

---

## 1. 问题现象

给一包已经喝完的豆子记录冲煮时，界面**弹出了「这包豆子已经喝完了，不能再记录」的提示**，但这条记录**还是被保存进了历史**。

期望行为是：点击保存 → 发现豆子已喝完 → **当场截断**，既不提示成功、也不写入任何数据。

---

## 2. 根因分析

「记一杯」页面的"喝完校验"，判断剩余量用的是**组件里缓存的记录数据**（`brews` 这个 state），而不是实时数据。

这个缓存只会在组件挂载时加载一次，之后不会跟着新保存的记录刷新。于是出现时序问题：

1. 用户在别的页面（详情页 / 历史）刚记了一杯，把这包豆的剩余量记到了 0；
2. 或者在同一页面连续记了多杯；
3. 此时「记一杯」组件里的 `brews` 缓存**还是旧的**（不含刚才那几杯）；
4. 用旧数据算剩余量，算出来还剩一点（> 0），校验条件 `remainingOf <= 0` 不成立；
5. 校验漏过，记录被正常保存。

一句话：**派生值（剩余量）的判断，必须基于最新的记录全集；依赖缓存就会漏判。**

---

## 3. 修复方法

改 `src/components/BrewRecorder.tsx` 的 `handleSave`，校验前实时查询最新记录。

**修改前（用缓存的 brews）：**
```ts
const matched = resolvedBeanName ? beans.find((bean) => bean.name === resolvedBeanName.value) : undefined;

// 已喝完的豆子不能再记录
if (matched && matched.purchaseWeightG !== undefined && remainingOf(matched, brews) <= 0) {
  setHint('这包豆子已经喝完了，不能再记录。');
  return;
}
```

**修改后（实时查询最新记录）：**
```ts
const matched = resolvedBeanName ? beans.find((bean) => bean.name === resolvedBeanName.value) : undefined;

// 已喝完的豆子不能再记录：用最新记录实时计算剩余量（缓存的 brews 可能是旧的，会漏判）
const latestBrews = await listBrews();
if (matched && matched.purchaseWeightG !== undefined && remainingOf(matched, latestBrews) <= 0) {
  setHint('这包豆子已经喝完了，不能再记录。');
  return;
}
```

改动要点：

| 项 | 说明 |
|---|---|
| `await listBrews()` | 保存前从 IndexedDB 实时取最新记录，而不是读组件缓存 |
| `return` | 在 `saveBrew` 之前，保证命中校验时彻底截断、不写入 |
| 只改这一处 | 其余组件（豆仓折叠、下拉标注等）不动 |

---

## 4. 验证

- `npm run build` 通过（`tsc -b && vite build` 零错误）。
- 用户用豆仓「已喝完」折叠区里的豆子测试：记一杯选中它点保存，只弹出「已经喝完」提示，历史里不再新增记录。

---

## 5. 经验教训

1. **校验类逻辑不要依赖组件缓存状态**，尤其当缓存不是"实时"的时候——要用实时数据源。
2. **派生值（剩余量、余额、计数等）的判断必须基于最新全集**，否则会出现"旧数据漏判"。
3. 这类"看似有拦截但还是生效"的 bug，常见根因是**判断用了过期的快照**，而不是拦截逻辑本身写错。
4. 排查时先想"判断用的数据是哪一刻的"，往往比纠结判断逻辑更快定位。
