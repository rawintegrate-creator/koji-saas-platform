import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowRight, Bot, MessageSquare, Send, Sparkles, X } from 'lucide-react';

interface BuddyMessage {
  id: string;
  role: 'assistant' | 'visitor';
  text: string;
  recommendedModules?: string[];
  actionHref?: string;
  actionLabel?: string;
}

const SUGGESTED_PROMPTS = [
  'I manage three coffee shop outlets. What do I need?',
  'How does KOJI R&D protect our proprietary recipes?',
  'Can a single-outlet bakery start small and expand later?',
  'How does KOJI handle franchise governance and royalties?',
];

function generateGuidedResponse(input: string): Omit<BuddyMessage, 'id' | 'role'> {
  const q = input.toLowerCase();

  if (q.includes('coffee') || q.includes('cafe') || q.includes('three') || q.includes('3')) {
    return {
      text: 'Based on a multi-outlet coffee shop profile, we recommend starting with the Growth configuration so bar operations, ingredient yields, and shift checklists stay synchronized across all three branches.',
      recommendedModules: [
        'POS & Cashier',
        'Menu Management',
        'Inventory Management',
        'Workforce Scheduling',
        'HQ Command Center',
        'CRM & Loyalty',
      ],
      actionHref: '#scope-estimator',
      actionLabel: 'Pre-fill Scope Estimator',
    };
  }

  if (q.includes('r&d') || q.includes('rnd') || q.includes('recipe') || q.includes('formula')) {
    return {
      text: 'KOJI R&D — Product Development Studio isolates concept briefs, versioned formulas, trial batches, sensory scorecards, and HPP simulations from live production stock. Only formally approved snapshots release into active Recipe & Costing.',
      recommendedModules: ['KOJI R&D Studio', 'Recipe & Costing', 'Menu Management', 'Security & Governance'],
      actionHref: '#koji-rnd',
      actionLabel: 'Inspect KOJI R&D Workflow',
    };
  }

  if (q.includes('small') || q.includes('single') || q.includes('bakery') || q.includes('starter') || q.includes('price') || q.includes('pricing')) {
    return {
      text: 'KOJI uses modular packaging: start with the Starter configuration for essential POS, orders, menu, and daily stock opname — then activate Central Kitchen, Payroll, or R&D later without migrating platforms. Commercial pricing is tailored by modules and outlet count.',
      recommendedModules: ['POS & Cashier', 'Menu Management', 'Inventory Management', 'Recipe & Costing'],
      actionHref: '#pricing',
      actionLabel: 'Compare Modular Tracks',
    };
  }

  if (q.includes('franchise') || q.includes('enterprise') || q.includes('multi-brand') || q.includes('royalty')) {
    return {
      text: 'For multi-brand and franchise networks, KOJI enforces strict data segregation between franchisor and franchisee workspaces while providing central pricing governance, SOP compliance audits, royalty calculations, and custom entitlements.',
      recommendedModules: [
        'Franchise Management',
        'HQ Command Center',
        'Security & Governance',
        'Investor Portal',
        'Enterprise Integration',
      ],
      actionHref: '#platform-architecture',
      actionLabel: 'Explore Enterprise Architecture',
    };
  }

  return {
    text: 'KOJI organizes 35 canonical F&B and hospitality module groups across five user experiences plus KOJI R&D Studio. Tell me your outlet count, business format, or biggest operational bottleneck and I will map a tailored capability set.',
    recommendedModules: ['POS & Cashier', 'Inventory Management', 'Workforce Scheduling', 'Finance & Accounting'],
    actionHref: '#module-explorer',
    actionLabel: 'Browse All 35 Modules',
  };
}

interface KojiBuddyWidgetProps {
  onJumpTo: (href: string) => void;
  onRecommendModules: (modules: string[]) => void;
}

export function KojiBuddyFloatingWidget({ onJumpTo, onRecommendModules }: KojiBuddyWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [messages, setMessages] = useState<BuddyMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Hello — I am KOJI Buddy, your guided F&B business discovery assistant. Ask about your outlet count, industry format, modules, or KOJI R&D to build a tailored recommendation.',
    },
  ]);

  const sendPrompt = (text: string) => {
    const clean = text.trim();
    if (!clean || typing) return;
    const visitorMsg: BuddyMessage = { id: `v-${Date.now()}`, role: 'visitor', text: clean };
    setMessages((prev) => [...prev, visitorMsg]);
    setInput('');
    setTyping(true);

    window.setTimeout(() => {
      const reply = generateGuidedResponse(clean);
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', ...reply },
      ]);
      setTyping(false);
    }, 380);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="mb-3 w-[calc(100vw-2.5rem)] sm:w-[390px] rounded-3xl km-glass-panel overflow-hidden flex flex-col max-h-[560px]"
          >
            {/* Header */}
            <div className="px-4 py-3.5 bg-[#181B1D] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-[#E85B19] flex items-center justify-center shrink-0">
                  <Bot className="w-4 h-4 text-white" />
                </div>
                <div>
                  <p className="text-xs font-bold tracking-wide">KOJI BUDDY</p>
                  <p className="text-[10px] text-white/70">Guided Product Discovery Mode</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close KOJI Buddy"
                className="w-8 h-8 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[var(--km-canvas)]/90">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'visitor' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                      msg.role === 'visitor'
                        ? 'bg-[#E85B19] text-white'
                        : 'bg-[var(--km-surface)] border border-[var(--km-border)] text-[var(--km-ink)]'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.recommendedModules && (
                      <div className="flex flex-wrap gap-1 mt-2.5 pt-2 border-t border-[var(--km-border)]">
                        {msg.recommendedModules.map((mod) => (
                          <span
                            key={mod}
                            className="px-2 py-0.5 rounded-md bg-[var(--km-brand-soft)] text-[var(--km-brand)] text-[10px] font-semibold"
                          >
                            {mod}
                          </span>
                        ))}
                      </div>
                    )}
                    {msg.actionHref && (
                      <button
                        type="button"
                        onClick={() => {
                          if (msg.recommendedModules) onRecommendModules(msg.recommendedModules);
                          onJumpTo(msg.actionHref!);
                          setOpen(false);
                        }}
                        className="mt-2.5 inline-flex items-center gap-1 text-[11px] font-bold text-[var(--km-brand)] hover:underline cursor-pointer"
                      >
                        <span>{msg.actionLabel || 'Explore Section'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {typing && (
                <div className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl bg-[var(--km-surface)] border border-[var(--km-border)] text-[11px] text-[var(--km-ink-muted)]">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--km-brand)] animate-pulse" />
                  <span>Mapping KOJI capabilities...</span>
                </div>
              )}

              {/* Quick Suggested Prompts */}
              {messages.length <= 2 && (
                <div className="pt-2 space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[var(--km-ink-muted)]">
                    Suggested Questions
                  </p>
                  {SUGGESTED_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => sendPrompt(prompt)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-[var(--km-surface)] border border-[var(--km-border)] hover:border-[#E85B19] text-[11px] text-[var(--km-ink-secondary)] hover:text-[var(--km-ink)] transition-colors cursor-pointer"
                    >
                      “{prompt}”
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt(input);
              }}
              className="p-3 bg-[var(--km-surface)] border-t border-[var(--km-border)] flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about outlets, modules, or R&D..."
                aria-label="Ask KOJI Buddy"
                className="flex-1 h-9 px-3 rounded-xl bg-[var(--km-surface-subtle)] border border-[var(--km-border)] text-xs text-[var(--km-ink)] placeholder:text-[var(--km-ink-muted)]"
              />
              <button
                type="submit"
                aria-label="Send message to KOJI Buddy"
                className="w-9 h-9 rounded-xl km-btn-primary flex items-center justify-center shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Trigger Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={open ? 'Close KOJI Buddy' : 'Open KOJI Buddy — Your F&B Business Guide'}
        className="inline-flex items-center gap-2.5 pl-3.5 pr-4 h-12 rounded-full bg-[#181B1D] text-white border border-white/15 shadow-2xl hover:bg-[#25292B] transition-all cursor-pointer"
      >
        <span className="w-7 h-7 rounded-full bg-[#E85B19] flex items-center justify-center">
          <MessageSquare className="w-3.5 h-3.5 text-white" />
        </span>
        <span className="text-xs font-bold tracking-wide">KOJI Buddy</span>
      </button>
    </div>
  );
}
