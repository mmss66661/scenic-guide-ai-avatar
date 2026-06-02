import type { Metadata } from "next";

import { ChatShell } from "@/components/dashboard/chat-shell";

export const metadata: Metadata = {
  title: "景区导览服务AI数字人",
  description: "面向 2026 软件杯 A5 赛题的灵山胜境 AI 数字人导览演示系统。",
};

export default function DashboardPage() {
  return <ChatShell />;
}
