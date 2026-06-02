import type { NextConfig } from "next";

const isVercel = process.env.VERCEL === "1";

const nextConfig: NextConfig = {
  // Windows 本地使用自定义目录避免 .next 权限锁定
  // Vercel 上必须用默认 .next 目录
  distDir: isVercel ? undefined : ".next-cache",
};

export default nextConfig;
