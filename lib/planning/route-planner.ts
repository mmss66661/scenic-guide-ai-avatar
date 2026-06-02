import { formatMinutes } from "@/lib/utils";

import type { RoutePlan, RouteStop, UserContext } from "@/lib/types";

const routeCatalog: Record<string, RouteStop[]> = {
  highlights: [
    { name: "灵山大照壁", highlight: "入园仪式感和太湖背景合影", stayMinutes: 10 },
    { name: "五明桥", highlight: "桥影与香水海倒影", stayMinutes: 10 },
    { name: "佛足坛", highlight: "瞻仰佛足印祈福", stayMinutes: 8 },
    { name: "九龙灌浴", highlight: "核心动态景观和祈福体验", stayMinutes: 25 },
    { name: "降魔浮雕", highlight: "佛陀成道故事石刻", stayMinutes: 10 },
    { name: "阿育王柱", highlight: "佛教传播历史地标", stayMinutes: 8 },
    { name: "天下第一掌", highlight: "摸掌祈福网红打卡", stayMinutes: 10 },
    { name: "灵山大佛", highlight: "景区地标与抱佛脚体验", stayMinutes: 35 },
    { name: "灵山梵宫", highlight: "佛教艺术殿堂与吉祥颂演出", stayMinutes: 40 },
    { name: "五印坛城", highlight: "藏传佛教建筑与转经体验", stayMinutes: 25 },
    { name: "祥符禅寺", highlight: "千年古刹与历史遗存", stayMinutes: 20 },
  ],
  culture: [
    { name: "灵山大佛", highlight: "88米青铜立像与216级登云道", stayMinutes: 35 },
    { name: "佛教文化博览馆", highlight: "万佛殿与佛教发展史", stayMinutes: 25 },
    { name: "灵山梵宫", highlight: "非遗艺术殿堂与吉祥颂演出", stayMinutes: 40 },
    { name: "五印坛城", highlight: "藏传佛教曼陀罗道场", stayMinutes: 25 },
    { name: "曼飞龙塔", highlight: "南传佛教标志性建筑", stayMinutes: 15 },
    { name: "祥符禅寺", highlight: "千年禅宗祖庭与唐代遗存", stayMinutes: 20 },
    { name: "无尽意斋", highlight: "赵朴初先生纪念馆", stayMinutes: 15 },
    { name: "九龙灌浴", highlight: "佛诞故事动态景观", stayMinutes: 25 },
  ],
  photo: [
    { name: "灵山大照壁", highlight: "湖光壁影同框", stayMinutes: 10 },
    { name: "五明桥", highlight: "汉白玉桥与香水海倒影", stayMinutes: 15 },
    { name: "菩提大道", highlight: "林荫禅意拱廊", stayMinutes: 15 },
    { name: "九龙灌浴", highlight: "动态喷泉与彩虹瞬间", stayMinutes: 25 },
    { name: "灵山大佛", highlight: "夕阳佛光与太湖全景", stayMinutes: 25 },
    { name: "灵山梵宫", highlight: "建筑光影与穹顶大片", stayMinutes: 30 },
    { name: "五印坛城", highlight: "藏式金顶与香水海倒影", stayMinutes: 20 },
    { name: "曼飞龙塔", highlight: "三大语系建筑同框", stayMinutes: 15 },
  ],
  family: [
    { name: "灵山大照壁", highlight: "全家合影第一站", stayMinutes: 15 },
    { name: "佛足坛", highlight: "摸足印祈福互动", stayMinutes: 10 },
    { name: "九龙灌浴", highlight: "孩子最喜欢的动态表演", stayMinutes: 25 },
    { name: "天下第一掌", highlight: "摸佛手增福添寿", stayMinutes: 10 },
    { name: "百子戏弥勒", highlight: "亲子互动与百子合影", stayMinutes: 15 },
    { name: "灵山梵宫", highlight: "室内游览不怕晒不累", stayMinutes: 40 },
    { name: "五印坛城", highlight: "转动转经筒趣味体验", stayMinutes: 20 },
  ],
  quick: [
    { name: "灵山大照壁", highlight: "打卡拍照", stayMinutes: 8 },
    { name: "九龙灌浴", highlight: "核心看点", stayMinutes: 25 },
    { name: "天下第一掌", highlight: "摸掌祈福", stayMinutes: 8 },
    { name: "灵山大佛", highlight: "景区地标", stayMinutes: 25 },
  ],
};

type RouteOption = {
  key: string;
  label: string;
  description: string;
  stops: RouteStop[];
};

function selectRouteOptions(
  context: UserContext,
  budget: number,
): RouteOption[] {
  const prefersPhoto = context.interests?.some((item) =>
    ["摄影", "拍照", "打卡"].includes(item),
  );
  const prefersCulture = context.interests?.some((item) =>
    ["历史", "文化", "佛教", "建筑"].includes(item),
  );
  const isFamily =
    context.companions === "family" || context.companions === "elderly";

  const options: RouteOption[] = [];

  if (budget <= 60) {
    options.push({
      key: "quick",
      label: budget <= 40 ? "极速精华线" : "精华快游线",
      description: "适合时间紧张，快速打卡核心景点",
      stops: budget <= 40 ? routeCatalog.quick.slice(0, 2) : routeCatalog.quick,
    });
    return options;
  }

  if (prefersPhoto) {
    options.push({
      key: "photo",
      label: "摄影打卡线",
      description: "最佳拍照点位串联，光影时间精准推荐",
      stops:
        budget <= 90
          ? routeCatalog.photo.slice(0, 4)
          : routeCatalog.photo,
    });
  }

  if (prefersCulture) {
    options.push({
      key: "culture",
      label: "文化深度线",
      description: "聚焦佛教文化、建筑艺术与历史遗存",
      stops:
        budget <= 120
          ? routeCatalog.culture.slice(0, 3)
          : routeCatalog.culture,
    });
  }

  if (isFamily) {
    options.push({
      key: "family",
      label: "亲子轻松线",
      description: "节奏舒缓、互动丰富、老人孩子友好",
      stops:
        budget <= 90
          ? routeCatalog.family.slice(0, 3)
          : routeCatalog.family,
    });
  }

  if (!prefersPhoto) {
    options.push({
      key: "photo",
      label: "摄影打卡线",
      description: "最佳拍照点位串联",
      stops:
        budget <= 90
          ? routeCatalog.photo.slice(0, 4)
          : routeCatalog.photo.slice(0, 5),
    });
  }

  if (!prefersCulture) {
    options.push({
      key: "culture",
      label: "文化深度线",
      description: "佛教文化、建筑艺术与历史遗存",
      stops:
        budget <= 120
          ? routeCatalog.culture.slice(0, 3)
          : routeCatalog.culture.slice(0, 4),
    });
  }

  if (!isFamily) {
    options.push({
      key: "family",
      label: "亲子轻松线",
      description: "节奏舒缓、互动丰富、老少皆宜",
      stops:
        budget <= 90
          ? routeCatalog.family.slice(0, 3)
          : routeCatalog.family.slice(0, 4),
    });
  }

  if (!prefersPhoto && !prefersCulture) {
    options.unshift({
      key: "highlights",
      label: "经典导览线",
      description: "覆盖灵山胜境最精华的必看景点",
      stops:
        budget <= 90
          ? routeCatalog.highlights.slice(0, 3)
          : routeCatalog.highlights.slice(0, 5),
    });
  }

  return options.slice(0, 3);
}

export function generateRouteOptions(context: UserContext): {
  options: RouteOption[];
  defaultIndex: number;
} {
  const budget = context.timeBudgetMinutes ?? 120;
  const options = selectRouteOptions(context, budget);
  const prefersPhoto = context.interests?.some((item) =>
    ["摄影", "拍照", "打卡"].includes(item),
  );
  const photoIdx = options.findIndex((o) => o.key === "photo");
  const cultureIdx = options.findIndex((o) => o.key === "culture");

  return {
    options,
    defaultIndex: prefersPhoto
      ? Math.max(photoIdx, 0)
      : cultureIdx >= 0
        ? cultureIdx
        : 0,
  };
}

export function generateRoutePlan(
  context: UserContext,
  optionIndex?: number,
): RoutePlan {
  const { options, defaultIndex } = generateRouteOptions(context);
  const selected = options[optionIndex ?? defaultIndex] ?? options[0];
  const budget = context.timeBudgetMinutes ?? 120;
  const estimatedMinutes = selected.stops.reduce(
    (sum, stop) => sum + stop.stayMinutes,
    0,
  );

  return {
    title: selected.label,
    estimatedMinutes,
    intensity:
      context.companions === "elderly" || context.companions === "family"
        ? "low"
        : budget > 180
          ? "high"
          : "medium",
    stops: selected.stops,
    reason: `这条"${selected.label}"围绕${context.interests?.join("、") || "景区精华体验"}组织，整体约 ${formatMinutes(estimatedMinutes)}，兼顾核心景点顺路性和停留节奏。`,
    tips: [
      context.currentLocation
        ? `你当前在${context.currentLocation}，建议从就近景点衔接，减少折返。`
        : "入园后可先沿景区中轴线向核心景点推进，灵山大照壁\u2192五明桥\u2192九龙灌浴\u2192灵山大佛顺路不绕。",
      "若想看九龙灌浴（平日10:00/11:30/13:30/15:00）或梵宫《吉祥颂》（10:35/11:30/14:00/16:00），建议提前10-30分钟到场占位。",
      context.companions === "family" || context.companions === "elderly"
        ? "带老人孩子建议购买225元门票+观光车联票，无限次乘坐节省体力；素面套餐35元/位清淡适合孩子。"
        : "景区步行较多建议穿舒适运动鞋，春秋季节（3-5月、9-11月）是最佳游览时间。",
      "佛教场所请保持安静，部分区域（梵宫圣坛、博览馆）禁止使用闪光灯拍照。",
    ],
  };
}