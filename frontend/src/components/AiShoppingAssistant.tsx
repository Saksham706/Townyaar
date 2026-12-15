import React, { useEffect, useRef, useState } from 'react';
import {
  GripHorizontal,
  Send,
  ShoppingCart,
  Sparkles,
  X,
  Eye,
} from 'lucide-react';
import { apiFetch, formatINR } from '../api/client';
import { Store, StoreProduct } from '../types';

interface SentimentInfo {
  mood: string;
  label: string;
  emoji: string;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sentiment?: SentimentInfo;
  products?: StoreProduct[];
}

interface AiShoppingAssistantProps {
  cityId?: string;
  areaLabel?: string;
  currency: string;
  avatarUrl?: string;
  resolveStore: (prod: StoreProduct) => Store | null;
  onAddToCart: (
    store: Store,
    item: {
      storeProductId: string;
      variantId: string;
      name: string;
      variantLabel: string;
      unitPricePaise: number;
      imageUrl: string;
    }
  ) => void;
  onViewProduct: (prod: StoreProduct) => void;
}

const QUICK_PROMPTS = [
  "I'm feeling tired & need comfort food",
  'Confused what snacks to buy',
  'Something sweet for a celebration',
  'Suggest quick 15-min meal ideas',
];

export function AiShoppingAssistant({
  cityId,
  areaLabel,
  currency,
  avatarUrl = '/ai-assistant.jpg',
  resolveStore,
  onAddToCart,
  onViewProduct,
}: AiShoppingAssistantProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [addedMap, setAddedMap] = useState<Record<string, boolean>>({});
  const [currentSentiment, setCurrentSentiment] = useState<SentimentInfo>({
    mood: 'curious',
    label: 'Mood & Shop Buddy',
    emoji: '✨',
  });
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: `Hi! I'm YaarAI. Tell me your mood, ask any question, or let me help if you're confused what to order${
        areaLabel ? ` in ${areaLabel}` : ''
      } — I'll suggest the best local picks you can add right to your cart!`,
      sentiment: { mood: 'friendly', label: 'Ready to Help', emoji: '✨' },
    },
  ]);

  // Draggable position (bottom-right offset -> converted to x/y from top-left)
  const BTN_SIZE = 60;
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 20, y: 20 };
    return {
      x: Math.max(16, window.innerWidth - BTN_SIZE - 22),
      y: Math.max(16, window.innerHeight - BTN_SIZE - 22),
    };
  });
  const dragRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0, moved: false });

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onResize = () => {
      setPos((prev) => ({
        x: Math.min(Math.max(12, prev.x), Math.max(12, window.innerWidth - BTN_SIZE - 12)),
        y: Math.min(Math.max(12, prev.y), Math.max(12, window.innerHeight - BTN_SIZE - 12)),
      }));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (open) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, loading]);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current.dragging) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      dragRef.current.moved = true;
    }
    const maxX = Math.max(12, window.innerWidth - BTN_SIZE - 12);
    const maxY = Math.max(12, window.innerHeight - BTN_SIZE - 12);
    setPos({
      x: Math.min(Math.max(12, dragRef.current.origX + dx), maxX),
      y: Math.min(Math.max(12, dragRef.current.origY + dy), maxY),
    });
  };

  const handlePointerUp = () => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.dragging = false;
    if (!wasMoved) {
      setOpen((prev) => !prev);
    }
  };

  const sendMessage = async (rawText?: string) => {
    const text = (rawText ?? input).trim();
    if (!text || loading) return;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    setMessages((prev) => [...prev, userMsg]);
    if (!rawText) setInput('');
    setLoading(true);

    try {
      const history = messages
        .filter((m) => m.id !== 'welcome')
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await apiFetch<{
        reply: string;
        sentiment: SentimentInfo;
        suggestedProducts: StoreProduct[];
      }>('/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ message: text, cityId, history }),
      });

      if (res.sentiment) setCurrentSentiment(res.sentiment);
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          sentiment: res.sentiment,
          products: res.suggestedProducts || [],
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: 'Sorry, I had trouble connecting right now. Please try asking again in a moment!',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  // Compute chat panel anchor near the floating button while staying inside viewport
  const panelWidth = typeof window !== 'undefined' ? Math.min(370, window.innerWidth - 24) : 360;
  const panelLeft =
    typeof window !== 'undefined'
      ? Math.min(Math.max(12, pos.x + BTN_SIZE - panelWidth), window.innerWidth - panelWidth - 12)
      : 12;
  const openAbove = typeof window !== 'undefined' ? pos.y > window.innerHeight * 0.45 : true;
  const panelTop =
    typeof window !== 'undefined'
      ? openAbove
        ? Math.max(12, pos.y - 470)
        : Math.min(pos.y + BTN_SIZE + 10, window.innerHeight - 470)
      : 80;

  return (
    <>
      {/* Draggable Floating AI Avatar Button */}
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        aria-label="Open YaarAI Mood & Shopping Assistant (drag to move)"
        title="YaarAI Assistant — Click to chat or drag to move"
        style={{
          left: `${pos.x}px`,
          top: `${pos.y}px`,
          width: `${BTN_SIZE}px`,
          height: `${BTN_SIZE}px`,
          touchAction: 'none',
        }}
        className="fixed z-50 rounded-full p-0.5 bg-gradient-to-br from-[#FF5A00] via-amber-500 to-orange-600 dark:from-[#F5C451] dark:to-[#D4AF37] shadow-[0_10px_28px_rgba(255,90,0,0.42)] dark:shadow-[0_10px_30px_rgba(212,175,55,0.35)] hover:scale-105 active:scale-95 transition-transform cursor-grab active:cursor-grabbing select-none"
      >
        <div className="relative h-full w-full rounded-full overflow-hidden bg-white dark:bg-[#141418] flex items-center justify-center">
          <img
            src={avatarUrl}
            alt="YaarAI"
            draggable={false}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).style.display = 'none';
            }}
            className="h-full w-full object-cover pointer-events-none"
          />
          <Sparkles className="w-5 h-5 text-[#FF5A00] dark:text-[#F5C451] absolute -z-10" />
        </div>
        <span className="absolute -top-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-black text-white ring-2 ring-white dark:ring-[#0B0B0F] shadow-xs">
          AI
        </span>
      </button>

      {/* AI Chat Window */}
      {open && (
        <div
          style={{
            left: `${panelLeft}px`,
            top: `${panelTop}px`,
            width: `${panelWidth}px`,
          }}
          className="fixed z-50 h-[455px] max-h-[calc(100vh-24px)] rounded-3xl bg-white dark:bg-[#121218] border border-orange-200/90 dark:border-[#D4AF37]/30 shadow-[0_24px_60px_rgba(15,44,76,0.22)] dark:shadow-[0_24px_60px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden animate-ty-enter"
        >
          {/* Chat Header */}
          <div className="bg-gradient-to-r from-[#FF5A00] to-orange-500 dark:from-[#1A1A22] dark:to-[#121218] dark:border-b dark:border-zinc-800 px-4 py-3 flex items-center justify-between gap-2 text-white">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="h-10 w-10 shrink-0 rounded-full overflow-hidden bg-white/95 border-2 border-white/80 dark:border-[#F5C451] shadow-xs">
                <img
                  src={avatarUrl}
                  alt="YaarAI"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-black tracking-tight dark:text-[#F5C451] truncate">
                    YaarAI Assistant
                  </span>
                  <GripHorizontal className="w-3.5 h-3.5 opacity-70 shrink-0" />
                </div>
                <div className="inline-flex items-center gap-1 rounded-full bg-white/20 dark:bg-[#F5C451]/15 px-2 py-0.5 text-[10px] font-extrabold text-white dark:text-[#F5C451]">
                  <span>{currentSentiment.emoji}</span>
                  <span className="truncate">{currentSentiment.label}</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              aria-label="Close AI chat"
              onClick={() => setOpen(false)}
              className="rounded-full p-1.5 bg-white/15 hover:bg-white/25 text-white transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FFFDFB] dark:bg-[#0D0D12]">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user' ? 'items-end' : 'items-start'
                } space-y-2`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-[#FF5A00] dark:bg-[#F5C451] text-white dark:text-zinc-950 font-semibold rounded-br-sm'
                      : 'bg-white dark:bg-[#16161E] border border-slate-200/80 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 rounded-bl-sm shadow-xs'
                  }`}
                >
                  {msg.role === 'assistant' && msg.sentiment && msg.id !== 'welcome' && (
                    <div className="mb-1 inline-flex items-center gap-1 rounded-full bg-orange-50 dark:bg-[#F5C451]/15 px-2 py-0.5 text-[10px] font-black text-[#FF5A00] dark:text-[#F5C451]">
                      <span>{msg.sentiment.emoji}</span>
                      <span>{msg.sentiment.label}</span>
                    </div>
                  )}
                  <p>{msg.text}</p>
                </div>

                {/* Selectable Mood & Quick Prompt Options Inside Chat */}
                {msg.id === 'welcome' && (
                  <div className="flex flex-wrap gap-1.5 w-full pt-0.5">
                    {QUICK_PROMPTS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={loading}
                        onClick={() => sendMessage(q)}
                        className="rounded-xl border border-orange-200/90 dark:border-zinc-700 bg-white dark:bg-[#17171F] px-2.5 py-1.5 text-[11px] font-bold text-navy dark:text-zinc-200 hover:border-[#FF5A00] hover:bg-orange-50/70 dark:hover:border-[#F5C451] dark:hover:bg-[#1F1F29] transition cursor-pointer text-left shadow-2xs"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}

                {/* Suggested Products inside Chat */}
                {msg.products && msg.products.length > 0 && (
                  <div className="w-full space-y-2">
                    {msg.products.map((prod) => {
                      const storeObj = resolveStore(prod);
                      const variant = prod.variants?.[0];
                      if (!storeObj || !variant) return null;
                      const isAdded = Boolean(addedMap[prod._id]);
                      return (
                        <div
                          key={`${msg.id}-${prod._id}`}
                          className="rounded-2xl bg-white dark:bg-[#16161E] border border-orange-200/80 dark:border-zinc-800 p-2.5 flex items-center gap-2.5 shadow-xs"
                        >
                          <div
                            onClick={() => onViewProduct(prod)}
                            className="h-12 w-12 shrink-0 rounded-xl bg-slate-50 dark:bg-[#0D0D12] flex items-center justify-center p-1 cursor-pointer overflow-hidden"
                          >
                            {prod.imageUrl ? (
                              <img
                                src={prod.imageUrl}
                                alt={prod.name}
                                className="max-h-full max-w-full object-contain"
                              />
                            ) : (
                              <span className="text-xl">🛍️</span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              onClick={() => onViewProduct(prod)}
                              className="text-xs font-extrabold text-navy dark:text-white truncate cursor-pointer hover:text-[#FF5A00] dark:hover:text-[#F5C451]"
                            >
                              {prod.name}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 truncate">
                              {variant.label} • {storeObj.name}
                            </p>
                            <p className="text-xs font-black text-[#FF5A00] dark:text-[#F5C451]">
                              {formatINR(variant.pricePaise, currency)}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label="View product"
                              onClick={() => onViewProduct(prod)}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 dark:border-zinc-700 text-slate-500 dark:text-zinc-300 hover:border-[#FF5A00] hover:text-[#FF5A00] transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onAddToCart(storeObj, {
                                  storeProductId: prod._id,
                                  variantId: variant._id,
                                  name: prod.name,
                                  variantLabel: variant.label,
                                  unitPricePaise: variant.pricePaise,
                                  imageUrl: prod.imageUrl,
                                });
                                setAddedMap((m) => ({ ...m, [prod._id]: true }));
                                setTimeout(
                                  () => setAddedMap((m) => ({ ...m, [prod._id]: false })),
                                  1400
                                );
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-black transition cursor-pointer ${
                                isAdded
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-[#FF5A00] dark:bg-[#F5C451] text-white dark:text-zinc-950 hover:brightness-105'
                              }`}
                            >
                              <ShoppingCart className="w-3 h-3" />
                              {isAdded ? 'Added' : 'Add'}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="flex items-center gap-2 text-xs text-slate-400 dark:text-zinc-500 px-1">
                <Sparkles className="w-3.5 h-3.5 text-[#FF5A00] dark:text-[#F5C451] animate-spin" />
                <span>Analyzing your mood &amp; finding best picks...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-2.5 border-t border-slate-200/80 dark:border-zinc-800 bg-white dark:bg-[#121218] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Tell me your mood or ask anything..."
              className="ty-input flex-1 rounded-xl px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FF5A00] dark:bg-[#F5C451] text-white dark:text-zinc-950 hover:brightness-105 disabled:opacity-45 transition cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
