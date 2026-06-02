"use client";

import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Languages,
  Mic,
  Sparkles,
  Volume2,
} from "lucide-react";

import { cn } from "@/lib/utils";

import type { AvatarDirective, AvatarRuntimeMeta } from "@/lib/types";

const emotionStyles: Record<AvatarDirective["emotion"], string> = {
  warm: "from-amber-300/40 via-emerald-300/20 to-transparent",
  lively: "from-sky-300/40 via-cyan-300/20 to-transparent",
  professional: "from-emerald-300/35 via-teal-300/15 to-transparent",
  amazed: "from-fuchsia-300/40 via-orange-300/20 to-transparent",
  mysterious: "from-violet-300/40 via-indigo-300/15 to-transparent",
  caring: "from-rose-300/40 via-amber-200/15 to-transparent",
};

type AvatarStageProps = {
  directive: AvatarDirective;
  scenicName: string;
  currentLocation?: string;
};

export function AvatarStage({
  directive,
  scenicName,
  currentLocation,
}: AvatarStageProps) {
  const [avatarMeta] = useState<AvatarRuntimeMeta | null>(null);
  const lastTextRef = useRef<string>("");

  useEffect(() => {
    if (
      !directive.text ||
      directive.text === lastTextRef.current
    ) {
      return;
    }

    lastTextRef.current = directive.text;
  }, [directive.text]);

  return (
    <section className="relative overflow-hidden rounded-[32px] border border-white/10 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.25),transparent_40%),linear-gradient(180deg,#081214,#04060b)] p-6 shadow-[0_30px_120px_rgba(0,0,0,0.45)]">
      <div
        className={cn(
          "absolute inset-x-8 top-8 h-48 rounded-full bg-gradient-to-b blur-3xl",
          emotionStyles[directive.emotion],
        )}
      />

      <div className="relative z-10 flex items-center justify-between text-xs text-white/60">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
          <Sparkles className="size-3.5 text-emerald-300" />
          数字人状态：{directive.status}
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
          <Languages className="size-3.5 text-sky-300" />
          语音模式：{directive.speakMode}
        </div>
      </div>

      <div className="relative z-10 mt-10 flex min-h-[420px] flex-col items-center justify-center">
        <div className="relative flex h-72 w-72 items-center justify-center rounded-full border border-white/10 bg-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="absolute inset-5 rounded-full border border-emerald-300/20" />
          <div className="absolute inset-10 rounded-full border border-dashed border-white/10" />
          <div className="absolute inset-14 rounded-full bg-gradient-to-b from-white/8 to-white/0" />
          <div className="absolute bottom-12 h-16 w-32 rounded-full bg-emerald-300/10 blur-2xl" />
          <Bot className="size-28 text-white/90" strokeWidth={1.2} />
        </div>

        <div className="mt-8 grid w-full gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-white/50">景区</p>
            <p className="mt-2 text-sm font-medium text-white">{scenicName}</p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-white/50">当前位置</p>
            <p className="mt-2 text-sm font-medium text-white">
              {currentLocation ?? "尚未定位"}
            </p>
          </div>
          <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
            <p className="text-xs text-white/50">数字人情绪</p>
            <p className="mt-2 text-sm font-medium text-white">
              {directive.emotion}
            </p>
          </div>
        </div>
      </div>

      <div className="relative z-10 mt-6 flex flex-wrap gap-3 text-sm text-white/80">
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2">
          <Volume2 className="size-4 text-amber-300" />
          {directive.text ? "正在处理语音回复" : "等待用户提问"}
        </div>
        <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2">
          <Mic className="size-4 text-emerald-300" />
          支持语音输入
        </div>
      </div>
    </section>
  );
}