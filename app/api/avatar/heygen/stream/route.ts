export async function POST() {
  return Response.json({
    error: "LiveAvatar 服务不可用，已切换至本地演示模式。",
    ready: false,
    provider: "heygen",
    mode: "local-demo",
  });
}