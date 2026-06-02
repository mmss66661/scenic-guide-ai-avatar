"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Clock3,
  Cpu,
  Globe,
  MapPin,
  Mic,
  MicOff,
  RefreshCw,
  Route,
  SendHorizonal,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";

import { AvatarStage } from "@/components/digital-human/avatar-stage";
import { Button } from "@/components/ui/button";
import { MarkdownRenderer } from "@/components/dashboard/markdown-renderer";
import { quickQuestions, scenicName } from "@/text/ling-shan-knowledge";
import { isBrowserAsrSupported, createBrowserRecognizer } from "@/lib/speech/asr";
import { speakWithBrowser } from "@/lib/speech/tts";

import type {
  AvatarDirective,
  ChatMessage,
  ChatResponse,
  RoutePlan,
  UserContext,
} from "@/lib/types";
import { cn, formatMinutes } from "@/lib/utils";

type RouteOptionItem = {
  key: string;
  label: string;
  description: string;
  stops: Array<{ name: string; highlight: string; stayMinutes: number }>;
};

const defaultDirective: AvatarDirective = {
  provider: "mock",
  status: "welcome",
  emotion: "warm",
  speakMode: "tts",
  voice: "cosyvoice",
  text: "你好，欢迎来到灵山胜境，我可以为你介绍景点、规划路线或推荐拍照点。",
};

const languages = [
  { code: "zh", label: "中文", flag: "🇨🇳" },
  { code: "en", label: "English", flag: "🇬🇧" },
  { code: "ja", label: "日本語", flag: "🇯🇵" },
] as const;

const initialMessages: ChatMessage[] = [
  {
    role: "assistant",
    content:
      "你好，我是灵山胜境 AI 数字导游岚溪。你可以直接问我景点介绍、路线规划、当前位置导览，或者点下面的快捷问题开始。",
  },
];

export function ChatShell() {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [userContext, setUserContext] = useState<UserContext>({
    scenicName,
    language: "zh",
    timeBudgetMinutes: 120,
    interests: ["摄影", "文化"],
    companions: "family",
  });
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [useStream, setUseStream] = useState(true);
  const [directive, setDirective] = useState<AvatarDirective>(defaultDirective);
  const [response, setResponse] = useState<ChatResponse | null>(null);
  const [avatarStatus, setAvatarStatus] = useState<{
    provider: "heygen" | "minimax" | "mock";
    ready: boolean;
    mode: "platform" | "local-demo";
  } | null>(null);

  // Voice state
  const [isListening, setIsListening] = useState(false);
  const [asrSupported, setAsrSupported] = useState(false);
  const recognitionRef = useRef<SpeechRecognition | null>(null);

  // Route options state
  const [routeOptionsOpen, setRouteOptionsOpen] = useState(false);
  const [routeOptions, setRouteOptions] = useState<RouteOptionItem[]>([]);

  // Language toggle
  const [langOpen, setLangOpen] = useState(false);

  useEffect(() => {
    setAsrSupported(isBrowserAsrSupported());
  }, []);

  useEffect(() => {
    async function loadAvatarStatus() {
      const result = await fetch("/api/avatar/session");
      const payload = (await result.json()) as {
        provider: "heygen" | "minimax" | "mock";
        ready: boolean;
        mode: "platform" | "local-demo";
      };
      setAvatarStatus(payload);
    }

    void loadAvatarStatus();
  }, []);

  const statusLabel = useMemo(() => {
    if (loading) return "思考中";
    if (streamingText) return "回复中...";
    return directive.status === "welcome" ? "待命中" : "讲解中";
  }, [directive.status, loading, streamingText]);

  // Multi-language label
  const langLabel = useMemo(() => {
    const current = languages.find((l) => l.code === userContext.language);
    return current ? `${current.flag} ${current.label}` : "🌐 中文";
  }, [userContext.language]);

  function switchLanguage(code: "zh" | "en" | "ja") {
    setUserContext((prev) => ({ ...prev, language: code }));
    setLangOpen(false);
  }

  // Voice recognition
  function startListening() {
    const recognizer = createBrowserRecognizer(
      userContext.language === "en"
        ? "en-US"
        : userContext.language === "ja"
          ? "ja-JP"
          : "zh-CN",
    );
    if (!recognizer) return;

    recognitionRef.current = recognizer;

    recognizer.onresult = (event: SpeechRecognitionEvent) => {
      const transcript = event.results[0]?.[0]?.transcript;
      if (transcript) {
        setInput(transcript);
        submitMessage(transcript);
      }
      setIsListening(false);
    };

    recognizer.onerror = () => {
      setIsListening(false);
    };

    recognizer.onend = () => {
      setIsListening(false);
    };

    setIsListening(true);
    recognizer.start();
  }

  function stopListening() {
    recognitionRef.current?.stop();
    setIsListening(false);
  }

  function speakMessage(text: string) {
    const langMap: Record<string, string> = {
      zh: "zh-CN",
      en: "en-US",
      ja: "ja-JP",
    };
    speakWithBrowser(text, langMap[userContext.language ?? "zh"] ?? "zh-CN");
  }

  // Fetch route options
  async function fetchRouteOptions() {
    try {
      const result = await fetch("/api/route-planning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "demo-session",
          currentLocation: userContext.currentLocation,
          interests: userContext.interests,
          timeBudgetMinutes: userContext.timeBudgetMinutes ?? 120,
          companions: userContext.companions,
          visitedSpots: userContext.visitedSpots,
        }),
      });
      const data = (await result.json()) as {
        options: RouteOptionItem[];
        defaultIndex: number;
      };
      setRouteOptions(data.options);
      setRouteOptionsOpen(true);
    } catch {
      // fallback
    }
  }

  async function submitMessage(nextInput: string) {
    const text = nextInput.trim();
    if (!text) return;

    const userMessage: ChatMessage = {
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    setLoading(true);
    setStreamingText("");
    setInput("");
    setMessages((prev) => [...prev, userMessage]);

    if (useStream) {
      await submitStreaming(text, userMessage);
    } else {
      await submitNormal(text, userMessage);
    }
  }

  async function submitStreaming(text: string, userMessage: ChatMessage) {
    try {
      const result = await fetch("/api/chat/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "demo-session",
          input: text,
          messages: [...messages, userMessage],
          userContext,
        }),
      });

      const reader = result.body?.getReader();
      if (!reader) {
        setLoading(false);
        return;
      }

      const decoder = new TextDecoder();
      let buffer = "";
      let fullReply = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith("data: ")) continue;
          const data = trimmed.slice(6);

          try {
            const parsed = JSON.parse(data) as {
              type: string;
              content?: string;
              meta?: { provider: string; model: string; mode: string };
              context?: UserContext;
              citations?: Array<{ id: string; title: string; content: string; score: number; source: string; category: string }>;
              routePlan?: RoutePlan;
              avatarDirective?: AvatarDirective;
              message?: string;
            };

            if (parsed.type === "text" && parsed.content) {
              fullReply += parsed.content;
              setStreamingText(fullReply);
            }

            if (parsed.type === "done") {
              setMessages((prev) => [
                ...prev,
                {
                  role: "assistant",
                  content: fullReply,
                  timestamp: new Date().toISOString(),
                },
              ]);
              setStreamingText("");

              if (parsed.context) setUserContext(parsed.context);
              if (parsed.avatarDirective) setDirective(parsed.avatarDirective);

              setResponse({
                reply: fullReply,
                locale: (parsed.context?.language ?? "zh") as "zh" | "en" | "ja",
                suggestions: [],
                routePlan: parsed.routePlan,
                citations: (parsed.citations ?? []) as ChatResponse["citations"],
                updatedContext: (parsed.context ?? userContext) as UserContext,
                avatarDirective: (parsed.avatarDirective ?? defaultDirective) as AvatarDirective,
                runtimeMeta: {
                  llm: {
                    provider: (parsed.meta?.provider ?? "mimo") as "mimo",
                    model: parsed.meta?.model ?? "mimo-v2.5-pro",
                    mode: (parsed.meta?.mode ?? "llm") as "llm" | "fallback",
                  },
                  avatar: avatarStatus ?? {
                    provider: "mock",
                    ready: false,
                    mode: "local-demo",
                  },
                },
              });
            }

            if (parsed.type === "error") {
              setMessages((prev) => [
                ...prev,
                {
                  role: "assistant",
                  content: fullReply || "抱歉，对话出了点问题，请重试。",
                  timestamp: new Date().toISOString(),
                },
              ]);
              setStreamingText("");
            }
          } catch {
            // skip
          }
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "抱歉，流式传输中断，请重试。",
          timestamp: new Date().toISOString(),
        },
      ]);
      setStreamingText("");
    } finally {
      setLoading(false);
    }
  }

  async function submitNormal(text: string, userMessage: ChatMessage) {
    try {
      const result = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: "demo-session",
          input: text,
          messages: [...messages, userMessage],
          userContext,
        }),
      });

      const payload = (await result.json()) as ChatResponse;
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: payload.reply,
          timestamp: new Date().toISOString(),
        },
      ]);
      setUserContext(payload.updatedContext);
      setDirective(payload.avatarDirective);
      setResponse(payload);
    } finally {
      setLoading(false);
    }
  }

  function selectRouteOption(index: number) {
    setRouteOptionsOpen(false);
    const option = routeOptions[index];
    if (!option) return;
    const routeText = `选择"${option.label}"，请帮我详细说明这条路线`;
    submitMessage(routeText);
  }

  return (
    <div className="grid min-h-screen gap-6 bg-[#030712] px-4 py-6 text-white lg:grid-cols-[1.15fr_0.85fr] lg:px-6">
      {/* Left Panel */}
      <div className="space-y-6">
        <div className="rounded-[32px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/10 px-4 py-2 text-xs font-medium text-emerald-200">
              <Sparkles className="size-3.5" />
              2026 软件杯 A5 赛题演示版
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/70">
              <Clock3 className="size-3.5 text-amber-300" />
              状态：{statusLabel}
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/70">
              <MapPin className="size-3.5 text-sky-300" />
              {userContext.currentLocation ?? "未设置当前位置"}
            </span>
          </div>

          <div className="mt-6 max-w-3xl">
            <h1 className="text-4xl font-semibold tracking-tight text-white">
              景区导览服务 AI 数字人
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-white/65">
              以灵山胜境示范知识库为底座，融合数字人、RAG、多轮记忆与路线规划，
              为游客提供可讲解、可推荐、可陪伴的智慧导览体验。
            </p>
          </div>
        </div>

        <AvatarStage
          directive={directive}
          scenicName={scenicName}
          currentLocation={userContext.currentLocation}
        />
      </div>

      {/* Right Panel */}
      <section className="flex h-[80vh] flex-col overflow-hidden rounded-[32px] border border-white/10 bg-white/[0.04] p-6 backdrop-blur">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <p className="text-sm text-white/50">当前会话</p>
            <h2 className="mt-1 text-xl font-semibold">岚溪导览中</h2>
          </div>
          <div className="flex items-center gap-2">
            {/* Language Switch */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setLangOpen(!langOpen)}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-2 text-xs text-white/70 transition hover:bg-white/10"
              >
                <Globe className="size-3.5" />
                {langLabel}
              </button>
              {langOpen ? (
                <div className="absolute right-0 top-full z-20 mt-2 w-36 rounded-2xl border border-white/10 bg-[#0a0f14] p-2 shadow-xl">
                  {languages.map((lang) => (
                    <button
                      key={lang.code}
                      type="button"
                      onClick={() => switchLanguage(lang.code)}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs transition",
                        userContext.language === lang.code
                          ? "bg-emerald-400/10 text-emerald-200"
                          : "text-white/70 hover:bg-white/5",
                      )}
                    >
                      <span>{lang.flag}</span>
                      <span>{lang.label}</span>
                      {userContext.language === lang.code ? (
                        <Check className="ml-auto size-3 text-emerald-400" />
                      ) : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>

            {/* Stream toggle */}
            <button
              type="button"
              onClick={() => setUseStream(!useStream)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs transition",
                useStream
                  ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
                  : "border-white/10 bg-white/5 text-white/50",
              )}
            >
              <RefreshCw className="size-3.5" />
              流式
            </button>

            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-4 py-2 text-xs text-white/70">
              <Volume2 className="size-3.5 text-emerald-300" />
              {directive.provider === "mock"
                ? "本地演示数字人"
                : directive.provider}
            </div>
          </div>
        </div>

        {/* Messages + Citations + Runtime (scrollable) */}
        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 min-h-0">
          {messages.map((message, index) => (
            <div
              key={`${message.role}-${index}`}
              className={cn(
                "rounded-3xl border p-4 text-sm leading-7",
                message.role === "assistant"
                  ? "border-emerald-400/10 bg-emerald-400/10 text-white"
                  : "border-white/10 bg-white/5 text-white/90",
              )}
            >
              <div className="flex items-center justify-between">
                <p className="mb-2 text-xs uppercase tracking-[0.24em] text-white/45">
                  {message.role === "assistant" ? "数字人" : "游客"}
                </p>
                {message.role === "assistant" ? (
                  <button
                    type="button"
                    onClick={() => speakMessage(message.content)}
                    className="rounded-full p-1 text-white/40 transition hover:bg-white/10 hover:text-white/70"
                    title="语音播报"
                  >
                    <Volume2 className="size-3.5" />
                  </button>
                ) : null}
              </div>
              <MarkdownRenderer content={message.content} />
            </div>
          ))}

          {/* Streaming text */}
          {streamingText ? (
            <div className="rounded-3xl border border-emerald-400/10 bg-emerald-400/10 p-4 text-sm leading-7 text-white">
              <p className="mb-2 text-xs uppercase tracking-[0.24em] text-white/45">
                数字人
              </p>
              <div className="inline">
                <MarkdownRenderer content={streamingText} />
                <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-emerald-400 align-text-bottom" />
              </div>
            </div>
          ) : null}

          {loading && !streamingText ? (
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4 text-sm text-white/60 animate-pulse">
              岚溪正在整理知识库与路线建议...
            </div>
          ) : null}

          {/* Citations & Route (scroll with messages) */}
          {response ? (
            <div className="grid gap-3 xl:grid-cols-2">
              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <p className="text-xs text-white/45">知识引用</p>
                <div className="mt-3 space-y-2">
                  {response.citations.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-white/10 bg-black/20 p-3"
                    >
                      <p className="text-sm font-medium text-white">
                        {item.title}
                      </p>
                      <p className="mt-1 text-xs text-white/55">{item.source}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-white/45">路线建议</p>
                  <button
                    type="button"
                    onClick={fetchRouteOptions}
                    className="inline-flex items-center gap-1 rounded-full border border-amber-400/20 bg-amber-400/10 px-2 py-1 text-xs text-amber-200 transition hover:bg-amber-400/20"
                  >
                    <Route className="size-3" />
                    更多方案
                  </button>
                </div>
                {response.routePlan ? (
                  <div className="mt-3 space-y-2">
                    <p className="text-sm font-medium text-white">
                      {response.routePlan.title}
                    </p>
                    <p className="text-sm text-white/75">
                      {response.routePlan.stops
                        .map((stop) => stop.name)
                        .join(" -> ")}
                    </p>
                    <p className="text-xs text-white/55">
                      {response.routePlan.reason}
                    </p>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-white/65">
                    当前回答以讲解为主。你可以继续问我"帮我规划路线"或"我现在在 XX，下一站去哪"。
                  </p>
                )}
              </div>
            </div>
          ) : null}

          {/* Runtime Status (scroll with messages) */}
          {response ? (
            <div className="rounded-3xl border border-white/10 bg-white/5 p-4">
              <p className="text-xs text-white/45">运行时状态</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs text-white/75">
                  <Cpu className="size-3.5 text-emerald-300" />
                  LLM：{response.runtimeMeta.llm.provider} /{" "}
                  {response.runtimeMeta.llm.mode}
                </span>
                <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/20 px-3 py-2 text-xs text-white/75">
                  <Volume2 className="size-3.5 text-amber-300" />
                  Avatar：{response.runtimeMeta.avatar.provider} /{" "}
                  {response.runtimeMeta.avatar.mode}
                </span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Quick Questions & Context */}
        <div className="mt-4 grid shrink-0 gap-3 rounded-3xl border border-white/10 bg-white/5 p-4 xl:grid-cols-2">
          <div>
            <p className="text-xs text-white/45">快捷提问</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {quickQuestions.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => submitMessage(question)}
                  className="rounded-full border border-white/10 bg-white/5 px-3 py-2 text-left text-xs text-white/75 transition hover:bg-white/10"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-white/10 bg-[#061112] p-4">
            <p className="text-xs text-white/45">游客画像摘要</p>
            <p className="text-sm text-white/80">
              偏好：{userContext.interests?.join("、") || "未设置"}
            </p>
            <p className="text-sm text-white/80">
              预算：{formatMinutes(userContext.timeBudgetMinutes ?? 120)}
            </p>
            <p className="text-sm text-white/80">
              语言：{langLabel}
            </p>
            <p className="text-sm text-white/80">
              同行：{userContext.companions ?? "solo"}
            </p>
            <p className="text-sm text-white/80">
              数字人引擎：
              {avatarStatus
                ? `${avatarStatus.provider} / ${avatarStatus.mode}`
                : "加载中"}
            </p>
          </div>
        </div>

        {/* Input Area */}
        <form
          className="mt-4 flex gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void submitMessage(input);
          }}
        >
          {asrSupported ? (
            <button
              type="button"
              onClick={isListening ? stopListening : startListening}
              className={cn(
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-full border transition",
                isListening
                  ? "border-red-400/40 bg-red-400/20 text-red-300 animate-pulse"
                  : "border-white/10 bg-black/25 text-white/50 hover:bg-white/10",
              )}
              title={isListening ? "停止录音" : "语音输入"}
            >
              {isListening ? (
                <MicOff className="size-5" />
              ) : (
                <Mic className="size-5" />
              )}
            </button>
          ) : null}
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="例如：我现在在九龙灌浴，帮我安排接下来的 2 小时路线"
            className="h-12 flex-1 rounded-full border border-white/10 bg-black/25 px-5 text-sm text-white outline-none ring-0 placeholder:text-white/35"
          />
          <Button type="submit" disabled={loading}>
            <SendHorizonal className="mr-2 size-4" />
            发送
          </Button>
        </form>
      </section>

      {/* Route Options Modal */}
      {routeOptionsOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-[32px] border border-white/10 bg-[#0a0f14] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">
                选择路线方案
              </h3>
              <button
                type="button"
                onClick={() => setRouteOptionsOpen(false)}
                className="rounded-full p-2 text-white/50 transition hover:bg-white/10"
              >
                <X className="size-5" />
              </button>
            </div>
            <p className="mt-2 text-sm text-white/60">
              根据你的兴趣偏好和时间预算，为你推荐以下路线：
            </p>
            <div className="mt-4 space-y-3">
              {routeOptions.map((option, index) => (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => selectRouteOption(index)}
                  className="w-full rounded-2xl border border-white/10 bg-white/5 p-4 text-left transition hover:border-emerald-400/30 hover:bg-emerald-400/5"
                >
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-white">{option.label}</p>
                    <span className="text-xs text-white/40">
                      约 {option.stops.reduce((s, stop) => s + stop.stayMinutes, 0)} 分钟
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-white/55">
                    {option.description}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {option.stops.map((stop) => (
                      <span
                        key={stop.name}
                        className="rounded-full border border-white/10 bg-black/30 px-2 py-0.5 text-xs text-white/60"
                      >
                        {stop.name}
                      </span>
                    ))}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}