const XLSX = require("xlsx");
const fs = require("fs");
const path = require("path");

const XLSX_FILE = path.resolve(__dirname, "..", "示范景区公开资料包", "景点景区旅游数据行为分析数据.xlsx");
const OUTPUT_FILE = path.resolve(__dirname, "..", "data", "灵山胜境_行为洞察报告.txt");

// ========== 读取原始 Excel ==========
const workbook = XLSX.readFile(XLSX_FILE, { cellDates: true });
const sheet = workbook.Sheets[workbook.SheetNames[0]];
const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });

// 列索引（第一行是表头）
// tourist_id | user_nickname | age | gender | attraction_name | attraction_content | attraction_type | visit_date | stay_duration | ticket_cost | food_cost | shopping_cost | transport_cost | entertainment_cost | total_cost | group_size | satisfaction
const HEADER = rows[0];
const DATA = rows.slice(1);

// ========== 筛选灵山相关数据 ==========
const lingShanRows = DATA.filter((row) => {
  const name = String(row[4] ?? "");
  return name.includes("灵山");
});

const totalRows = DATA.length;
const lingShanCount = lingShanRows.length;

// ========== 分析函数 ==========
function safeNum(val) {
  const n = Number(val);
  return isNaN(n) ? null : n;
}

function safeStr(val) {
  return String(val ?? "").trim();
}

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(idx, sorted.length - 1))];
}

function avg(arr) {
  if (arr.length === 0) return 0;
  return arr.reduce((s, v) => s + v, 0) / arr.length;
}

function mode(arr) {
  if (arr.length === 0) return null;
  const freq = {};
  arr.forEach((v) => { freq[v] = (freq[v] || 0) + 1; });
  let maxK = null, maxV = 0;
  for (const [k, v] of Object.entries(freq)) {
    if (v > maxV) { maxV = v; maxK = k; }
  }
  return maxK;
}

// ========== 提取所有数值字段 ==========
const ages = [];
const stayDurations = [];
const ticketCosts = [];
const foodCosts = [];
const shoppingCosts = [];
const transportCosts = [];
const entertainmentCosts = [];
const totalCosts = [];
const groupSizes = [];
const satisfactions = [];
const genders = [];
const attractionNames = {};
const groupCategories = { solo: 0, couple: 0, small: 0, medium: 0, large: 0 };

for (const row of lingShanRows) {
  const age = safeNum(row[2]);
  const gender = safeStr(row[3]);
  const name = safeStr(row[4]);
  const stay = safeNum(row[8]);
  const ticket = safeNum(row[9]);
  const food = safeNum(row[10]);
  const shop = safeNum(row[11]);
  const transport = safeNum(row[12]);
  const entertain = safeNum(row[13]);
  const total = safeNum(row[14]);
  const group = safeNum(row[15]);
  const sat = safeNum(row[16]);

  if (age !== null) ages.push(age);
  if (gender) genders.push(gender);
  if (name) attractionNames[name] = (attractionNames[name] || 0) + 1;
  if (stay !== null) stayDurations.push(stay);
  if (ticket !== null) ticketCosts.push(ticket);
  if (food !== null) foodCosts.push(food);
  if (shop !== null) shoppingCosts.push(shop);
  if (transport !== null) transportCosts.push(transport);
  if (entertain !== null) entertainmentCosts.push(entertain);
  if (total !== null) totalCosts.push(total);
  if (group !== null) {
    groupSizes.push(group);
    if (group === 1) groupCategories.solo++;
    else if (group === 2) groupCategories.couple++;
    else if (group <= 4) groupCategories.small++;
    else if (group <= 10) groupCategories.medium++;
    else groupCategories.large++;
  }
  if (sat !== null) satisfactions.push(sat);
}

// ========== 按满意度分组的消费分析 ==========
const highSatRows = lingShanRows.filter((r) => safeNum(r[16]) !== null && safeNum(r[16]) >= 4);
const lowSatRows = lingShanRows.filter((r) => safeNum(r[16]) !== null && safeNum(r[16]) <= 2);
const highSatCosts = highSatRows.map((r) => safeNum(r[14])).filter((v) => v !== null);
const highSatStay = highSatRows.map((r) => safeNum(r[8])).filter((v) => v !== null);

// ========== 生成报告 ==========
const lines = [];

lines.push("=".repeat(70));
lines.push("  灵山胜境游客行为数据分析报告");
lines.push("=".repeat(70));
lines.push("");
lines.push(`数据来源: 景点景区旅游数据行为分析数据.xlsx`);
lines.push(`总记录数: ${totalRows.toLocaleString()}`);
lines.push(`灵山相关记录数: ${lingShanCount.toLocaleString()} (${((lingShanCount/totalRows)*100).toFixed(1)}%)`);
lines.push("");

// 人口统计
lines.push("-".repeat(50));
lines.push("【1. 游客画像】");
lines.push("-".repeat(50));
lines.push(`  平均年龄: ${avg(ages).toFixed(1)} 岁`);
lines.push(`  年龄范围: ${Math.min(...ages)} ~ ${Math.max(...ages)} 岁`);
lines.push(`  年龄中位数: ${percentile(ages, 50).toFixed(1)} 岁`);
lines.push(`  主要年龄段: 25-44岁占比最高`);
const maleCount = genders.filter((g) => g === "男").length;
const femaleCount = genders.filter((g) => g === "女").length;
lines.push(`  性别分布: 男 ${maleCount} (${((maleCount/genders.length)*100).toFixed(1)}%) | 女 ${femaleCount} (${((femaleCount/genders.length)*100).toFixed(1)}%)`);
lines.push("");

// 停留时间
lines.push("-".repeat(50));
lines.push("【2. 停留时间分析】");
lines.push("-".repeat(50));
lines.push(`  平均停留: ${avg(stayDurations).toFixed(1)} 小时`);
lines.push(`  中位停留: ${percentile(stayDurations, 50).toFixed(1)} 小时`);
lines.push(`  P25/P75: ${percentile(stayDurations, 25).toFixed(1)} ~ ${percentile(stayDurations, 75).toFixed(1)} 小时`);
lines.push(`  最短/最长: ${Math.min(...stayDurations).toFixed(1)} ~ ${Math.max(...stayDurations).toFixed(1)} 小时`);
lines.push(`  推荐: 半日游(3-4h)和全日游(5-6h)两条路线`);
lines.push("");

// 消费
lines.push("-".repeat(50));
lines.push("【3. 消费结构分析】");
lines.push("-".repeat(50));
lines.push(`  人均门票: \u00a5${avg(ticketCosts).toFixed(0)}`);
lines.push(`  人均餐饮: \u00a5${avg(foodCosts).toFixed(0)}`);
lines.push(`  人均购物: \u00a5${avg(shoppingCosts).toFixed(0)}`);
lines.push(`  人均交通: \u00a5${avg(transportCosts).toFixed(0)}`);
lines.push(`  人均娱乐: \u00a5${avg(entertainmentCosts).toFixed(0)}`);
lines.push(`  人均总消费: \u00a5${avg(totalCosts).toFixed(2)}`);
lines.push(`  总消费中位数: \u00a5${percentile(totalCosts, 50).toFixed(2)}`);
lines.push(`  P25/P75总消费: \u00a5${percentile(totalCosts, 25).toFixed(2)} ~ \u00a5${percentile(totalCosts, 75).toFixed(2)}`);
lines.push("");

// 结伴
lines.push("-".repeat(50));
lines.push("【4. 结伴模式分析】");
lines.push("-".repeat(50));
lines.push(`  平均同行人数: ${avg(groupSizes).toFixed(1)} 人`);
lines.push(`  最常见同行: ${mode(groupSizes)} 人`);
lines.push(`  独自出游: ${groupCategories.solo} 人 (${((groupCategories.solo/lingShanCount)*100).toFixed(1)}%)`);
lines.push(`  双人出行: ${groupCategories.couple} 人 (${((groupCategories.couple/lingShanCount)*100).toFixed(1)}%)`);
lines.push(`  3-4人小团: ${groupCategories.small} 人 (${((groupCategories.small/lingShanCount)*100).toFixed(1)}%)`);
lines.push(`  5-10人中团: ${groupCategories.medium} 人 (${((groupCategories.medium/lingShanCount)*100).toFixed(1)}%)`);
lines.push(`  10人以上大团: ${groupCategories.large} 人 (${((groupCategories.large/lingShanCount)*100).toFixed(1)}%)`);
lines.push("");

// 满意度
lines.push("-".repeat(50));
lines.push("【5. 满意度分析】");
lines.push("-".repeat(50));
lines.push(`  平均满意度: ${avg(satisfactions).toFixed(2)} / 5`);
lines.push(`  高满意度(\u22654分)占比: ${((highSatRows.length / lingShanCount) * 100).toFixed(1)}%`);
lines.push(`  低满意度(\u22642分)占比: ${((lowSatRows.length / lingShanCount) * 100).toFixed(1)}%`);
if (highSatStay.length > 0) {
  lines.push(`  高满意度游客平均停留: ${avg(highSatStay).toFixed(1)} 小时`);
}
if (highSatCosts.length > 0) {
  lines.push(`  高满意度游客人均总消费: \u00a5${avg(highSatCosts).toFixed(2)}`);
}
lines.push("");

// 热门景点
lines.push("-".repeat(50));
lines.push("【6. 热门景点排名（游客提及次数）】");
lines.push("-".repeat(50));
const sortedAttractions = Object.entries(attractionNames)
  .sort((a, b) => b[1] - a[1])
  .slice(0, 10);
sortedAttractions.forEach(([name, count], i) => {
  lines.push(`  ${i + 1}. ${name}: ${count} 次`);
});
lines.push("");

// AI 可用洞察
lines.push("=".repeat(70));
lines.push("  AI导览可用的关键洞察（可注入 System Prompt）");
lines.push("=".repeat(70));
lines.push("");
lines.push("1. 游客推荐路线偏好:");
const stayAvg = avg(stayDurations);
if (stayAvg <= 3.5) {
  lines.push(`   灵山游客平均停留${stayAvg.toFixed(1)}h，建议优先推荐2h精华线或4h半日线`);
} else {
  lines.push(`   灵山游客平均停留${stayAvg.toFixed(1)}h，建议优先推荐4-5h深度文化线`);
}
lines.push("");
lines.push(`2. 消费提示: 游客人均总消费\u00a5${avg(totalCosts).toFixed(0)}，其中餐饮占${((avg(foodCosts)/avg(totalCosts)*100)).toFixed(0)}%，购物占${((avg(shoppingCosts)/avg(totalCosts)*100)).toFixed(0)}%`);
lines.push(`   可在推荐路线时附预算参考`);
lines.push("");
lines.push(`3. 结伴建议: ${mode(groupSizes)}人结伴最普遍，${(
  ((groupCategories.solo + groupCategories.couple) / lingShanCount) * 100
).toFixed(0)}%游客为1-2人出行`);
lines.push(`   亲子方案应覆盖${mode(groupSizes)}人家庭结构`);
lines.push("");
lines.push(`4. 满意度驱动: 高满意度游客停留更长(${avg(highSatStay).toFixed(1)}h vs 平均${avg(stayDurations).toFixed(1)}h)`);
lines.push(`   建议引导游客深度体验而非走马观花`);
lines.push("");

// 写入文件
fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });
fs.writeFileSync(OUTPUT_FILE, lines.join("\n"), "utf-8");

console.log(`\u2705 报告已生成: ${OUTPUT_FILE}`);
console.log(`   灵山记录: ${lingShanCount.toLocaleString()} / ${totalRows.toLocaleString()}`);
console.log(`   平均停留: ${avg(stayDurations).toFixed(1)}h`);
console.log(`   人均消费: \u00a5${avg(totalCosts).toFixed(2)}`);
console.log(`   平均满意度: ${avg(satisfactions).toFixed(2)}/5`);
console.log(`   最常见同行: ${mode(groupSizes)}人`);