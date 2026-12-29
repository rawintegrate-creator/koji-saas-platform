import React, { useState } from 'react';
import { MessageSquare, Send, Sparkles } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Badge, Button, Card } from '../ui';

export function UnifiedInboxAndAiPanel() {
  const { t } = useI18n();
  const [prompt, setPrompt] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: 'Sales across KOJI SPACE outlets rose +12.5% vs last period. Uji Matcha stock at Darmo HQ (1.5 kg) is below the 2.0 kg reorder threshold.',
    },
  ]);

  const askAi = (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    const q = prompt.trim();
    setMessages((prev) => [
      ...prev,
      { role: 'user', text: q },
      {
        role: 'ai',
        text: `Tenant-scoped analysis for "${q}": Recommended PO for 5 kg Uji Matcha Ceremonial (Est. Rp 1.850.000). Awaiting manager approval before posting.`,
      },
    ]);
    setPrompt('');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Unified Customer Support Inbox */}
      <Card className="lg:col-span-5 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <MessageSquare className="w-4 h-4 text-[#E85B19]" />
            {t('Unified Customer Inbox', 'Inbox Pelanggan Terpadu')}
          </div>
          <Badge tone="orange">3 Open</Badge>
        </div>
        <div className="space-y-2.5">
          {[
            { customer: 'Dinda A.', channel: 'Order #1254', msg: 'Can I swap oat milk on Matcha Cream Latte?', sla: '2m' },
            { customer: 'Rizky M.', channel: 'Storefront Chat', msg: 'Do you support group catering for 30 pax?', sla: '6m' },
            { customer: 'Nadia P.', channel: 'Loyalty Support', msg: 'Voucher redemption at Gubeng branch', sla: '11m' },
          ].map((c) => (
            <div key={c.customer} className="p-3 rounded-xl border border-[#E3E5E8] bg-[#F5F6F8] space-y-1">
              <div className="flex items-center justify-between text-xs">
                <strong className="text-[#17181B]">{c.customer} · {c.channel}</strong>
                <span className="font-mono text-[11px] text-[#CE480F]">{c.sla}</span>
              </div>
              <p className="text-xs text-[#64676D]">{c.msg}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* KOJI AI Intelligence Copilot */}
      <Card className="lg:col-span-7 flex flex-col justify-between gap-4 min-h-[380px]">
        <div className="flex items-center justify-between pb-3 border-b border-[#EDF0F4]">
          <div className="flex items-center gap-2 font-semibold text-sm">
            <Sparkles className="w-4 h-4 text-[#E85B19]" />
            KOJI AI Intelligence
          </div>
          <Badge tone="info">{t('Human Approval Required for Actions', 'Wajib Persetujuan Manusia')}</Badge>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto max-h-[260px]">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`p-3.5 rounded-xl text-xs leading-relaxed ${
                m.role === 'ai'
                  ? 'bg-[#FFF1E8] border border-[#FFDCC8] text-[#17181B]'
                  : 'bg-[#F0F1F3] text-[#17181B] ml-8'
              }`}
            >
              <strong className="block mb-1 text-[10px] uppercase tracking-wider text-[#A9360C]">
                {m.role === 'ai' ? 'KOJI AI' : t('Operator', 'Operator')}
              </strong>
              {m.text}
            </div>
          ))}
        </div>

        <form onSubmit={askAi} className="flex items-center gap-2 pt-2 border-t border-[#EDF0F4]">
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={t('Ask about sales trends, reorder risks, or margin…', 'Tanya tren penjualan, risiko stok, atau margin…')}
            className="flex-1 h-10 px-3.5 rounded-[10px] border border-[#E3E5E8] text-xs focus:outline-none focus:border-[#E85B19]"
          />
          <Button type="submit" size="default" rightIcon={<Send className="w-3.5 h-3.5" />}>
            {t('Ask', 'Tanya')}
          </Button>
        </form>
      </Card>
    </div>
  );
}
